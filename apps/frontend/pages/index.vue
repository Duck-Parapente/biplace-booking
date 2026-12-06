<template>
  <main class="h-full flex flex-col bg-gray-50 overflow-hidden">
    <PlanningWeekSelector
      :current-week-start="currentWeekStart"
      :today-visible="todayVisible"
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
import { useNow } from '@vueuse/core';
import type { PackPlanningDto } from 'shared';
import { computed, onMounted, ref, watch } from 'vue';

import IconPlus from '~/components/icons/IconPlus.vue';
import { formatDateToString, formatWeekRange } from '~/composables/useDateHelpers';
import { planningDateKey } from '~/composables/usePlanning';

definePageMeta({
  middleware: 'auth',
  pageTitle: 'Planning',
});

const { getUsers, getUser } = useUser();
const { isAdminOrManager } = useAuth();
const { getPacks } = usePack();
const { resetSubmissionState } = useReservationForm();
const { selectedPacks, togglePack, setSelectedPacks } = useSelectedPacks();

const {
  currentWeekStart,
  weeks,
  scrollContainer,
  failedRequests,
  retryPlanning,
  previousWeek,
  nextWeek,
  openPlanning,
  goToToday,
  handleHistoryKey,
  handleWheel,
  handleScroll,
  refreshPlanning,
} = usePlanningNavigation();
const now = useNow({ interval: 60_000 });
const todayKey = computed(() => planningDateKey(now.value));
const todayVisible = ref(false);

watch(
  [scrollContainer, todayKey, () => weeks.value.map((week) => week.key)],
  ([container, day], _, onCleanup) => {
    const card = container?.querySelector(`[data-planning-day="${day}"]`);
    if (!container || !card) {
      todayVisible.value = false;
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        todayVisible.value = entry.isIntersecting && entry.intersectionRect.height > 0;
      },
      { root: container, threshold: [0, 0.001] },
    );
    observer.observe(card);
    onCleanup(() => observer.disconnect());
  },
  { flush: 'post' },
);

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

onMounted(async () => {
  await Promise.all([openPlanning(), getUsers(), getUser(), getPacks()]);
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
