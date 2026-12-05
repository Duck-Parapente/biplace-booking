const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const { transpileModule, ModuleKind, ScriptTarget } = require('typescript');

function loadComposable(name, globals = {}) {
  const exports = {};
  const source = readFileSync(resolve(__dirname, '../composables', name + '.ts'), 'utf8');
  const { outputText } = transpileModule(source, {
    compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 },
  });
  runInNewContext(outputText, { exports, Date, ...globals });
  return exports;
}

test('opening on a Sunday starts with that day and includes the following calendar week', async () => {
  const { usePlanning } = loadComposable('usePlanning', {
    require: () => loadComposable('useDateHelpers'),
    useApi: () => ({
      async callApi(path) {
        assert.equal(path, '/planning?startDate=2026-12-06&endDate=2026-12-13');
        return Array.from({ length: 8 }, (_, offset) => ({
          date: new Date(Date.UTC(2026, 11, 6 + offset)).toISOString(),
          packs: [],
        }));
      },
    }),
  });

  const weeks = await usePlanning().fetchWeeks(new Date(2026, 11, 6), new Date(2026, 11, 13));
  assert.deepEqual(
    Array.from(weeks, ({ key, days }) => [key, days.length, days[0].date.slice(0, 10)]),
    [
      ['2026-11-30', 1, '2026-12-06'],
      ['2026-12-07', 7, '2026-12-07'],
    ],
  );
});

test('loading history stops before the first day already displayed', async () => {
  const { usePlanning } = loadComposable('usePlanning', {
    require: () => loadComposable('useDateHelpers'),
    useApi: () => ({
      async callApi(path) {
        assert.equal(path, '/planning?startDate=2026-11-23&endDate=2026-12-05');
        return Array.from({ length: 13 }, (_, offset) => ({
          date: new Date(Date.UTC(2026, 10, 23 + offset)).toISOString(),
          packs: [],
        }));
      },
    }),
  });

  const weeks = await usePlanning().fetchWeeks(new Date(2026, 10, 23), new Date(2026, 11, 5));
  assert.deepEqual(
    Array.from(weeks, ({ key, days }) => [key, days.length, days.at(-1).date.slice(0, 10)]),
    [
      ['2026-11-23', 7, '2026-11-29'],
      ['2026-11-30', 6, '2026-12-05'],
    ],
  );
});
