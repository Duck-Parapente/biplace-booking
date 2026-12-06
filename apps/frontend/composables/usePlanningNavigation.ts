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
        const firstDay = shiftPlanningWeek(weekStart, -1);
        const lastDay = getWeekDays(shiftPlanningWeek(weekStart, 1)).sunday;
        const loaded = await fetchWeeks(firstDay, lastDay);
        if (version !== navigationVersion) return;
        rangeVersion++;
        pendingEdges.clear();
        refreshing = false;
        failedRequests.clear();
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
    const resetRange = weeks.value.at(-1)?.key === planningDateKey(getMonday(today));
    return goToDate(today, resetRange);
  }

  useSwipe(scrollContainer, {
    onSwipeEnd(_, direction) {
      if (direction === 'left') nextWeek();
      if (direction === 'right') previousWeek();
      if (direction === 'down' && isAtTop()) void extendPlanning('previous', true);
    },
  });

  function isAtTop() {
    return scrollContainer.value && scrollContainer.value.scrollTop <= 1;
  }

  function handleWheel(event: WheelEvent) {
    if (!event.ctrlKey && -event.deltaY > Math.abs(event.deltaX) && isAtTop()) {
      void extendPlanning('previous', true);
    }
  }

  function handleHistoryKey(event: KeyboardEvent) {
    if (['ArrowUp', 'PageUp', 'Home'].includes(event.key) && isAtTop()) {
      event.preventDefault();
      void extendPlanning('previous', true);
    }
  }

  async function extendPlanning(edge: PlanningEdge, revealPreviousDay = false) {
    const first = weeks.value[0];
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
    const start = isHistory ? shiftPlanningWeek(first.start, -1) : shiftPlanningWeek(last.start, 1);
    const navigation = navigationVersion;
    pendingEdges.set(edge, version);
    try {
      const loaded = await fetchWeeks(start);
      if (rangeVersion !== version) return;

      if (!isHistory) {
        weeks.value.push(...loaded);
      } else if (navigationVersion === navigation) {
        await prependHistory(loaded, first.key, revealPreviousDay);
      }
    } catch {
      if (rangeVersion === version)
        failedRequests.set(edge, () => extendPlanning(edge, revealPreviousDay));
    } finally {
      if (pendingEdges.get(edge) === version) pendingEdges.delete(edge);
    }
  }

  async function prependHistory(
    earlier: PlanningWeek[],
    anchorKey: string,
    revealPreviousDay: boolean,
  ) {
    const container = scrollContainer.value;
    if (!container) return;
    const oldTop = dayCard(anchorKey)?.offsetTop ?? 0;
    const previousDay = revealPreviousDay && isAtTop() ? earlier.at(-1)?.days.at(-1) : undefined;
    const version = rangeVersion;
    const navigation = navigationVersion;
    weeks.value.unshift(...earlier);

    await nextTick();
    if (rangeVersion !== version || navigationVersion !== navigation) return;
    const anchor = dayCard(anchorKey);
    if (anchor) {
      const preservedTop = container.scrollTop + anchor.offsetTop - oldTop;
      const previousCard = previousDay && dayCard(previousDay.date.slice(0, 10));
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
    if (visibleIndex === 0) void extendPlanning('previous');
    if (scrollHeight - scrollTop - clientHeight < preloadDistance) void extendPlanning('next');
  }

  async function refreshPlanning() {
    const first = weeks.value[0];
    const last = weeks.value.at(-1);
    if (!first || !last) return;

    const version = ++rangeVersion;
    pendingEdges.clear();
    refreshing = true;
    try {
      const loaded = await fetchWeeks(first.start, getWeekDays(last.start).sunday);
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
