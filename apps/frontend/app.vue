<template>
  <div class="h-screen flex flex-col overflow-x-hidden">
    <AppHeader class="flex-shrink-0" />
    <MandatoryNewsDialog v-if="hasMandatoryNews && isAuthenticated && user?.sub" :key="user.sub" />
    <NuxtPage class="flex-1 overflow-y-auto" />
  </div>
</template>

<script setup lang="ts">
import { NEWS } from 'shared';

const hasMandatoryNews = NEWS.some((entry) => entry.requiresAcknowledgement);
const { isAuthenticated, user } = useAuth();
</script>
