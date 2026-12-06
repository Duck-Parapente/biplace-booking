<template>
  <button
    type="button"
    aria-haspopup="dialog"
    @click="openModal"
    :class="
      participant
        ? 'inline-flex items-center gap-1.5 rounded px-2 py-1 text-sm font-medium text-secondary-700 hover:bg-gray-100'
        : 'w-full rounded bg-yellow-50 hover:bg-yellow-100 p-3 text-sm font-medium text-yellow-800 flex items-center justify-center gap-2'
    "
  >
    <IconPencil v-if="participant" class="h-4 w-4" aria-hidden="true" />
    <IconCheck v-else class="h-4 w-4" aria-hidden="true" />
    {{ title }}
  </button>

  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    @cancel="busy && $event.preventDefault()"
    class="m-auto w-11/12 max-w-md max-h-[90vh] overflow-y-auto rounded-lg bg-white p-6 shadow-xl backdrop:bg-black/50"
  >
    <h3 :id="titleId" class="text-xl font-semibold mb-4 text-secondary-600">{{ title }}</h3>
    <form @submit.prevent="handleSubmit" class="space-y-4">
      <p v-if="loggedTotals" class="rounded bg-gray-50 p-3 text-sm text-gray-700">
        Déjà saisi pour la journée, tous pilotes confondus · {{ loggedTotals.count }}
        {{ loggedTotals.count > 1 ? 'vols' : 'vol' }} · {{ loggedTotals.minutes }} min de vol et de
        gonflage
      </p>
      <p v-if="participant" class="text-sm text-gray-600">
        Une fois enregistrée, ta saisie est définitive.
      </p>
      <p v-if="holderAlreadyLogged" class="text-sm text-gray-600">
        Tes vols sont déjà enregistrés pour cette journée.
      </p>
      <template v-else>
        <BaseInput
          :id="timeId"
          v-model.number="form.flightTimeMinutes"
          label="Ton temps de vol et de gonflage pour la journée (minutes)"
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
              @click="form.flightsCount--"
              aria-label="Retirer un vol"
              :disabled="form.flightsCount <= 0"
              class="w-10 h-10 flex items-center justify-center bg-gray-200 text-gray-700 hover:bg-gray-300 transition rounded disabled:opacity-50"
            >
              <span class="text-lg font-medium">−</span>
            </button>
            <input
              :value="form.flightsCount"
              type="number"
              aria-label="Nombre de vols"
              readonly
              class="w-16 text-center px-3 py-2 border border-gray-300 rounded-lg bg-gray-50"
            />
            <button
              type="button"
              @click="form.flightsCount++"
              aria-label="Ajouter un vol"
              class="w-10 h-10 flex items-center justify-center bg-gray-200 text-gray-700 hover:bg-gray-300 transition rounded"
            >
              <span class="text-lg font-medium">+</span>
            </button>
          </div>
        </div>
      </template>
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
        <label :for="noteId" class="block text-sm font-medium text-gray-700 mb-1"
          >Observations</label
        >
        <textarea
          :id="noteId"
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

      <p v-if="error" role="alert" class="rounded bg-red-50 p-3 text-sm text-red-700">
        {{ error }}
      </p>
      <div class="flex gap-3 pt-2">
        <button
          type="submit"
          :disabled="!canSubmit"
          class="flex-1 bg-secondary-600 text-white hover:bg-secondary-700 transition text-sm px-4 py-2 rounded disabled:opacity-50"
        >
          {{ participant ? 'Enregistrer ma saisie' : 'Clôturer' }}
        </button>
        <button
          type="button"
          @click="dialog?.close()"
          :disabled="busy"
          class="flex-1 bg-gray-200 text-gray-700 hover:bg-gray-300 transition text-sm px-4 py-2 rounded disabled:opacity-50"
        >
          Annuler
        </button>
      </div>
    </form>
  </dialog>
</template>

<script setup lang="ts">
import type { ReservationParticipationDto } from 'shared';

const props = defineProps<{ reservationId: string; participant?: boolean }>();
const emit = defineEmits<{ saved: [notificationFailed: boolean] }>();
const { callApi } = useApi();
const { closeReservation } = useReservation();
const title = computed(() =>
  props.participant ? 'Ajouter une saisie' : 'Clôturer la réservation',
);
const titleId = useId();
const timeId = useId();
const noteId = useId();
const dialog = ref<HTMLDialogElement | null>(null);
const busy = ref(false);
const ready = ref(false);
const error = ref('');
const logId = ref('');
const loggedTotals = ref<{ count: number; minutes: number } | null>(null);
const holderAlreadyLogged = ref(false);
const emptyForm = () => ({
  flightTimeMinutes: 0,
  flightsCount: 0,
  packNote: '',
  shouldWarnPackOwner: false,
});
const form = ref(emptyForm());
const checklist = ref({ cleanHarness: false, dryWing: false, okHelmet: false });
const flightTimeError = computed(() =>
  form.value.flightsCount > form.value.flightTimeMinutes
    ? 'Prévois au moins une minute par vol.'
    : '',
);
const canSubmit = computed(
  () =>
    ready.value &&
    !busy.value &&
    !flightTimeError.value &&
    Object.values(checklist.value).every(Boolean),
);

async function openModal() {
  error.value = '';
  form.value = emptyForm();
  checklist.value = { cleanHarness: false, dryWing: false, okHelmet: false };
  loggedTotals.value = null;
  holderAlreadyLogged.value = false;
  ready.value = !!props.participant;
  dialog.value?.showModal();
  if (props.participant) {
    logId.value = crypto.randomUUID();
    return;
  }
  try {
    const details = await callApi<ReservationParticipationDto>(
      `/reservations/${props.reservationId}/participation`,
    );
    if (details.flightLogs.length) {
      loggedTotals.value = details.flightLogs.reduce(
        (total, log) => ({
          count: total.count + log.flightsCount,
          minutes: total.minutes + log.flightTimeMinutes,
        }),
        { count: 0, minutes: 0 },
      );
    }
    holderAlreadyLogged.value = details.flightLogs.some(
      (log) => log.pilotId === details.pilotIds[0],
    );
    ready.value = true;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Impossible de consulter le carnet.';
  }
}

async function handleSubmit() {
  if (!canSubmit.value) return;
  busy.value = true;
  error.value = '';
  try {
    let notificationFailed = false;
    if (props.participant) {
      const result = await callApi<{ notificationFailed?: boolean }>(
        `/reservations/${props.reservationId}/flight-logs/${logId.value}`,
        { method: 'PUT', body: JSON.stringify(form.value) },
      );
      notificationFailed = !!result.notificationFailed;
    } else {
      const { packNote, shouldWarnPackOwner, ...log } = form.value;
      await closeReservation(props.reservationId, {
        packNote,
        shouldWarnPackOwner,
        ...(!holderAlreadyLogged.value && (log.flightTimeMinutes || log.flightsCount) ? log : {}),
      });
    }
    dialog.value?.close();
    emit('saved', notificationFailed);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Impossible d’enregistrer le carnet.';
  } finally {
    busy.value = false;
  }
}
</script>
