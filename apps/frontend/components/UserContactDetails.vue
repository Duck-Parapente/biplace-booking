<template>
  <template v-if="user">
    <button
      type="button"
      class="min-w-0 max-w-full rounded text-left hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary-600"
      aria-haspopup="dialog"
      :aria-label="`Coordonnées de ${getUserName(user.id)}`"
      @click.stop="openContact"
    >
      <slot :user="user" />
    </button>

    <dialog
      v-if="showContact"
      ref="dialog"
      :aria-labelledby="titleId"
      class="m-auto w-11/12 max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-xl bg-white p-0 text-gray-900 shadow-xl backdrop:bg-black/40"
      @click.stop.self="dialog?.close()"
      @close="showContact = false"
    >
      <div class="p-4 sm:p-5">
        <div class="mb-3 flex items-center justify-between gap-3">
          <h2 :id="titleId" class="min-w-0 break-words text-lg font-semibold">
            {{ getUserName(user.id) }}
          </h2>
          <button
            type="button"
            autofocus
            aria-label="Fermer"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100"
            @click="dialog?.close()"
          >
            <IconX class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <UserContactLinks
          :phone-number="user.phoneNumber"
          :email="user.email"
          show-details
          class="flex-col"
        />

        <NuxtLink
          :to="{ path: '/contacts', hash: `#contact-${user.id}` }"
          class="mt-4 flex items-center justify-between gap-2 border-t border-gray-200 pt-3 text-sm font-medium text-secondary-700 hover:underline"
        >
          Voir la fiche contact
          <IconChevronRight class="h-4 w-4" aria-hidden="true" />
        </NuxtLink>
      </div>
    </dialog>
  </template>
  <slot v-else :user="user" />
</template>

<script setup lang="ts">
import { useId } from 'vue';

const props = defineProps<{
  userId?: string;
}>();

const { users, getUserName } = useUser();
const user = computed(() => users.value.find((user) => user.id === props.userId));
const titleId = useId();
const dialog = ref<HTMLDialogElement | null>(null);
const showContact = ref(false);

async function openContact() {
  showContact.value = true;
  await nextTick();
  dialog.value?.showModal();
}
</script>
