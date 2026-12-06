<template>
  <dialog
    ref="dialog"
    aria-labelledby="mandatory-news-title"
    closedby="none"
    class="m-auto w-11/12 max-w-xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-lg bg-white p-6 text-gray-900 shadow-xl backdrop:bg-black/50"
    @cancel.prevent
  >
    <h2
      id="mandatory-news-title"
      ref="heading"
      tabindex="-1"
      class="text-xl font-semibold text-secondary-600"
    >
      {{ current?.title ?? 'Lecture obligatoire' }}
    </h2>
    <template v-if="current">
      <time :datetime="current.date" class="text-sm text-gray-500">{{
        formatDate(current.date)
      }}</time>
      <div class="prose prose-sm mt-4 max-w-none" v-html="current.content" />
    </template>
    <p v-else-if="busy" role="status" class="mt-3 text-gray-600">
      Vérification des lectures en cours…
    </p>
    <p v-if="error" role="alert" class="mt-4 text-sm text-red-700">{{ error }}</p>
    <div v-if="current || error" class="mt-5 flex items-center gap-4">
      <button
        type="button"
        :disabled="busy"
        class="rounded bg-secondary-600 px-4 py-2 text-white disabled:opacity-50"
        @click="error ? loadPending() : acknowledge()"
      >
        {{ error ? 'Actualiser' : busy ? 'Enregistrement…' : 'OK' }}
      </button>
      <button v-if="error" type="button" class="text-sm underline" @click="logout()">
        Se déconnecter
      </button>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import type { PendingNewsEntry } from 'shared';

import { formatDate } from '~/composables/useDateHelpers';

const { callApi } = useApi();
const { logout } = useAuth();
const dialog = ref<HTMLDialogElement | null>(null);
const heading = ref<HTMLHeadingElement | null>(null);
const pending = ref<PendingNewsEntry[]>([]);
const current = computed(() => pending.value[0]);
const busy = ref(false);
const error = ref('');

async function loadPending() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    pending.value = await callApi<PendingNewsEntry[]>('/user/me/news/pending');
    if (!pending.value.length) dialog.value?.close();
  } catch {
    error.value = 'Impossible de vérifier les nouveautés à lire. Actualise pour réessayer.';
  } finally {
    busy.value = false;
  }
}

async function acknowledge() {
  if (busy.value || !current.value) return;
  busy.value = true;
  try {
    await callApi(`/user/me/news/${current.value.acknowledgementId}/acknowledge`, {
      method: 'POST',
    });
    pending.value.shift();
    if (!pending.value.length) dialog.value?.close();
  } catch {
    error.value = 'La confirmation de lecture n’a pas pu être vérifiée. Actualise pour réessayer.';
  } finally {
    busy.value = false;
  }
}

watch(
  current,
  (entry) => {
    if (entry && dialog.value) {
      dialog.value.scrollTop = 0;
      heading.value?.focus();
    }
  },
  { flush: 'post' },
);

onMounted(() => {
  dialog.value?.showModal();
  loadPending();
});
</script>
