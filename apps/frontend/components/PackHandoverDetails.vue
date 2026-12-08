<template>
  <section
    v-if="target || reservationId"
    class="mb-2 rounded-lg border border-secondary-200 bg-white px-3 py-2 text-sm"
    aria-label="Récupération du pack"
  >
    <h2 class="font-semibold text-secondary-700">
      Récupération du pack<span v-if="target"> · {{ formatDate(target.startingDate) }}</span>
    </h2>
    <p v-if="!target">Cette réservation est introuvable pour ce pack.</p>
    <p v-else-if="target.status === ReservationWishStatusDto.CANCELLED">
      Cette réservation a été annulée.
    </p>
    <p
      v-else-if="
        !target.pickupContactId || !target.userId || target.startingDate.slice(0, 10) < today
      "
    >
      Cette réservation ne prévoit plus de remise.
    </p>
    <template v-else>
      <p v-if="target.pickupContactId === target.userId">
        Le planning prévoit que {{ getUserName(target.userId) }} garde le pack.
      </p>
      <p v-else>
        Pour récupérer le pack,
        <UserContactDetails :user-id="target.userId">
          <span class="underline">{{ getUserName(target.userId) }}</span>
        </UserContactDetails>
        peut contacter
        <UserContactDetails :user-id="target.pickupContactId">
          <span class="underline">{{
            getUserName(target.pickupContactId)
          }}</span> </UserContactDetails
        >.
      </p>
      <p v-if="nextHandover?.userId">
        Puis remise prévue le {{ formatDate(nextHandover.startingDate) }} à
        <UserContactDetails :user-id="nextHandover.userId"
          ><span class="underline">{{ getUserName(nextHandover.userId) }}</span></UserContactDetails
        >.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useNow } from '@vueuse/core';
import { type PackReservationsDto, ReservationWishStatusDto } from 'shared';

import { parisDateKey } from '~/composables/useDateHelpers';

const dateFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', dateStyle: 'medium' });
const formatDate = (date: string) => dateFormat.format(new Date(date));

const props = defineProps<{
  reservations: PackReservationsDto['reservations'];
  reservationId?: string;
}>();
const { userData, getUserName } = useUser();
const now = useNow({ interval: 60_000 });
const today = computed(() => parisDateKey(now.value));
const upcoming = computed(() =>
  props.reservations
    .filter(
      (r) =>
        r.startingDate.slice(0, 10) >= today.value &&
        r.status !== ReservationWishStatusDto.CANCELLED,
    )
    .sort((a, b) => a.startingDate.localeCompare(b.startingDate)),
);
const target = computed(() => {
  if (props.reservationId) return props.reservations.find((r) => r.id === props.reservationId);
  const viewer = userData.value?.id;
  if (!viewer) return;
  return upcoming.value.find(
    (r) => r.pickupContactId && (r.userId === viewer || r.pickupContactId === viewer),
  );
});
const nextHandover = computed(() => {
  const pickup = target.value;
  if (!pickup?.userId || pickup.userId !== userData.value?.id) return;
  const next = upcoming.value.find(
    (r) => r.startingDate > pickup.startingDate && r.userId !== pickup.userId,
  );
  if (next?.pickupContactId === pickup.userId) return next;
});
</script>
