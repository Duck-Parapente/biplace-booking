<template>
  <div class="flex gap-1.5 min-w-0">
    <a
      v-if="phoneNumber"
      :href="`tel:${phoneNumber}`"
      class="inline-flex items-center gap-2 max-w-full px-2 py-1 bg-gradient-to-r from-primary-50 to-primary-100 text-primary-700 rounded-md hover:from-primary-100 hover:to-primary-200 transition-all duration-200 text-base border border-primary-200 shadow-sm hover:shadow"
      :title="phoneNumber"
      :aria-label="`Téléphoner au ${phoneNumber}`"
      @click.stop
    >
      <span aria-hidden="true">📞</span>
      <span v-if="showDetails" class="min-w-0 [overflow-wrap:anywhere] text-sm">{{
        phoneNumber
      }}</span>
    </a>
    <a
      v-if="email"
      :href="`mailto:${email}`"
      class="inline-flex items-center gap-2 max-w-full px-2 py-1 bg-gradient-to-r from-secondary-50 to-secondary-100 text-secondary-700 rounded-md hover:from-secondary-100 hover:to-secondary-200 transition-all duration-200 text-base border border-secondary-200 shadow-sm hover:shadow"
      :title="email"
      :aria-label="`Envoyer un email à ${email}`"
      @click.stop
    >
      <span aria-hidden="true">✉️</span>
      <span v-if="showDetails" class="min-w-0 [overflow-wrap:anywhere] text-sm">{{ email }}</span>
    </a>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  phoneNumber?: string | null;
  email?: string | null;
  showDetails?: boolean;
}>();
</script>
