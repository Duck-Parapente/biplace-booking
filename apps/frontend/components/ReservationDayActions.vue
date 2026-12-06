<template>
  <div v-if="action" class="mt-2 text-sm" @click.stop>
    <CloseReservationModal
      v-if="action === 'close'"
      :reservation-id="reservationId"
      @closed="emit('changed')"
    />
    <FlightLogEntry
      v-else-if="action === 'log'"
      :reservation-id="reservationId"
      @saved="emit('changed')"
    />
    <template v-else>
      <button
        type="button"
        aria-haspopup="dialog"
        :disabled="busy"
        :aria-busy="busy"
        class="inline-flex items-center gap-1.5 rounded px-2 py-1 font-medium text-secondary-700 hover:bg-gray-100"
        @click="preview"
      >
        <IconUser class="h-4 w-4" aria-hidden="true" /> Déclarer ma participation
      </button>
      <dialog
        v-if="details"
        ref="dialog"
        :aria-labelledby="titleId"
        class="m-auto w-11/12 max-w-sm space-y-4 rounded-xl bg-white p-5 shadow-xl backdrop:bg-black/40"
        @cancel="busy && $event.preventDefault()"
        @close="details = null"
      >
        <h3 :id="titleId" class="text-lg font-semibold">Déclarer ma participation</h3>
        <p>
          Ta part{{ details.estimated ? ' estimée' : '' }} pour cette journée sera de
          <strong
            >{{
              reservationCostShare(
                details.totalCost,
                details.pilotIds.length + 1,
                details.pilotIds.length,
              )
            }}
            Coins</strong
          >.
        </p>
        <p v-if="error" role="alert" class="text-red-700">{{ error }}</p>
        <div class="flex justify-end gap-3">
          <button type="button" class="rounded px-3 py-2" :disabled="busy" @click="dialog?.close()">
            Annuler
          </button>
          <button
            type="button"
            class="rounded bg-secondary-700 px-3 py-2 text-white"
            :disabled="busy"
            @click="claim"
          >
            Confirmer ma participation
          </button>
        </div>
      </dialog>
      <p v-if="error && !details" role="alert" class="mt-1 text-red-700">{{ error }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import {
  MAX_RESERVATION_PILOTS,
  reservationCostShare,
  type ReservationParticipationDto,
} from 'shared';

import { hasReservationDayStarted } from '~/composables/useDateHelpers';

const props = defineProps<{
  reservationId: string;
  day: string;
  holderId?: string | null;
  participantIds: string[];
  confirmed: boolean;
}>();
const emit = defineEmits<{ changed: [] }>();
const { userData } = useUser();
const { callApi } = useApi();
const titleId = useId();
const dialog = ref<HTMLDialogElement | null>(null);
const busy = ref(false);
const error = ref('');
const details = ref<ReservationParticipationDto | null>(null);

const action = computed(() => {
  const pilot = userData.value?.id;
  if (!pilot || !props.holderId || !hasReservationDayStarted(props.day)) return;
  if (pilot === props.holderId) return props.confirmed ? 'close' : undefined;
  if (props.participantIds.includes(pilot)) return 'log';
  if (props.participantIds.length < MAX_RESERVATION_PILOTS - 1) return 'claim';
});

async function preview() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    const current = await callApi<ReservationParticipationDto>(
      `/reservations/${props.reservationId}/participation`,
    );
    if (
      current.pilotIds.includes(userData.value?.id ?? '') ||
      current.pilotIds.length >= MAX_RESERVATION_PILOTS
    ) {
      emit('changed');
      return;
    }
    details.value = current;
    await nextTick();
    dialog.value?.showModal();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Impossible de consulter la réservation.';
  } finally {
    busy.value = false;
  }
}

async function claim() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await callApi(`/reservations/${props.reservationId}/participation/me`, { method: 'PUT' });
    dialog.value?.close();
    emit('changed');
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Impossible de déclarer la participation.';
  } finally {
    busy.value = false;
  }
}
</script>
