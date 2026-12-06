<template>
  <div class="mt-2 text-sm">
    <button
      type="button"
      class="font-medium text-secondary-700 underline"
      :aria-expanded="open"
      @click="toggle"
    >
      Carnet de la journée
    </button>
    <div
      v-if="open && (details || error)"
      class="mt-2 space-y-3 rounded border border-gray-200 bg-white p-3"
      :aria-busy="busy"
    >
      <p v-if="error" role="alert" class="text-red-700">{{ error }}</p>
      <template v-if="details">
        <ul class="space-y-1">
          <li v-for="(pilot, index) in details.pilotIds" :key="pilot">
            {{ getUserName(pilot) }} ·
            {{ reservationCostShare(details.totalCost, details.pilotIds.length, index) }} Coins
          </li>
        </ul>
        <p v-if="details.estimated" class="text-gray-600">Parts estimées avant clôture.</p>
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
            <FlightLogEntry
              v-if="log.pilotId === userData?.id"
              :reservation-id="reservationId"
              :log="log"
              @saved="refresh"
            />
          </li>
        </ul>
        <p v-else class="text-gray-600">Aucune saisie pour cette journée.</p>
        <FlightLogEntry v-if="position >= 0" :reservation-id="reservationId" @saved="refresh" />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reservationCostShare, type ReservationParticipationDto } from 'shared';

const props = defineProps<{ reservationId: string }>();
const { userData, getUserName } = useUser();
const { callApi } = useApi();
const open = ref(false);
const busy = ref(false);
const error = ref('');
const details = ref<ReservationParticipationDto | null>(null);
const position = computed(() => details.value?.pilotIds.indexOf(userData.value?.id ?? '') ?? -1);
async function refresh() {
  busy.value = true;
  error.value = '';
  try {
    details.value = await callApi<ReservationParticipationDto>(
      `/reservations/${props.reservationId}/participation`,
    );
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Impossible de consulter le carnet.';
  } finally {
    busy.value = false;
  }
}

function toggle() {
  open.value = !open.value;
  if (open.value) void refresh();
}
</script>
