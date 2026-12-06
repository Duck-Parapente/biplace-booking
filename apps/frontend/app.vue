<template>
  <div class="h-screen flex flex-col overflow-x-hidden" :aria-busy="checkingNews">
    <div class="contents" :inert="checkingNews">
      <AppHeader class="flex-shrink-0" />
      <NuxtPage class="flex-1 overflow-y-auto" />
    </div>
    <MandatoryNewsDialog v-if="isAuthenticated && (nextRequired || loadError)" :key="user?.sub" />
  </div>
</template>

<script setup lang="ts">
const { isAuthenticated, user } = useAuth();
const { loading, nextRequired, loadError } = useNews();
const checkingNews = computed(() => isAuthenticated.value && loading.value);
</script>
