<template>
  <main class="h-full flex flex-col bg-gray-50 overflow-hidden">
    <PlanningWeekSelector
      :model-value="currentWeekStart"
      @update:model-value="goToWeek"
      @next="nextWeek"
      @previous="previousWeek"
    />
    <PlanningPackFilter
      :sorted-packs="packs"
      :selected-packs="selectedPacks"
      @toggle-pack="togglePack"
    />

    <div class="flex-1 p-2 max-w-[800px] mx-auto w-full flex flex-col min-h-0 mb-16">
      <p v-if="failedRequests.size" class="px-3 py-2 text-sm text-red-700" role="status">
        Impossible de charger le planning.
        <button class="underline" @click="retryPlanning">Réessayer</button>
      </p>
      <p v-else-if="!weeks.length" class="px-3 py-2 text-sm text-gray-600" role="status">
        Chargement du planning…
      </p>
      <div
        ref="scrollContainer"
        class="flex-1 overflow-y-auto relative [overflow-anchor:none]"
        @scroll.passive="handleScroll"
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
import { formatDateToString, formatWeekRange, getMonday } from '~/composables/useDateHelpers';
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

const thisWeek = getMonday(new Date());
const { value: storedWeekStart } = useLocalStorage(
  'planning-week-start',
  planningDateKey(thisWeek),
);
const storedDate = new Date(`${storedWeekStart.value}T12:00:00`);
const currentWeekStart = ref(isNaN(storedDate.getTime()) ? thisWeek : getMonday(storedDate));
watch(currentWeekStart, (date) => {
  storedWeekStart.value = planningDateKey(date);
});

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
const loadingEdges = new Map<number, number>();
let navigationVersion = 0;
let rangeVersion = 0;
let jumping = false;
let refreshing = false;

function retryPlanning() {
  const retries = [...failedRequests.values()];
  failedRequests.clear();
  for (const retry of retries) void retry();
}

function weekSection(key: string) {
  return scrollContainer.value?.querySelector<HTMLElement>(`[data-week="${key}"]`);
}

async function goToWeek(date: Date) {
  const key = planningDateKey(date);
  const version = ++navigationVersion;
  jumping = true;
  failedRequests.delete('navigation');

  try {
    if (!weekSection(key)) {
      const loaded = await fetchWeeks(shiftPlanningWeek(date, -1), shiftPlanningWeek(date, 1));
      if (version !== navigationVersion) return;
      rangeVersion++;
      refreshing = false;
      failedRequests.clear();
      weeks.value = loaded;
      await nextTick();
    }
    if (version !== navigationVersion) return;

    const section = weekSection(key);
    if (scrollContainer.value && section) {
      scrollContainer.value.scrollTop = section.offsetTop;
      currentWeekStart.value = date;
    }
  } catch {
    if (version === navigationVersion) failedRequests.set('navigation', () => goToWeek(date));
  } finally {
    if (version === navigationVersion) jumping = false;
  }
}

function nextWeek() {
  void goToWeek(shiftPlanningWeek(currentWeekStart.value, 1));
}

function previousWeek() {
  void goToWeek(shiftPlanningWeek(currentWeekStart.value, -1));
}

useSwipe(scrollContainer, {
  onSwipeEnd(_, direction) {
    if (direction === 'left') nextWeek();
    if (direction === 'right') previousWeek();
  },
});

async function extendPlanning(direction: -1 | 1) {
  const edge = direction < 0 ? weeks.value[0] : weeks.value.at(-1);
  const request = String(direction);
  const version = rangeVersion;
  if (
    !edge ||
    jumping ||
    refreshing ||
    loadingEdges.get(direction) === version ||
    failedRequests.has(request)
  ) {
    return;
  }

  loadingEdges.set(direction, version);
  try {
    const [week] = await fetchWeeks(shiftPlanningWeek(edge.start, direction));
    if (!week || rangeVersion !== version || refreshing) return;

    if (direction > 0) {
      weeks.value.push(week);
      return;
    }

    const container = scrollContainer.value;
    const anchor = weekSection(edge.key);
    const oldTop = anchor?.offsetTop ?? 0;
    const navigation = navigationVersion;
    weeks.value.unshift(week);
    await nextTick();
    // Keep the visible days in place when inserting the earlier week.
    if (container && anchor && navigationVersion === navigation && rangeVersion === version) {
      container.scrollTop += anchor.offsetTop - oldTop;
    }
  } catch {
    if (rangeVersion === version) failedRequests.set(request, () => extendPlanning(direction));
  } finally {
    if (loadingEdges.get(direction) === version) loadingEdges.delete(direction);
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
  if (scrollTop < preloadDistance) void extendPlanning(-1);
  if (scrollHeight - scrollTop - clientHeight < preloadDistance) void extendPlanning(1);
}

async function refreshPlanning() {
  const first = weeks.value[0];
  const last = weeks.value.at(-1);
  if (!first || !last) return;

  const version = ++rangeVersion;
  refreshing = true;
  try {
    const loaded = await fetchWeeks(first.start, last.start);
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
  await Promise.all([goToWeek(currentWeekStart.value), getUsers(), getUser(), getPacks()]);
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
