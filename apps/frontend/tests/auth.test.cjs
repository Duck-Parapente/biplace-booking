const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const { before, test } = require('node:test');
const { runInNewContext } = require('node:vm');

const { transpileModule, ModuleKind, ScriptTarget } = require('typescript');
const { AUTH0_INJECTION_KEY } = require('@auth0/auth0-vue');
const { computed, createApp, nextTick, ref } = require('vue');

const requireFrontend = createRequire(resolve(__dirname, '../package.json'));
let vueuse;

before(async () => {
  // VueUse is ESM; dynamic import also supports the project's Node 20 baseline.
  vueuse = await import('@vueuse/core');
});

const completeProfile = {
  firstName: 'Camille',
  lastName: 'Martin',
  address: '12 rue des Lilas',
  city: 'Annecy',
  phoneNumber: '0612345678',
};

// Run the composables and middleware with Vue reactivity, replacing Nuxt's
// auto-imported globals and the external Auth0/network boundaries.
function createHarness({
  loading = false,
  authenticated = true,
  tokenError,
  loginError,
  initialProfile = completeProfile,
  storage = new Map(),
  now = Date.now(),
  profileRequest,
} = {}) {
  const state = new Map();
  const session = new Map();
  let profile = initialProfile;
  const calls = { tokens: 0, redirects: 0, profiles: 0, requests: 0 };
  const auth0 = {
    isLoading: ref(loading),
    isAuthenticated: ref(authenticated),
    user: ref(),
    idTokenClaims: ref(),
    logout() {},
    loginWithRedirect: async () => {
      calls.redirects++;
      if (loginError) throw loginError;
    },
    getAccessTokenSilently: async () => {
      calls.tokens++;
      if (auth0.isLoading.value) throw { error: 'login_required' };
      if (tokenError) throw tokenError;
      return 'test-access-token';
    },
  };
  const app = createApp({});
  app.provide(AUTH0_INJECTION_KEY, auth0);
  const globals = {
    computed,
    console: { error() {}, warn() {} },
    useRuntimeConfig: () => ({
      public: { auth0Audience: 'https://test-api', backendDomain: 'https://test-api' },
    }),
    defineNuxtRouteMiddleware: (middleware) => middleware,
    navigateTo: (path) => path,
    Date: { now: () => now },
    sessionStorage: {
      getItem: (key) => session.get(key) ?? null,
      setItem: (key, value) => session.set(key, value),
    },
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
    useState: (key, initialize) => {
      if (!state.has(key)) state.set(key, ref(initialize()));
      return state.get(key);
    },
    useApi: () => {
      // The app's useUser -> useApi -> useAuth requires Vue's injection context
      // before the route middleware awaits.
      globals.useAuth();
      return {
        callApi: async (path, options) => {
          assert.equal(path, '/user/me');
          if (options?.method === 'PATCH') {
            profile = { ...profile, ...JSON.parse(options.body) };
          } else {
            calls.profiles++;
            await profileRequest;
          }
          return profile;
        },
      };
    },
    fetch: async (_url, options) => {
      assert.equal(options.headers.Authorization, 'Bearer test-access-token');
      calls.requests++;
      return { ok: true, json: async () => ({}) };
    },
  };

  function loadSource(path) {
    const exports = {};
    const { outputText } = transpileModule(readFileSync(resolve(__dirname, '..', path), 'utf8'), {
      compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 },
    });
    runInNewContext(outputText, {
      ...globals,
      exports,
      require: (name) => {
        if (name === '@vueuse/core') return vueuse;
        if (name === '~/types/user') return loadSource('types/user.ts');
        if (name === 'shared') return { DUCK_ROLES_CLAIM: 'roles', UserRoles: {} };
        return requireFrontend(name);
      },
    });
    return exports;
  }

  globals.useAuth = loadSource('composables/useAuth.ts').useAuth;
  globals.useUser = loadSource('composables/useUser.ts').useUser;
  const { callApi } = app.runWithContext(() => loadSource('composables/useApi.ts').useApi());
  const middleware = loadSource('middleware/auth.ts').default;

  return {
    auth0,
    calls,
    callApi,
    useAuth: () => app.runWithContext(globals.useAuth),
    useUser: () => app.runWithContext(globals.useUser),
    middleware: (to) => app.runWithContext(() => middleware(to)),
    finishCallback: async (authenticated = true) => {
      auth0.isAuthenticated.value = authenticated;
      auth0.isLoading.value = false;
      await nextTick();
    },
  };
}

test('the login callback returns to the emailed pack and reservation', async () => {
  const harness = createHarness({ authenticated: false });
  const link = {
    path: '/infos-packs',
    query: { packId: 'p', reservationId: 'c' },
    fullPath: '/infos-packs?packId=p&reservationId=c',
  };
  assert.equal(await harness.middleware(link), '/login');
  await harness.finishCallback();
  assert.equal(await harness.middleware({ path: '/' }), link.fullPath);
  assert.equal(await harness.middleware(link), undefined);
});

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('a slow Auth0 callback blocks the planning requests instead of restarting login', async () => {
  const harness = createHarness({ loading: true, authenticated: false });
  const page = Promise.resolve(harness.middleware({ path: '/' })).then(() =>
    Promise.allSettled(Array.from({ length: 4 }, () => harness.callApi('/planning'))),
  );

  await settle();
  assert.deepEqual(harness.calls, { tokens: 0, redirects: 0, profiles: 0, requests: 0 });

  await harness.finishCallback();
  const responses = await page;
  assert.ok(responses.every(({ status }) => status === 'fulfilled'));
  assert.deepEqual(harness.calls, { tokens: 4, redirects: 0, profiles: 1, requests: 4 });
});

