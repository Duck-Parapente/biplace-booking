<template>
  <form @submit.prevent="emit('submit')" class="space-y-4">
    <BaseInput id="label" v-model="localForm.label" label="Label" type="text" required />

    <BaseAutocomplete
      id="ownerSearch"
      v-model="ownerSearch"
      :options="userOptions"
      label="Responsable du pack"
      required
      placeholder="Rechercher un utilisateur..."
      no-results-text="Aucun utilisateur trouvé"
      @select="handleOwnerSelect"
    />

    <InfoBox>
      Les informations sur les heures de vol et le nombre de vols correspondent à l'état initial du
      pack, lors de sa création.
    </InfoBox>

    <BaseInput
      id="flightsHours"
      v-model="localForm.flightsHours"
      label="Heures de vol (au 1er mars 2026)"
      type="number"
      :min="0"
      :step="0.5"
    />

    <BaseInput
      id="flightsCount"
      v-model="localForm.flightsCount"
      label="Nombre de vols (au 1er mars 2026)"
      type="number"
      :min="0"
    />

    <BaseInput
      id="description"
      v-model="localForm.description"
      label="Description succinte"
      placeholder="Visible à la création d'une demande"
      type="text"
    />

    <div>
      <label for="details" class="block text-sm font-medium text-secondary-600 mb-1">Détails</label>
      <textarea
        id="details"
        :value="localForm.details ?? ''"
        @input="localForm.details = ($event.target as HTMLTextAreaElement).value"
        placeholder="Visible dans Infos Packs"
        rows="3"
        class="appearance-none w-full min-w-0 max-w-full px-3 py-2 border border-gray-300 rounded text-[16px] leading-normal focus:outline-none focus:ring-2 focus:ring-secondary-600 bg-white resize-y"
      />
    </div>

    <BaseInput
      id="lastControlDate"
      v-model="localForm.lastControlDate"
      label="Date du dernier contrôle"
      type="date"
    />

    <BaseInput
      id="lastRescueFoldingDate"
      v-model="localForm.lastRescueFoldingDate"
      label="Date du dernier pliage secours"
      type="date"
    />

    <div>
      <label class="flex items-center gap-2 text-sm font-medium text-secondary-600">
        <input
          v-model="localForm.isArchived"
          type="checkbox"
          class="h-4 w-4 rounded border-gray-300 text-secondary-600 focus:ring-secondary-600"
        />
        Pack archivé
      </label>
      <p class="mt-1 text-sm text-gray-500">
        Un pack archivé disparaît des choix de réservation et du planning à partir d'aujourd'hui.
        Ses réservations passées restent consultables. Décoche cette case pour le réactiver.
      </p>
    </div>

    <div v-if="error" class="p-3 bg-red-50 text-red-700 text-sm">
      <p><strong>Erreur:</strong> {{ error }}</p>
    </div>

    <div v-if="success" class="p-3 bg-primary-400/20 text-secondary-600 text-sm">
      <p>{{ currentOperationConfig.successMessage }}</p>
    </div>

    <div class="flex gap-3 pt-2">
      <button
        type="submit"
        :disabled="submitting"
        class="flex-1 bg-secondary-600 text-white hover:bg-secondary-700 transition text-sm px-4 py-2 rounded disabled:opacity-50"
      >
        {{
          submitting ? currentOperationConfig.submittingButton : currentOperationConfig.submitButton
        }}
      </button>
      <button
        type="button"
        @click="emit('cancel')"
        :disabled="submitting"
        class="flex-1 bg-gray-200 text-gray-700 hover:bg-gray-300 transition text-sm px-4 py-2 rounded disabled:opacity-50"
      >
        Annuler
      </button>
    </div>
  </form>
</template>

<script setup lang="ts">
import type { CreatePackDto, UserDto, UpdatePackDto } from 'shared';

import type { PackOperationConfig } from '~/composables/usePack';

interface Props {
  users: UserDto[];
  submitting: boolean;
  error: string | null;
  success: boolean;
  modelValue: CreatePackDto | UpdatePackDto;
  currentOperationConfig: PackOperationConfig;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  submit: [];
  cancel: [];
  'update:modelValue': [value: CreatePackDto | UpdatePackDto];
}>();

const localForm = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const ownerSearch = ref('');
const { getUserDisplayName } = useUserHelpers();

const userOptions = computed(() =>
  props.users.map((user) => ({
    value: user.id,
    label: getUserDisplayName(user),
    description: user.email,
  })),
);

const handleOwnerSelect = (userId: string) => {
  emit('update:modelValue', { ...localForm.value, ownerId: userId });
};

watch(ownerSearch, (newValue) => {
  if (!newValue) {
    emit('update:modelValue', { ...localForm.value, ownerId: '' });
  }
});

watch(
  () => props.modelValue.ownerId,
  (ownerId) => {
    if (ownerId && !ownerSearch.value) {
      const user = props.users.find((u) => u.id === ownerId);
      if (user) {
        ownerSearch.value = getUserDisplayName(user);
      }
    } else if (!ownerId) {
      ownerSearch.value = '';
    }
  },
  { immediate: true },
);
</script>
