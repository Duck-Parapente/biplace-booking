<template>
  <div
    class="rounded shadow-sm"
    :class="[
      dayBackground,
      isToday(day.date) ? 'border-2 border-gray-700' : 'border border-gray-200',
    ]"
  >
    <div
      @click="emit('toggle-expanded')"
      class="px-3 py-1.5 cursor-pointer hover:bg-black/5 transition"
      :class="isExpanded ? 'border-b border-gray-200' : ''"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold">
          <DateDisplay :date="day.date" />
        </h3>
        <IconChevronRight
          class="w-4 h-4 transition-transform"
          :class="isExpanded ? 'rotate-90' : ''"
        />
      </div>

      <!-- Pack Status Tags (when collapsed) -->
      <div v-if="!isExpanded" class="flex flex-wrap gap-1 mt-2">
        <template v-for="{ pack, status } in packRows" :key="pack.packId">
          <NuxtLink v-if="!isPastDay" :to="getCreateWishLink(pack)" class="group">
            <BaseTag
              rounded="rounded"
              :variant="status.variant"
              class="transition group-hover:brightness-90"
            >
              {{ pack.packLabel }}
            </BaseTag>
          </NuxtLink>
          <BaseTag v-else rounded="rounded" :variant="status.variant">
            {{ pack.packLabel }}
          </BaseTag>
        </template>
      </div>
    </div>

    <div v-if="isExpanded" class="p-2 space-y-1.5">
      <!-- Pack Slot -->
      <div
        v-for="{ pack, status } in packRows"
        :key="pack.packId"
        class="border border-gray-200 rounded p-2 bg-gray-50"
      >
        <div class="flex items-start justify-between gap-2">
          <span class="text-sm text-secondary-600">{{ pack.packLabel }}</span>

          <div class="flex flex-col items-end gap-1">
            <div class="flex items-stretch gap-1 text-sm">
              <NuxtLink
                v-if="!pack.reservation && !isPastDay"
                :to="getCreateWishLink(pack)"
                class="group"
              >
                <BaseTag
                  rounded="rounded"
                  :variant="status.variant"
                  class="transition group-hover:brightness-90"
                >
                  <component :is="status.icon" class="w-3 h-3 mr-1" />
                  {{ status.label }}
                </BaseTag>
              </NuxtLink>
              <BaseTag v-else-if="!pack.reservation" rounded="rounded" :variant="status.variant">
                <component :is="status.icon" class="w-3 h-3 mr-1" />
                {{ status.label }}
              </BaseTag>
              <PilotDisplay v-else :display-name="status.label" variant="danger" />
              <button
                v-if="pack.reservation && canCancelReservation(pack)"
                @click="handleCancelReservation(pack.reservation.id)"
                class="flex items-center justify-center px-2 py-1 rounded-md bg-red-700 hover:bg-red-800 transition text-white focus:ring-2 focus:ring-red-400"
                aria-label="Annuler la réservation"
              >
                <IconX class="w-3 h-3" />
              </button>
            </div>

            <!-- User Contact Info -->
            <div v-if="pack.reservation" class="space-y-0.5 text-xs text-gray-600 text-right">
              <div v-if="status.email">
                <a :href="`mailto:${status.email}`" class="hover:underline">
                  {{ status.email }}
                </a>
              </div>
              <div v-if="status.phone">
                <a :href="`tel:${status.phone}`" class="hover:underline">
                  {{ status.phone }}
                </a>
              </div>
            </div>
          </div>
        </div>

        <!-- Public Comment -->
        <div v-if="pack.reservation?.publicComment" class="mt-1.5 text-xs text-gray-700 italic">
          "{{ pack.reservation.publicComment }}"
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PackPlanningDto, PlanningDayDto } from 'shared';

import IconCheck from '~/components/icons/IconCheck.vue';
import IconClock from '~/components/icons/IconClock.vue';
import IconX from '~/components/icons/IconX.vue';
import { isToday, isBeforeToday, formatDateToString } from '~/composables/useDateHelpers';

interface Props {
  day: PlanningDayDto;
  isExpanded: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  'toggle-expanded': [];
  'after-cancel-reservation': [];
}>();

const { userData: currentUser, users } = useUser();
const { getUserDisplayName } = useUserHelpers();
const { isPackManagedByCurrentUser } = usePack();
const { cancelReservation } = useReservation();

const isPastDay = computed(() => isBeforeToday(props.day.date));
const dayBackground = computed(() => {
  const weekday = new Date(props.day.date).getDay();
  if (weekday === 0 || weekday === 6) return isPastDay.value ? 'bg-slate-200' : 'bg-slate-100';
  return isPastDay.value ? 'bg-gray-100' : 'bg-white';
});

const canCancelReservation = (pack: PackPlanningDto): boolean => {
  if (!pack.reservation) return false;
  if (!pack.reservation.isCancelable) return false;

  const isAfterNow = new Date(props.day.date) > new Date();

  // User can cancel their own reservation
  if (pack.reservation.userId === currentUser.value?.id && isAfterNow) return true;

  // Admin/Manager can cancel reservations on packs they manage
  return isPackManagedByCurrentUser(pack.packId);
};

const handleCancelReservation = async (reservationId: string) => {
  if (!confirm('Es-tu sûr de vouloir annuler cette réservation ?')) return;

  try {
    await cancelReservation(reservationId);
    emit('after-cancel-reservation');
  } catch (error) {
    console.error('Error deleting reservation:', error);
    alert('Erreur lors de la suppression de la réservation');
  }
};

const getReservedUser = (userId: string | undefined) => {
  if (!userId) return undefined;
  return users.value.find((u) => u.id === userId);
};

const getCreateWishLink = (pack: PackPlanningDto) => ({
  path: '/mes-demandes',
  query: { date: formatDateToString(new Date(props.day.date)), packId: pack.packId },
});

function getPackStatus(pack: PackPlanningDto) {
  if (pack.reservation) {
    const user = getReservedUser(pack.reservation.userId);
    return {
      variant: 'danger' as const,
      label: getUserDisplayName(user) ?? 'Admin',
      phone: user?.phoneNumber,
      email: user?.email,
    };
  }
  if (pack.pendingWishesCount > 0) {
    return {
      variant: 'warning' as const,
      icon: IconClock,
      label: `${pack.pendingWishesCount} ${pack.pendingWishesCount > 1 ? 'demandes' : 'demande'}`,
    };
  }
  return {
    variant: 'success' as const,
    icon: IconCheck,
    label: 'Disponible',
  };
}

const packRows = computed(() =>
  props.day.packs.map((pack) => ({ pack, status: getPackStatus(pack) })),
);
</script>
