<template>
  <div class="h-screen flex flex-col overflow-x-hidden">
    <p
      v-if="checkingNews"
      role="status"
      class="fixed inset-x-0 top-0 z-50 bg-white p-3 text-center text-sm text-gray-700 shadow"
    >
      Vérification des nouveautés…
    </p>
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
