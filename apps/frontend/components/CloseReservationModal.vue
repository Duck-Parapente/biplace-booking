<template>
  <button
    @click="openModal"
    class="w-full bg-yellow-50 hover:bg-yellow-100 border-t border-yellow-100 p-3 text-sm font-medium text-yellow-800 transition flex items-center justify-center gap-2"
  >
    <IconCheck class="w-4 h-4" />
    Clôturer la réservation
  </button>

  <div
    v-if="showModal"
    class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50"
    @click.self="closeModal"
  >
    <div class="bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6">
      <h3 class="text-xl font-semibold mb-4 text-secondary-600">Clôturer la réservation</h3>
      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div v-if="summary" class="rounded bg-gray-50 p-3 text-sm">
          <h4 class="font-semibold">Vols déjà saisis</h4>
          <p v-for="row in pilotTotals" :key="row.id ?? 'unknown'">
            {{ row.id ? getUserName(row.id) : 'Pilote inconnu' }} · {{ row.count }} vol(s) ·
            {{ row.minutes }} min
          </p>
          <p v-if="!summary.flightLogs.length">Aucun vol saisi.</p>
        </div>
        <p v-if="summaryError" role="alert" class="text-red-700">{{ summaryError }}</p>
        <p class="text-sm font-medium">Dernière saisie du titulaire (facultative)</p>
        <BaseInput
          id="flightTimeMinutes"
          v-model.number="form.flightTimeMinutes"
          label="Minutes supplémentaires de vol ou de gonflage"
          type="number"
          min="0"
          required
          placeholder="Ex: 30"
        />

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">
            Nombre de vols <span class="text-red-500">*</span>
          </label>
          <div class="flex items-center gap-3">
            <button
              type="button"
              @click="decrementFlightsCount"
              :disabled="form.flightsCount <= 0"
              class="w-10 h-10 flex items-center justify-center bg-gray-200 text-gray-700 hover:bg-gray-300 transition rounded disabled:opacity-50"
            >
              <span class="text-lg font-medium">−</span>
            </button>
            <input
              :value="form.flightsCount"
              type="number"
              readonly
              class="w-16 text-center px-3 py-2 border border-gray-300 rounded-lg bg-gray-50"
            />
            <button
              type="button"
              @click="incrementFlightsCount"
              class="w-10 h-10 flex items-center justify-center bg-gray-200 text-gray-700 hover:bg-gray-300 transition rounded"
            >
              <span class="text-lg font-medium">+</span>
            </button>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Vérifications <span class="text-red-500">*</span>
          </label>
          <div class="space-y-2">
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="checklist.cleanHarness"
                type="checkbox"
                class="w-4 h-4 text-secondary-600 border-gray-300 rounded focus:ring-secondary-600"
              />
              <span class="text-sm text-gray-700">Sellette propre</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="checklist.dryWing"
                type="checkbox"
                class="w-4 h-4 text-secondary-600 border-gray-300 rounded focus:ring-secondary-600"
              />
              <span class="text-sm text-gray-700">Voile sèche</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="checklist.okHelmet"
                type="checkbox"
                class="w-4 h-4 text-secondary-600 border-gray-300 rounded focus:ring-secondary-600"
              />
              <span class="text-sm text-gray-700">Casque OK</span>
            </label>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1"> Observations </label>
          <textarea
            v-model="form.packNote"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-secondary-600 focus:border-transparent"
            rows="3"
            placeholder="Note visible par tout le monde"
          ></textarea>
        </div>

        <div>
          <label class="flex items-center gap-2 cursor-pointer">
            <input
              v-model="form.shouldWarnPackOwner"
              type="checkbox"
              class="w-4 h-4 text-secondary-600 border-gray-300 rounded focus:ring-secondary-600"
            />
            <span class="text-sm font-medium text-gray-700"> Prévenir le responsable du pack </span>
          </label>
        </div>

        <div v-if="flightTimeError" class="p-3 bg-red-50 text-red-700 text-sm">
          <p>{{ flightTimeError }}</p>
        </div>

        <div v-if="closeError" class="p-3 bg-red-50 text-red-700 text-sm">
          <p><strong>Erreur:</strong> {{ closeError }}</p>
        </div>

        <div v-if="closeSuccess" class="p-3 bg-primary-400/20 text-secondary-600 text-sm">
          <p>✓ Réservation clôturée avec succès</p>
        </div>

        <div class="flex gap-3 pt-2">
          <button
            type="submit"
            :disabled="
              !summary || closing || closeSuccess || !isChecklistComplete || !!flightTimeError
            "
            class="flex-1 bg-secondary-600 text-white hover:bg-secondary-700 transition text-sm px-4 py-2 rounded disabled:opacity-50"
          >
            {{ closing ? 'Clôture...' : 'Clôturer' }}
          </button>
          <button
            type="button"
            @click="closeModal"
            :disabled="closing"
            class="flex-1 bg-gray-200 text-gray-700 hover:bg-gray-300 transition text-sm px-4 py-2 rounded disabled:opacity-50"
          >
            Annuler
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ReservationParticipationDto } from 'shared';

