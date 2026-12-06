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
    <p v-else-if="loading" role="status" class="mt-3 text-gray-600">
      Vérification des lectures en cours…
    </p>
    <p v-if="error" role="alert" class="mt-4 text-sm text-red-700">{{ error }}</p>
    <div v-if="current || error" class="mt-5 flex items-center gap-4">
      <button
        type="button"
        :disabled="saving || loading"
        class="rounded bg-secondary-600 px-4 py-2 text-white disabled:opacity-50"
        @click="loadError ? refresh() : confirmReading()"
      >
        {{ loadError ? 'Actualiser' : saving ? 'Enregistrement…' : 'OK' }}
      </button>
      <button v-if="error" type="button" class="text-sm underline" @click="logout()">
        Se déconnecter
      </button>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { formatDate } from '~/composables/useDateHelpers';

const { nextRequired: current, acknowledge, refresh, loading, loadError } = useNews();
const { logout } = useAuth();
const dialog = ref<HTMLDialogElement | null>(null);
const heading = ref<HTMLHeadingElement | null>(null);
const saving = ref(false);
const saveError = ref('');
const error = computed(() => loadError.value || saveError.value);

async function confirmReading() {
  const id = current.value?.acknowledgementId;
  if (!id || saving.value || loading.value) return;
  saving.value = true;
  saveError.value = '';
  try {
    await acknowledge(id);
  } catch {
    // A changed text or a lost POST response both require the server's current feed.
    if (current.value?.acknowledgementId === id) {
      saveError.value = 'La confirmation de lecture a échoué. Réessaie pour continuer.';
      await refresh();
    }
  } finally {
    saving.value = false;
  }
}

watch(
  () => current.value?.acknowledgementId,
  () => {
    saveError.value = '';
    if (dialog.value) {
      dialog.value.scrollTop = 0;
      heading.value?.focus();
    }
  },
  { flush: 'post' },
);

onMounted(() => {
  dialog.value?.showModal();
  heading.value?.focus();
});
</script>
