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

test('a range starting on a Sunday is grouped into calendar weeks', async () => {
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

test('reopening a saved week preloads both neighbors and anchors on the saved Monday', async () => {
  const vue = require('vue');
  const saved = vue.ref('2026-03-23');
  const helpers = loadComposable('useDateHelpers');
  const planning = loadComposable('usePlanning', {
    require: () => helpers,
    useApi: () => ({
      async callApi(path) {
        assert.equal(path, '/planning?startDate=2026-03-16&endDate=2026-04-05');
        return Array.from({ length: 21 }, (_, offset) => ({
          date: new Date(Date.UTC(2026, 2, 16 + offset)).toISOString(),
          packs: [],
        }));
      },
    }),
  });
  let onSwipeEnd;
  const imports = {
    vue,
    '@vueuse/core': {
      useSwipe(_, options) {
        onSwipeEnd = options.onSwipeEnd;
      },
    },
    './useDateHelpers': helpers,
    './usePlanning': planning,
    './useLocalStorage': { useLocalStorage: () => ({ value: saved }) },
  };
  const { usePlanningNavigation } = loadComposable('usePlanningNavigation', {
    require: (name) => imports[name],
  });
  const navigation = usePlanningNavigation();
  const container = {
    scrollTop: 0,
    querySelector(selector) {
      const days = navigation.weeks.value.flatMap((week) => week.days);
      const index = days.findIndex(
        (day) => selector === `[data-planning-day="${day.date.slice(0, 10)}"]`,
      );
      return index < 0 ? null : { offsetTop: index * 100 };
    },
  };
  navigation.scrollContainer.value = container;
  await navigation.openPlanning();
  assert.equal(container.scrollTop, 700);
  assert.equal(saved.value, '2026-03-23');
  for (const direction of ['left', 'right']) {
    onSwipeEnd({}, direction);
    assert.equal(container.scrollTop, 700);
    assert.equal(saved.value, '2026-03-23');
  }
  navigation.nextWeek();
  assert.equal(container.scrollTop, 1400);
  assert.equal(saved.value, '2026-03-30');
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
