<template>
  <div class="bg-gray-50">
    <div class="flex items-center justify-between p-2 max-w-[800px] mx-auto">
      <button
        @click="$emit('previous')"
        class="px-2 py-1 text-gray-600 hover:text-secondary-600 hover:bg-gray-100/80 rounded-lg transition-all duration-200"
        aria-label="Semaine précédente"
      >
        <IconChevronLeft class="w-4 h-4" />
      </button>
      <div class="flex items-center gap-2">
        <p class="text-base font-medium text-gray-700">
          {{ formatWeekRange(currentWeekStart) }}
        </p>
        <button
          @click="$emit('today')"
          :disabled="todayVisible"
          class="p-1 rounded-lg transition-colors"
          :class="
            todayVisible ? 'text-gray-400' : 'text-blue-500 hover:text-blue-600 hover:bg-blue-50'
          "
          aria-label="Revenir à aujourd’hui"
        >
          <IconTarget class="w-4 h-4" />
        </button>
      </div>
      <button
        @click="$emit('next')"
        class="px-2 py-1 text-gray-600 hover:text-secondary-600 hover:bg-gray-100/80 rounded-lg transition-all duration-200"
        aria-label="Semaine suivante"
      >
        <IconChevronRight class="w-4 h-4" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatWeekRange } from '~/composables/useDateHelpers';

defineProps<{ currentWeekStart: Date; todayVisible: boolean }>();

defineEmits<{
  next: [];
  previous: [];
  today: [];
}>();
</script>
