const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const { transpileModule, ModuleKind, ScriptTarget } = require('typescript');
const { computed, effectScope, nextTick, ref, watch } = require('vue');

const { outputText } = transpileModule(
  readFileSync(resolve(__dirname, '../composables/useNews.ts'), 'utf8'),
  { compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 } },
);

function setup(t, { api, version = 5, subject }) {
  const account = ref(subject);
  const local = ref(version);
  const requests = [];
  const callApi = async (path, options) => {
    requests.push({ path, method: options?.method ?? 'GET' });
    return api(account.value, path, options);
  };
  const globals = {
    exports: {},
    computed,
    ref,
    watch,
    require: () => ({ createSharedComposable: (setup) => setup }),
    useAuth: () => ({
      isAuthenticated: computed(() => !!account.value),
      isLoading: ref(false),
      user: computed(() => ({ sub: account.value })),
    }),
    useApi: () => ({ callApi }),
    useLocalStorage: (key) => {
      assert.equal(key, 'news-last-seen-version');
      return {
        value: local,
        setValue(value) {
          local.value = value;
        },
      };
    },
  };
  runInNewContext(outputText, globals);
  const scope = effectScope();
  t.after(() => scope.stop());
  return { feed: scope.run(globals.exports.useNews), account, local, requests };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('optional reads keep the browser marker and confirming only updates the required entry', async (t) => {
  const charter = { version: 12, requiresAcknowledgement: true, acknowledgementId: 'alice-v12' };
  const { feed, local, requests } = setup(t, {
    subject: 'alice',
    api: (_account, _path, options) => (options ? {} : [{ version: 6 }, { ...charter }]),
  });
  await settle();
  assert.equal(feed.hasNewsToShow.value, true);
  feed.markAsSeen();
  assert.equal(local.value, 6);
  assert.equal(feed.nextRequired.value.acknowledgementId, 'alice-v12');
  await feed.acknowledge('alice-v12');
  assert.equal(local.value, 6);
  assert.equal(feed.hasNewsToShow.value, false);
  assert.equal(feed.news.value.length, 2);
  assert.equal(feed.news.value[1].requiresAcknowledgement, true);
  assert.deepEqual(requests, [
    { path: '/news', method: 'GET' },
    { path: '/user/me/news/alice-v12/acknowledge', method: 'POST' },
  ]);
});

test('the catalogue loads only after login and clears on logout', async (t) => {
  const { feed, account, local, requests } = setup(t, {
    api: () => [{ version: 3 }, { version: 12, requiresAcknowledgement: true }],
  });
  await settle();
  assert.equal(feed.loading.value, false);
  assert.equal(feed.news.value.length, 0);
  assert.deepEqual(requests, []);

  account.value = 'alice';
  await settle();
  assert.equal(feed.news.value.length, 2);
  assert.equal(feed.hasNewsToShow.value, false);
  feed.markAsSeen();
  assert.equal(local.value, 5);
  account.value = undefined;
  await settle();
  assert.equal(feed.news.value.length, 0);
  assert.equal(feed.loading.value, false);
  assert.deepEqual(requests, [{ path: '/news', method: 'GET' }]);
});

test('a late response from a previous account cannot change the active feed', async (t) => {
  const delayed = Promise.withResolvers();
  const { feed, account } = setup(t, {
    subject: 'alice',
    api: (user) => (user === 'alice' ? delayed.promise : [{ version: 2 }]),
  });
  account.value = 'bob';
  await nextTick();
  await settle();
  delayed.resolve([{ version: 7, acknowledgementId: 'alice' }]);
  await settle();
  assert.equal(feed.nextRequired.value, undefined);
  assert.equal(feed.news.value[0].version, 2);
});