test('API callers outside the route middleware also wait for the callback', async () => {
  const harness = createHarness({ loading: true, authenticated: false });
  const request = harness.callApi('/user/me');

  await settle();
  assert.equal(harness.calls.tokens, 0);
  assert.equal(harness.calls.redirects, 0);

  await harness.finishCallback();
  await request;
  assert.equal(harness.calls.requests, 1);
});

test('a completed unauthenticated session goes to the login page without fetching a profile', async () => {
  const harness = createHarness({ loading: true, authenticated: false });
  let completed = false;
  const navigation = Promise.resolve(harness.middleware({ path: '/' })).then((result) => {
    completed = true;
    return result;
  });

  await settle();
  assert.equal(completed, false);

  await harness.finishCallback(false);
  assert.equal(await navigation, '/login');
  assert.equal(harness.calls.profiles, 0);
});

test('a missing or blank city redirects to the account even with an old completion cache', async () => {
  for (const city of [undefined, '', '  ']) {
    const harness = createHarness({
      initialProfile: { ...completeProfile, city },
      storage: new Map([
        ['profile_complete_check', JSON.stringify({ timestamp: Date.now(), isComplete: true })],
      ]),
    });

    assert.equal(await harness.middleware({ path: '/' }), '/mon-compte');
    assert.equal(await harness.middleware({ path: '/mon-compte' }), undefined);
    assert.equal(harness.calls.profiles, 1);
  }
});

test('a valid completion check survives a reload ten hours later', async () => {
  const storage = new Map();
  const now = Date.now();
  const firstVisit = createHarness({ storage, now });
  assert.equal(await firstVisit.middleware({ path: '/' }), undefined);
  assert.ok(storage.has('profile_complete_check_061226'));

  const { promise, resolve } = Promise.withResolvers();
  const laterVisit = createHarness({
    storage,
    now: now + 10 * 60 * 60 * 1000,
    profileRequest: promise,
  });
  let completed = false;
  const navigation = laterVisit.middleware({ path: '/' }).then((result) => {
    completed = true;
    return result;
  });

  await settle();
  const usedCache = completed;
  resolve();

  assert.equal(await navigation, undefined);
  assert.equal(usedCache, true);
  assert.equal(laterVisit.calls.profiles, 1);
});

test('profile completion and the list of missing fields use the same required fields', () => {
  const { getMissingProfileFields, isProfileComplete } = createHarness().useUser();
  const incompleteProfile = { ...completeProfile, firstName: '  ', address: '', city: undefined };

  assert.equal(isProfileComplete(incompleteProfile), false);
  assert.deepEqual(
    Array.from(getMissingProfileFields(incompleteProfile), ({ label }) => label),
    ['Prénom', 'Adresse', 'Ville'],
  );
  assert.equal(isProfileComplete(completeProfile), true);
  assert.equal(getMissingProfileFields(completeProfile).length, 0);
});

test('the account requires a city and saving it restores access to protected pages', async () => {
  const harness = createHarness({ initialProfile: { ...completeProfile, city: '' } });
  assert.equal(await harness.middleware({ path: '/' }), '/mon-compte');

  const { isProfileComplete, updateUser, userData, validateUserForm } = harness.useUser();
  const invalid = validateUserForm({ ...completeProfile, city: '  ' });
  assert.equal(invalid.isValid, false);
  assert.equal(invalid.errors.city, 'La ville est requise');
  assert.equal(validateUserForm(completeProfile).isValid, true);

  await updateUser(completeProfile);
  assert.equal(userData.value.city, 'Annecy');
  assert.equal(isProfileComplete(userData.value), true);
  assert.equal(await harness.middleware({ path: '/' }), undefined);
});

test('concurrent expired-session requests and a login click share a single redirect', async () => {
  for (const error of ['login_required', 'consent_required', 'interaction_required']) {
    const tokenError = { error };
    const harness = createHarness({ tokenError });
    const results = await Promise.allSettled(
      Array.from({ length: 4 }, () => harness.useAuth().getAccessToken()),
    );
    await harness.useAuth().login();

    assert.ok(
      results.every(({ status, reason }) => status === 'rejected' && reason === tokenError),
    );
    assert.equal(harness.calls.redirects, 1, error);
    assert.equal(harness.calls.requests, 0);
  }
});

test('a failed redirect can be retried', async () => {
  const loginError = new Error('Navigation failed');
  const harness = createHarness({ loginError });

  await assert.rejects(harness.useAuth().login(), loginError);
  await assert.rejects(harness.useAuth().login(), loginError);
  assert.equal(harness.calls.redirects, 2);
});

test('unexpected token errors propagate without starting a login loop', async () => {
  const tokenError = new Error('Network unavailable');
  const harness = createHarness({ tokenError });

  await assert.rejects(harness.useAuth().getAccessToken(), tokenError);
  assert.equal(harness.calls.redirects, 0);
});
