const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

// Node runs each test file in its own process. Use the timezone of French users.
process.env.TZ = 'Europe/Paris';

function loadComposable(callApi) {
  const helperExports = {};
  const formExports = {};
  const compile = (file) =>
    ts.transpileModule(readFileSync(path.join(__dirname, '../composables', file), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;

  runInNewContext(compile('useDateHelpers.ts'), { exports: helperExports, Date });
  runInNewContext(compile('useReservationForm.ts'), {
    exports: formExports,
    Date,
    require: (specifier) => {
      assert.equal(specifier, './useDateHelpers');
      return helperExports;
    },
    useApi: () => ({ callApi }),
    useState: (_key, initialize) => ({ value: initialize() }),
    readonly: (value) => value,
  });

  return formExports.useReservationForm();
}

for (const { name, startingDate, endDate, expectedDates } of [
  {
    name: 'ordinary multi-day reservation',
    startingDate: '2026-10-17',
    endDate: '2026-10-19',
    expectedDates: ['2026-10-17', '2026-10-18', '2026-10-19'],
  },
  {
    name: 'reservation across the end of daylight saving time',
    startingDate: '2026-10-25',
    endDate: '2026-10-26',
    expectedDates: ['2026-10-25', '2026-10-26'],
  },
  {
    name: 'reservation across the start of daylight saving time',
    startingDate: '2026-03-29',
    endDate: '2026-03-30',
    expectedDates: ['2026-03-29', '2026-03-30'],
  },
]) {
  test(name, async () => {
    const requests = [];
    const form = loadComposable(async (endpoint, options) => {
      assert.equal(endpoint, '/reservations');
      assert.equal(options.method, 'POST');
      requests.push(JSON.parse(options.body));
    });
    const reservation = {
      startingDate,
      endDate,
      packId: 'test-pack',
      userId: 'test-user',
      context: 'CLASSIC',
      publicComment: 'Test reservation',
    };

    await form.submitReservation(reservation);

    assert.deepEqual(
      requests,
      expectedDates.map((date) => ({
        startingDate: date,
        packId: reservation.packId,
        userId: reservation.userId,
        context: reservation.context,
        publicComment: reservation.publicComment,
      })),
    );
    assert.equal(form.submitSuccess.value, true);
    assert.equal(form.submitError.value, null);
    assert.equal(form.submitting.value, false);
  });
}
