<template>
  <div class="mt-2 text-sm">
    <button
      type="button"
      class="font-medium text-secondary-700 underline"
      :aria-expanded="open"
      @click="toggle"
    >
      {{ claimable ? 'J’ai participé' : 'Carnet de la journée' }}
    </button>
    <div
      v-if="open"
      class="mt-2 space-y-3 rounded border border-gray-200 bg-white p-3"
      :aria-busy="busy"
    >
      <p v-if="busy" role="status">Chargement…</p>
      <p v-if="error" role="alert" class="text-red-700">{{ error }}</p>
      <template v-if="details">
        <ul class="space-y-1">
          <li v-for="(pilot, index) in details.pilotIds" :key="pilot">
            {{ getUserName(pilot) }} ·
            {{ reservationCostShare(details.totalCost, details.pilotIds.length, index) }} Coins
          </li>
        </ul>
        <p v-if="details.estimated" class="text-gray-600">Parts estimées avant clôture.</p>
        <template v-if="position < 0 && details.pilotIds.length < MAX_RESERVATION_PILOTS">
          <p>En confirmant ta participation, ta part sera de {{ prospectiveShare }} Coins.</p>
          <button
            type="button"
            class="rounded bg-secondary-700 px-3 py-1.5 text-white"
            :disabled="busy"
            @click="claim"
          >
            Confirmer ma participation
          </button>
        </template>

        <ul v-if="details.flightLogs.length" class="divide-y border-t border-gray-200">
          <li
            v-for="log in details.flightLogs"
            :key="log.id"
            class="flex flex-wrap items-center gap-2 py-1.5"
          >
            <span
              >{{ log.pilotId ? getUserName(log.pilotId) : 'Pilote inconnu' }} ·
              {{ log.flightsCount }} vol(s) · {{ log.flightTimeMinutes }} min</span
            >
            <button
              v-if="log.pilotId === userData?.id"
              type="button"
              class="text-secondary-700 underline"
              :disabled="busy"
              @click="edit(log)"
            >
              Modifier
            </button>
          </li>
        </ul>
        <p v-else class="text-gray-600">Aucune saisie pour cette journée.</p>
        <button
          v-if="position >= 0 && !draft"
          type="button"
          class="text-secondary-700 underline"
          :disabled="busy"
          @click="edit()"
        >
          Ajouter une saisie
        </button>
        <form v-if="draft" class="space-y-2 border-t pt-2" @submit.prevent="save">
          <label class="block"
            >Durée de vol ou de gonflage (minutes)
            <input
              v-model.number="draft.flightTimeMinutes"
              required
              type="number"
              min="0"
              step="1"
              class="ml-1 w-20 rounded border p-1"
            />
          </label>
          <label class="block"
            >Nombre de vols
            <input
              v-model.number="draft.flightsCount"
              required
              type="number"
              min="0"
              :max="draft.flightTimeMinutes"
              step="1"
              class="ml-1 w-20 rounded border p-1"
            />
          </label>
          <button class="rounded bg-secondary-700 px-3 py-1.5 text-white" :disabled="busy">
            Enregistrer
          </button>
          <button type="button" class="ml-3 underline" :disabled="busy" @click="draft = null">
            Annuler
          </button>
        </form>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  MAX_RESERVATION_PILOTS,
  reservationCostShare,
  type PilotFlightLogDto,
  type FlightLogInputDto,
  type ReservationParticipationDto,
} from 'shared';

const props = defineProps<{ reservationId: string; claimable?: boolean }>();
const emit = defineEmits<{ claimed: [] }>();
const { userData, getUserName } = useUser();
const { callApi } = useApi();
const open = ref(false);
const busy = ref(false);
const error = ref('');
const details = ref<ReservationParticipationDto | null>(null);
const draft = ref<(FlightLogInputDto & { id: string }) | null>(null);
const position = computed(() => details.value?.pilotIds.indexOf(userData.value?.id ?? '') ?? -1);
const prospectiveShare = computed(() => {
  if (!details.value) return 0;
  const count = details.value.pilotIds.length;
  return reservationCostShare(details.value.totalCost, count + 1, count);
});

async function refresh() {
  details.value = await callApi<ReservationParticipationDto>(
    `/reservations/${props.reservationId}/participation`,
  );
}

async function perform(action: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await action();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Impossible d’enregistrer la demande.';
  } finally {
    busy.value = false;
  }
}

function toggle() {
  open.value = !open.value;
  if (open.value) void perform(refresh);
}

function claim() {
  return perform(async () => {
    await callApi(`/reservations/${props.reservationId}/participation/me`, { method: 'PUT' });
    await refresh();
    emit('claimed');
  });
}

function edit(log?: PilotFlightLogDto) {
  draft.value = {
    id: log?.id ?? crypto.randomUUID(),
    flightsCount: log?.flightsCount ?? 0,
    flightTimeMinutes: log?.flightTimeMinutes ?? 0,
  };
}

function save() {
  return perform(async () => {
    if (!draft.value) return;
    const { id, flightsCount, flightTimeMinutes } = draft.value;
    await callApi(`/reservations/${props.reservationId}/flight-logs/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ flightsCount, flightTimeMinutes }),
    });
    await refresh();
    draft.value = null;
  });
}
</script>
