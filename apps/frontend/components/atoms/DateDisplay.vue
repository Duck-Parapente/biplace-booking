<template>
  <span class="flex items-baseline gap-2">
    <span class="font-bold" :class="emphasized ? 'text-secondary-800' : 'text-secondary-600'">
      {{ formatDateLong(date).day }}
      {{ formatDateLong(date).month }}
    </span>
    <span
      class="text-xs"
      :class="emphasized ? 'font-semibold text-slate-700' : 'font-normal text-gray-400'"
    >
      {{ formatDateLong(date).weekday }}
    </span>
  </span>
</template>

<script setup lang="ts">
import { formatDateLong } from '~/composables/useDateHelpers';

interface Props {
  date: string;
  emphasized?: boolean;
}

const props = defineProps<Props>();
</script>
