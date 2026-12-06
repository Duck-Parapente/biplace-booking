<template>
  <details v-if="user" class="min-w-0" @click.stop>
    <summary
      class="flex items-center gap-1 w-fit max-w-full list-none cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 [&::-webkit-details-marker]:hidden"
      :aria-label="`Coordonnées de ${getUserName(user.id)}`"
    >
      <slot :user="user" />
      <span aria-hidden="true" class="text-xs text-gray-400">▾</span>
    </summary>
    <UserContactLinks
      :phone-number="user.phoneNumber"
      :email="user.email"
      show-details
      class="mt-2 flex-col items-start"
    />
    <NuxtLink
      :to="{ path: '/contacts', hash: `#contact-${user.id}` }"
      class="mt-1.5 inline-flex items-center gap-2 rounded-md border border-gray-200 bg-white px-2 py-1 text-sm text-secondary-700 shadow-sm hover:bg-gray-50"
      :aria-label="`Voir la fiche de ${getUserName(user.id)}`"
    >
      <IconUser class="h-4 w-4" aria-hidden="true" />
      Voir la fiche contact
    </NuxtLink>
  </details>
  <slot v-else :user="user" />
</template>

<script setup lang="ts">
const props = defineProps<{
  userId?: string;
}>();

const { users, getUserName } = useUser();
const user = computed(() => users.value.find((user) => user.id === props.userId));
</script>
