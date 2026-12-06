import { useSwipe } from '@vueuse/core';
import { computed, nextTick, reactive, ref } from 'vue';

import { getMonday, getWeekDays } from './useDateHelpers';
import { useLocalStorage } from './useLocalStorage';
import { planningDateKey, shiftPlanningWeek, usePlanning, type PlanningWeek } from './usePlanning';

type PlanningEdge = 'previous' | 'next';

export function usePlanningNavigation() {
  const { fetchWeeks } = usePlanning();
  const { value: savedWeek } = useLocalStorage<string | null>('planning-week-start', null);
  const currentWeekStart = ref(getMonday(new Date()));
  const weeks = ref<PlanningWeek[]>([]);

  const scrollContainer = ref<HTMLElement | null>(null);
  const failedRequests = reactive(new Map<string, () => Promise<void>>());
  const pendingEdges = reactive(new Map<PlanningEdge, number>());
  const isLoadingHistory = computed(() => pendingEdges.has('previous'));
  let firstLoadedDate: Date | undefined;
  let navigationVersion = 0;
  let rangeVersion = 0;
  let jumping = false;
  let refreshing = false;

  function retryPlanning() {
    const retries = [...failedRequests.values()];
    failedRequests.clear();
    for (const retry of retries) void retry();
  }

  function dayCard(key: string) {
    return scrollContainer.value?.querySelector<HTMLElement>(`[data-planning-day="${key}"]`);
  }

  function selectWeek(monday: Date) {
    currentWeekStart.value = monday;
    savedWeek.value = planningDateKey(monday);
  }

  function openPlanning() {
    const today = new Date();
    const key = savedWeek.value;
    if (typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key)) {
      const date = new Date(`${key}T12:00:00`);
      if (planningDateKey(date) === key) {
        const monday = getMonday(date);
        if (planningDateKey(monday) !== planningDateKey(getMonday(today))) return goToDate(monday);
      }
    }
    return goToDate(today);
  }

  async function goToDate(date: Date, resetRange = false) {
    const key = planningDateKey(date);
    const weekStart = getMonday(date);
    const version = ++navigationVersion;
    jumping = true;
    failedRequests.delete('navigation');

    try {
      if (resetRange || !dayCard(key)) {
        const lastDay = getWeekDays(shiftPlanningWeek(weekStart, 1)).sunday;
        const loaded = await fetchWeeks(date, lastDay);
        if (version !== navigationVersion) return;
        rangeVersion++;
        pendingEdges.clear();
        refreshing = false;
        failedRequests.clear();
        firstLoadedDate = date;
        weeks.value = loaded;
        await nextTick();
      }
      if (version !== navigationVersion) return;

      const card = dayCard(key);
      if (scrollContainer.value && card) {
        scrollContainer.value.scrollTop = card.offsetTop;
        selectWeek(weekStart);
      }
    } catch {
      if (version === navigationVersion) {
        failedRequests.set('navigation', () => goToDate(date, resetRange));
      }
    } finally {
      if (version === navigationVersion) jumping = false;
    }
  }

  function nextWeek() {
    void goToDate(shiftPlanningWeek(currentWeekStart.value, 1));
  }

  function previousWeek() {
    void goToDate(shiftPlanningWeek(currentWeekStart.value, -1));
  }

  function goToToday() {
    const today = new Date();
    const resetRange =
      !!firstLoadedDate && planningDateKey(firstLoadedDate) !== planningDateKey(today);
    return goToDate(today, resetRange);
  }

  useSwipe(scrollContainer, {
    onSwipeEnd(_, direction) {
      if (direction === 'left') nextWeek();
      if (direction === 'right') previousWeek();
      if (direction === 'down' && isAtTop()) void extendPlanning('previous');
    },
  });

  function isAtTop() {
    return scrollContainer.value && scrollContainer.value.scrollTop <= 1;
  }

  function handleWheel(event: WheelEvent) {
    if (!event.ctrlKey && -event.deltaY > Math.abs(event.deltaX) && isAtTop()) {
      void extendPlanning('previous');
    }
  }

  function handleHistoryKey(event: KeyboardEvent) {
    if (['ArrowUp', 'PageUp', 'Home'].includes(event.key) && isAtTop()) {
      event.preventDefault();
      void extendPlanning('previous');
    }
  }

  async function extendPlanning(edge: PlanningEdge) {
    const first = firstLoadedDate;
    const last = weeks.value.at(-1);
    const version = rangeVersion;
    if (
      !first ||
      !last ||
      jumping ||
      refreshing ||
      pendingEdges.has(edge) ||
      failedRequests.has(edge)
    ) {
      return;
    }

    const isHistory = edge === 'previous';
    const start = isHistory
      ? shiftPlanningWeek(getMonday(first), -1)
      : shiftPlanningWeek(last.start, 1);
    const previousDay = new Date(first);
    previousDay.setDate(first.getDate() - 1);
    const navigation = navigationVersion;
    pendingEdges.set(edge, version);
    try {
      const loaded = await fetchWeeks(start, isHistory ? previousDay : undefined);
      if (rangeVersion !== version) return;

      if (!isHistory) {
        weeks.value.push(...loaded);
      } else if (navigationVersion === navigation) {
        await prependHistory(loaded, start, first, previousDay);
      }
    } catch {
      if (rangeVersion === version) failedRequests.set(edge, () => extendPlanning(edge));
    } finally {
      if (pendingEdges.get(edge) === version) pendingEdges.delete(edge);
    }
  }

  async function prependHistory(
    earlier: PlanningWeek[],
    start: Date,
    anchorDate: Date,
    previousDay: Date,
  ) {
    const container = scrollContainer.value;
    if (!container) return;
    const anchorKey = planningDateKey(anchorDate);
    const oldTop = dayCard(anchorKey)?.offsetTop ?? 0;
    const revealHistory = isAtTop();
    const version = rangeVersion;
    const navigation = navigationVersion;
    const firstWeek = weeks.value[0];
    const lastEarlierWeek = earlier.at(-1);

    // At opening, the first loaded week can start part-way through the week.
    if (firstWeek && lastEarlierWeek?.key === firstWeek.key) {
      lastEarlierWeek.days.push(...firstWeek.days);
      weeks.value.splice(0, 1, ...earlier);
    } else {
      weeks.value.unshift(...earlier);
    }
    firstLoadedDate = start;

    await nextTick();
    if (rangeVersion !== version || navigationVersion !== navigation) return;
    const anchor = dayCard(anchorKey);
    if (anchor) {
      const preservedTop = container.scrollTop + anchor.offsetTop - oldTop;
      const previousCard = revealHistory ? dayCard(planningDateKey(previousDay)) : undefined;
      container.scrollTop = previousCard?.offsetTop ?? preservedTop;
    }
  }

  function handleScroll() {
    const container = scrollContainer.value;
    if (!container || jumping) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const sections = Array.from(container.children) as HTMLElement[];
    const visibleIndex = sections.findIndex(
      (section) => section.offsetTop + section.offsetHeight > scrollTop + 1,
    );
    const visibleWeek = weeks.value[visibleIndex];
    if (visibleWeek) selectWeek(visibleWeek.start);

    const preloadDistance = 160;
    if (scrollHeight - scrollTop - clientHeight < preloadDistance) void extendPlanning('next');
  }

  async function refreshPlanning() {
    const last = weeks.value.at(-1);
    if (!firstLoadedDate || !last) return;

    const version = ++rangeVersion;
    pendingEdges.clear();
    refreshing = true;
    try {
      const loaded = await fetchWeeks(firstLoadedDate, getWeekDays(last.start).sunday);
      if (rangeVersion === version) {
        weeks.value = loaded;
        failedRequests.delete('refresh');
      }
    } catch {
      if (rangeVersion === version) failedRequests.set('refresh', refreshPlanning);
    } finally {
      if (rangeVersion === version) {
        refreshing = false;
        await nextTick();
        handleScroll();
      }
    }
  }

  return {
    currentWeekStart,
    weeks,
    scrollContainer,
    failedRequests,
    isLoadingHistory,
    retryPlanning,
    previousWeek,
    nextWeek,
    openPlanning,
    goToToday,
    handleHistoryKey,
    handleWheel,
    handleScroll,
    refreshPlanning,
  };
}
