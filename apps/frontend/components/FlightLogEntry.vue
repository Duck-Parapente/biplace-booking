<template>
  <button
    type="button"
    class="inline-flex items-center gap-1.5 rounded px-2 py-1 text-sm font-medium text-secondary-700 hover:bg-gray-100"
    aria-haspopup="dialog"
    @click="open"
  >
    <IconPencil class="h-4 w-4" aria-hidden="true" />
    {{ log ? 'Modifier' : 'Ajouter une saisie' }}
  </button>

  <dialog
    v-if="draft"
    ref="dialog"
    :aria-labelledby="titleId"
    class="m-auto w-11/12 max-w-sm rounded-xl bg-white p-5 shadow-xl backdrop:bg-black/40"
    @cancel="saving && $event.preventDefault()"
    @close="draft = null"
  >
    <form class="space-y-4" @submit.prevent="save">
      <h3 :id="titleId" class="text-lg font-semibold">
        {{ log ? 'Modifier ma saisie' : 'Ajouter une saisie' }}
      </h3>
      <label class="block text-sm"
        >Durée de vol ou de gonflage (minutes)
        <input
          v-model.number="draft.flightTimeMinutes"
          required
          autofocus
          type="number"
          min="0"
          step="1"
          class="mt-1 block w-full rounded border p-2"
        />
      </label>
      <label class="block text-sm"
        >Nombre de vols
        <input
          v-model.number="draft.flightsCount"
          required
          type="number"
          min="0"
          :max="draft.flightTimeMinutes"
          step="1"
          class="mt-1 block w-full rounded border p-2"
        />
      </label>
      <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
      <div class="flex justify-end gap-3">
        <button type="button" :disabled="saving" class="rounded px-3 py-2" @click="dialog?.close()">
          Annuler
        </button>
        <button :disabled="saving" class="rounded bg-secondary-700 px-3 py-2 text-white">
          Enregistrer
        </button>
      </div>
    </form>
  </dialog>
</template>

<script setup lang="ts">
import type { FlightLogInputDto, PilotFlightLogDto } from 'shared';

const props = defineProps<{ reservationId: string; log?: PilotFlightLogDto }>();
const emit = defineEmits<{ saved: [] }>();
const { callApi } = useApi();
const dialog = ref<HTMLDialogElement | null>(null);
const titleId = useId();
const draft = ref<(FlightLogInputDto & { id: string }) | null>(null);
const saving = ref(false);
const error = ref('');

async function open() {
  error.value = '';
  draft.value = {
    id: props.log?.id ?? crypto.randomUUID(),
    flightTimeMinutes: props.log?.flightTimeMinutes ?? 0,
    flightsCount: props.log?.flightsCount ?? 0,
  };
  await nextTick();
  dialog.value?.showModal();
}

async function save() {
  if (saving.value || !draft.value) return;
  const { id, flightsCount, flightTimeMinutes } = draft.value;
  saving.value = true;
  error.value = '';
  try {
    await callApi(`/reservations/${props.reservationId}/flight-logs/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ flightsCount, flightTimeMinutes }),
    });
    dialog.value?.close();
    emit('saved');
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Impossible d’enregistrer la saisie.';
  } finally {
    saving.value = false;
  }
}
</script>