const props = defineProps<{ reservationId: string }>();
const emit = defineEmits<{ closed: [] }>();
const { callApi } = useApi();
const { getUserName } = useUser();
const summary = ref<ReservationParticipationDto | null>(null);
const summaryError = ref('');
const pilotTotals = computed(() => {
  const totals = new Map<string | null, { id: string | null; count: number; minutes: number }>();
  for (const id of summary.value?.pilotIds ?? []) totals.set(id, { id, count: 0, minutes: 0 });
  for (const log of summary.value?.flightLogs ?? []) {
    const row = totals.get(log.pilotId) ?? { id: log.pilotId, count: 0, minutes: 0 };
    row.count += log.flightsCount;
    row.minutes += log.flightTimeMinutes;
    totals.set(log.pilotId, row);
  }
  return [...totals.values()];
});

const showModal = ref(false);

const checklist = ref({
  cleanHarness: false,
  dryWing: false,
  okHelmet: false,
});

const isChecklistComplete = computed(() => {
  return checklist.value.cleanHarness && checklist.value.dryWing && checklist.value.okHelmet;
});

// Un vol doit durer au moins 1 minute : on ne peut pas avoir plus de vols que de minutes
const flightTimeError = computed(() => {
  if (form.value.flightsCount > form.value.flightTimeMinutes) {
    return 'Minimum 1 minute par vol. Vérifiez le temps de vol et le nombre de vols.';
  }
  return null;
});

const form = ref({
  flightTimeMinutes: 0,
  flightsCount: 0,
  packNote: '',
  shouldWarnPackOwner: false,
});

// Composables
const { closeReservation, closing, closeError, closeSuccess } = useReservation();

// Flights count steppers
const incrementFlightsCount = () => {
  form.value.flightsCount += 1;
};

const decrementFlightsCount = () => {
  if (form.value.flightsCount > 0) {
    form.value.flightsCount -= 1;
  }
};

// Close modal helper
const closeModal = () => {
  showModal.value = false;
};

// Form submission
const handleSubmit = async () => {
  if (flightTimeError.value || closing.value) return;
  const { flightTimeMinutes, flightsCount, ...checks } = form.value;
  await closeReservation(props.reservationId, {
    ...checks,
    ...(flightTimeMinutes || flightsCount ? { flightTimeMinutes, flightsCount } : {}),
  });
  if (closeSuccess.value) {
    closeModal();
    emit('closed');
  }
};

// Reset form when modal opens
const resetForm = () => {
  form.value = {
    flightTimeMinutes: 0,
    flightsCount: 0,
    packNote: '',
    shouldWarnPackOwner: false,
  };
  checklist.value = {
    cleanHarness: false,
    dryWing: false,
    okHelmet: false,
  };
  // Reset success/error states
  closeSuccess.value = false;
  closeError.value = null;
  closing.value = false;
};

async function openModal() {
  resetForm();
  summary.value = null;
  summaryError.value = '';
  showModal.value = true;
  try {
    summary.value = await callApi<ReservationParticipationDto>(
      `/reservations/${props.reservationId}/participation`,
    );
  } catch (err) {
    summaryError.value = err instanceof Error ? err.message : 'Impossible de charger le carnet.';
  }
}
</script>
