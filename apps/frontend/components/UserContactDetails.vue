<template>
  <details v-if="user?.phoneNumber || user?.email" class="min-w-0" @click.stop>
    <summary
      class="flex items-center gap-1 w-fit max-w-full list-none cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 [&::-webkit-details-marker]:hidden"
      :aria-label="`Coordonnées de ${getUserName(userId)}`"
    >
      <slot />
      <span aria-hidden="true" class="text-xs text-gray-400">▾</span>
    </summary>
    <UserContactLinks
      :phone-number="user.phoneNumber"
      :email="user.email"
      show-details
      class="mt-2 flex-col items-start"
    />
  </details>
  <slot v-else />
</template>

<script setup lang="ts">
const props = defineProps<{
  userId: string;
}>();

const { users, getUserName } = useUser();
const user = computed(() => users.value.find((user) => user.id === props.userId));
</script>
