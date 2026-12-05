<template>
  <main class="h-full flex flex-col bg-gray-50 overflow-hidden">
    <PlanningWeekSelector
      :current-week-start="currentWeekStart"
      @next="nextWeek"
      @previous="previousWeek"
      @today="goToToday"
    />
    <PlanningPackFilter
      :sorted-packs="packs"
      :selected-packs="selectedPacks"
      @toggle-pack="togglePack"
    />

    <div class="relative flex-1 p-2 max-w-[800px] mx-auto w-full flex flex-col min-h-0 mb-16">
      <p v-if="failedRequests.size" class="px-3 py-2 text-sm text-red-700" role="status">
        Impossible de charger le planning.
        <button class="underline" @click="retryPlanning">Réessayer</button>
      </p>
      <p v-else-if="!weeks.length" class="px-3 py-2 text-sm text-gray-600" role="status">
        Chargement du planning…
      </p>
      <div
        v-if="loadingPreviousVersion !== undefined"
        class="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-white p-2 text-secondary-600 shadow"
        role="status"
      >
        <span
          aria-hidden="true"
          class="block h-4 w-4 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
        />
        <span class="sr-only">Chargement des jours précédents…</span>
      </div>
      <div
        ref="scrollContainer"
        class="flex-1 overflow-y-auto overscroll-y-contain relative [overflow-anchor:none]"
        aria-label="Jours du planning"
        tabindex="0"
        @keydown.self="handleHistoryKey"
        @scroll.passive="handleScroll"
        @wheel.passive="handleWheel"
      >
        <section
          v-for="week in weeks"
          :key="week.key"
          :data-week="week.key"
          :aria-label="formatWeekRange(week.start)"
          class="space-y-1.5 pb-1.5 last:min-h-full"
        >
          <PlanningDayCard
            v-for="day in week.days"
            :key="day.date"
            :data-planning-day="day.date.slice(0, 10)"
            :day="{ ...day, packs: day.packs.filter((pack) => selectedPacks.has(pack.packId)) }"
            :is-expanded="expandedDays.has(day.date)"
            @toggle-expanded="toggleDay(day.date)"
            @after-cancel-reservation="refreshPlanning"
          />
        </section>
      </div>
    </div>

    <!-- Create Reservation Button - Fixed bottom right (only for Admin/Manager) -->
    <button
      v-if="isAdminOrManager"
      @click="openCreateReservationModal"
      class="fixed bottom-4 right-4 bg-secondary-600 text-white rounded-full p-4 shadow-lg hover:bg-secondary-700 transition z-50"
      aria-label="Créer une réservation"
    >
      <IconPlus class="w-6 h-6" />
    </button>

    <CreateReservationModal
      :show="showCreateReservationModal"
      v-model="createReservationForm"
      @close="closeCreateReservationModal"
      @submit="refreshPlanning"
    />
  </main>
</template>

<script setup lang="ts">
import { useSwipe } from '@vueuse/core';
import type { PackPlanningDto } from 'shared';
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';

import IconPlus from '~/components/icons/IconPlus.vue';
import {
  formatDateToString,
  formatWeekRange,
  getMonday,
  getWeekDays,
} from '~/composables/useDateHelpers';
import { planningDateKey, shiftPlanningWeek, type PlanningWeek } from '~/composables/usePlanning';

definePageMeta({
  middleware: 'auth',
  pageTitle: 'Planning',
});

const { fetchWeeks } = usePlanning();
const { getUsers, getUser } = useUser();
const { isAdminOrManager } = useAuth();
const { getPacks } = usePack();
const { resetSubmissionState } = useReservationForm();
const { selectedPacks, togglePack, setSelectedPacks } = useSelectedPacks();

const currentWeekStart = ref(getMonday(new Date()));
const weeks = ref<PlanningWeek[]>([]);
const packs = computed(() => {
  const byId = new Map<string, PackPlanningDto>();
  for (const week of weeks.value) {
    for (const day of week.days) {
      for (const pack of day.packs) byId.set(pack.packId, pack);
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.packLabel.localeCompare(b.packLabel));
});

watch(packs, (available, previous) => {
  const selected = selectedPacks.value;
  const allWereSelected =
    previous.length > 0 && previous.every((pack) => selected.has(pack.packId));
  if ((!previous.length && !selected.size) || allWereSelected) {
    setSelectedPacks([...new Set([...selected, ...available.map((pack) => pack.packId)])]);
  }
});

const scrollContainer = ref<HTMLElement | null>(null);
const failedRequests = reactive(new Map<string, () => Promise<void>>());
const loadingPreviousVersion = ref<number>();
let firstLoadedDate: Date | undefined;
let loadingNextVersion: number | undefined;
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
      loadingPreviousVersion.value = undefined;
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
      currentWeekStart.value = weekStart;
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
    if (direction === 'down' && isAtTop()) void loadPreviousWeek();
  },
});

