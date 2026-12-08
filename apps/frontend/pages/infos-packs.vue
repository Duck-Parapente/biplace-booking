<template>
  <main class="h-full flex flex-col bg-gray-50 overflow-hidden">
    <div class="flex-1 p-3 max-w-4xl mx-auto w-full flex flex-col min-h-0">
      <select
        id="pack-select"
        v-model="selectedPackId"
        @change="handlePackSelect(selectedPackId)"
        class="mb-2 w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-secondary-600 focus:border-transparent"
      >
        <option :value="null">Sélectionner un pack...</option>
        <option v-for="pack in packOptions" :key="pack.value" :value="pack.value">
          {{ pack.label }}
        </option>
      </select>

      <PackHandoverDetails
        v-if="packData"
        :reservations="packData.reservations"
        :reservation-id="linkedReservationId"
      />
      <PackInfoCard v-if="selectedPackId && packData" :pack-data="packData" />

      <div v-if="error" class="bg-red-50 text-red-700 p-3 rounded-lg">
        <p><strong>Erreur:</strong> {{ error }}</p>
      </div>

      <div v-else-if="!selectedPackId" class="text-gray-500 text-center p-8">
        <p>Veuillez sélectionner un pack pour voir le carnet de vol.</p>
      </div>

      <PackTimeline
        v-else-if="packData"
        :key="selectedPackId ?? undefined"
        :reservations="packData.reservations"
        :notes="packNotes"
        :is-admin="isAdmin"
        @reservation-click="handleReservationClick"
        @reservation-changed="refreshSelectedPack"
        @note-edit="handleNoteEdit"
      />
    </div>

    <button
      v-if="selectedPackId"
      type="button"
      class="fixed bottom-4 right-4 w-12 h-12 bg-amber-400 hover:bg-amber-500 text-white rounded-full shadow-lg flex items-center justify-center text-2xl transition z-40"
      title="Ajouter une note"
      @click="openNoteModal"
    >
      ✏️
    </button>

    <EditCostModal
      v-if="editingReservation"
      :open="editModalOpen"
      :reservation-id="editingReservation.id"
      :automatic-cost="editingReservation.automaticCost"
      :current-manual-cost="editingReservation.manualCost"
      @close="closeEditModal"
      @updated="handleCostUpdated"
    />

    <PackNoteModal
      v-if="selectedPackId"
      :open="noteModalOpen"
      :pack-id="selectedPackId"
      :note="editingNote"
      @close="closeNoteModal"
      @created="handleNoteCreated"
      @updated="handleNoteUpdated"
    />
  </main>
</template>

<script setup lang="ts">
import type { PackReservationsDto, PackNoteDto } from 'shared';

import type { AutocompleteOption } from '~/components/atoms/BaseAutocomplete.vue';

definePageMeta({
  middleware: 'auth',
  pageTitle: 'Infos packs',
});

type ReservationItem = PackReservationsDto['reservations'][0];

const route = useRoute();
const packsLoaded = ref(false);
const linkedReservationId = computed(() =>
  route.query.packId === selectedPackId.value && typeof route.query.reservationId === 'string'
    ? route.query.reservationId
    : undefined,
);
const { callApi } = useApi();
const { packs, getPacks, getPackNotes } = usePack();
const { isAdmin } = useAuth();

const { value: selectedPackId } = useLocalStorage<string | null>('selectedPackId', null);
const packData = ref<PackReservationsDto | null>(null);
const packNotes = ref<PackNoteDto[]>([]);
let reservationRequest = 0;
let notesRequest = 0;
const error = ref<string | null>(null);
const editModalOpen = ref<boolean>(false);
const noteModalOpen = ref<boolean>(false);
const editingReservation = ref<ReservationItem | null>(null);
const editingNote = ref<PackNoteDto | null>(null);

const packOptions = computed<AutocompleteOption[]>(() => {
  return packs.value
    .sort((a, b) => a.order - b.order)
    .map((pack) => ({
      value: pack.id,
      label: pack.isArchived ? `${pack.label} (archivé)` : pack.label,
    }));
});

const handlePackSelect = async (packId: string | null) => {
  if (route.query.packId && route.query.packId !== packId) {
    await navigateTo({ path: '/infos-packs', query: packId ? { packId } : {} }, { replace: true });
    return;
  }
  await loadSelectedPack(packId);
};

async function loadSelectedPack(packId: string | null) {
  ++reservationRequest;
  ++notesRequest;
  packData.value = null;
  packNotes.value = [];
  error.value = null;
  if (packId) await refreshSelectedPack();
}

async function refreshSelectedPack() {
  const packId = selectedPackId.value;
  if (packId) await Promise.all([fetchPackReservations(packId), fetchPackNotes(packId)]);
}

const fetchPackReservations = async (packId: string) => {
  const request = ++reservationRequest;
  error.value = null;
  try {
    const data = await callApi<PackReservationsDto>(
      `/reservations/pack?packId=${encodeURIComponent(packId)}`,
    );
    if (request === reservationRequest) packData.value = data;
  } catch (err) {
    if (request === reservationRequest) {
      error.value =
        err instanceof Error ? err.message : 'Impossible de charger les réservations du pack';
    }
  }
};

const fetchPackNotes = async (packId: string) => {
  const request = ++notesRequest;
  try {
    const notes = await getPackNotes(packId);
    if (request === notesRequest) packNotes.value = notes;
  } catch (err) {
    console.error('Failed to fetch pack notes:', err);
  }
};

const handleReservationClick = (reservation: ReservationItem) => {
  editingReservation.value = reservation;
  editModalOpen.value = true;
};

const closeEditModal = () => {
  editModalOpen.value = false;
  editingReservation.value = null;
};

const handleCostUpdated = async () => {
  if (selectedPackId.value) {
    await fetchPackReservations(selectedPackId.value);
  }
};

const openNoteModal = () => {
  editingNote.value = null;
  noteModalOpen.value = true;
};

const closeNoteModal = () => {
  noteModalOpen.value = false;
  editingNote.value = null;
};

const handleNoteEdit = (note: PackNoteDto) => {
  editingNote.value = note;
  noteModalOpen.value = true;
};

const handleNoteCreated = async () => {
  if (selectedPackId.value) {
    await fetchPackNotes(selectedPackId.value);
  }
};

const handleNoteUpdated = async () => {
  if (selectedPackId.value) {
    await fetchPackNotes(selectedPackId.value);
  }
};

watch([packsLoaded, () => route.query.packId], async ([ready, packId]) => {
  if (!ready) return;
  if (packId !== undefined && !packs.value.some((pack) => pack.id === packId)) {
    selectedPackId.value = null;
    await loadSelectedPack(null);
    error.value = 'Le pack indiqué dans le lien est introuvable.';
    return;
  }
  if (typeof packId === 'string') selectedPackId.value = packId;
  await loadSelectedPack(selectedPackId.value);
});

onMounted(async () => {
  try {
    await getPacks();
    packsLoaded.value = true;
    sessionStorage.removeItem('pendingPackHandover');
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Impossible de charger les packs.';
  }
});
</script>