function isAtTop() {
  return scrollContainer.value && scrollContainer.value.scrollTop <= 1;
}

function handleWheel(event: WheelEvent) {
  if (!event.ctrlKey && -event.deltaY > Math.abs(event.deltaX) && isAtTop()) {
    void loadPreviousWeek();
  }
}

function handleHistoryKey(event: KeyboardEvent) {
  if (['ArrowUp', 'PageUp', 'Home'].includes(event.key) && isAtTop()) {
    event.preventDefault();
    void loadPreviousWeek();
  }
}

async function loadPreviousWeek() {
  const first = firstLoadedDate;
  const container = scrollContainer.value;
  const version = rangeVersion;
  if (
    !first ||
    !container ||
    jumping ||
    refreshing ||
    loadingPreviousVersion.value === version ||
    failedRequests.has('previous')
  ) {
    return;
  }

  const start = shiftPlanningWeek(getMonday(first), -1);
  const lastDay = new Date(first);
  lastDay.setDate(first.getDate() - 1);
  const firstKey = planningDateKey(first);
  const navigation = navigationVersion;
  loadingPreviousVersion.value = version;
  try {
    const earlierWeeks = await fetchWeeks(start, lastDay);
    if (rangeVersion !== version) return;

    const oldTop = dayCard(firstKey)?.offsetTop ?? 0;
    const revealHistory = isAtTop() && navigationVersion === navigation;
    const firstWeek = weeks.value[0];
    const lastEarlierWeek = earlierWeeks.at(-1);
    // At opening, the first loaded week can start part-way through the week.
    if (firstWeek && lastEarlierWeek?.key === firstWeek.key) {
      lastEarlierWeek.days.push(...firstWeek.days);
      weeks.value.splice(0, 1, ...earlierWeeks);
    } else {
      weeks.value.unshift(...earlierWeeks);
    }
    firstLoadedDate = start;

    await nextTick();
    if (rangeVersion === version && navigationVersion === navigation) {
      const anchor = dayCard(firstKey);
      if (anchor) {
        container.scrollTop += anchor.offsetTop - oldTop;
        if (revealHistory) {
          container.scrollTop = dayCard(planningDateKey(lastDay))?.offsetTop ?? container.scrollTop;
        }
      }
    }
  } catch {
    if (rangeVersion === version) failedRequests.set('previous', loadPreviousWeek);
  } finally {
    if (loadingPreviousVersion.value === version) loadingPreviousVersion.value = undefined;
  }
}

async function loadNextWeek() {
  const last = weeks.value.at(-1);
  const version = rangeVersion;
  if (
    !last ||
    jumping ||
    refreshing ||
    loadingNextVersion === version ||
    failedRequests.has('next')
  ) {
    return;
  }

  loadingNextVersion = version;
  try {
    const [week] = await fetchWeeks(shiftPlanningWeek(last.start, 1));
    if (week && rangeVersion === version) {
      weeks.value.push(week);
    }
  } catch {
    if (rangeVersion === version) failedRequests.set('next', loadNextWeek);
  } finally {
    if (loadingNextVersion === version) loadingNextVersion = undefined;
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
  if (visibleWeek) currentWeekStart.value = visibleWeek.start;

  const preloadDistance = 160;
  if (scrollHeight - scrollTop - clientHeight < preloadDistance) void loadNextWeek();
}

async function refreshPlanning() {
  const last = weeks.value.at(-1);
  if (!firstLoadedDate || !last) return;

  const version = ++rangeVersion;
  loadingPreviousVersion.value = undefined;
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

onMounted(async () => {
  await Promise.all([goToToday(), getUsers(), getUser(), getPacks()]);
});

const showCreateReservationModal = ref(false);
const createReservationForm = ref({
  startingDate: formatDateToString(new Date()),
  endDate: formatDateToString(new Date()),
  packId: '',
});

const openCreateReservationModal = () => {
  createReservationForm.value = {
    startingDate: formatDateToString(new Date()),
    endDate: formatDateToString(new Date()),
    packId: '',
  };
  showCreateReservationModal.value = true;
};

const closeCreateReservationModal = () => {
  resetSubmissionState();
  showCreateReservationModal.value = false;
};

const expandedDays = ref<Set<string>>(new Set());

const toggleDay = (date: string) => {
  const set = expandedDays.value;
  set.has(date) ? set.delete(date) : set.add(date);
};
</script>
