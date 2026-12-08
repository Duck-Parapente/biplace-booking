<template>
  <main class="h-full flex flex-col bg-gray-50 overflow-hidden">
    <div class="flex-1 p-3 max-w-xl mx-auto w-full flex flex-col min-h-0">
      <dialog
        ref="profileDialog"
        aria-labelledby="profile-dialog-title"
        aria-describedby="profile-dialog-description"
        closedby="none"
        class="m-auto w-11/12 max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-lg bg-white p-5 text-gray-900 shadow-xl backdrop:bg-black/50"
        @cancel.prevent
      >
        <h2 id="profile-dialog-title" class="text-lg font-semibold">Complète ton profil</h2>
        <p id="profile-dialog-description" class="mt-2 text-sm text-gray-700">
          Renseigne les champs suivants, puis clique sur <strong>Mettre à jour</strong>.
        </p>
        <ul class="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li v-for="field in missingProfileFields" :key="field.key">{{ field.label }}</li>
        </ul>
        <button
          type="button"
          class="mt-4 rounded bg-secondary-600 px-4 py-2 text-sm text-white hover:bg-secondary-700"
          autofocus
          @click="acknowledgeMissingFields"
        >
          J’ai compris
        </button>
      </dialog>

      <div
        v-if="userData"
        class="mb-4 p-3 bg-white shadow-sm border-l-4"
        :class="userStatus(userData).borderColor"
      >
        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="text-sm font-medium text-gray-900">Statut de ton compte</p>
            <p v-if="userData.activeUntil" class="text-xs text-gray-500 mt-1">
              Actif jusqu'au {{ new Date(userData.activeUntil).toLocaleDateString('fr-FR') }}
            </p>
          </div>
          <span :class="userStatus(userData).badgeClasses">
            <span :class="userStatus(userData).dotClasses"></span>
            {{ userStatus(userData).label }}
          </span>
        </div>
      </div>

      <div
        v-if="showAdhesionBanner"
        class="mb-4 p-3 bg-yellow-50 border-l-4 border-yellow-600 shadow-sm"
      >
        <p class="text-sm font-medium text-gray-900 mb-2">💳 Cotisation biplace 2027</p>
        <p class="text-xs text-gray-700 mb-3">
          Tu as réglé ta cotisation biplace pour 2027 ? Si oui, demande à un admin de mettre à jour
          ton statut. Sinon, tu peux payer ta cotisation:
        </p>
        <a
          :href="adhesionLink"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-block bg-yellow-600 text-white text-sm px-4 py-2 rounded hover:bg-yellow-700 transition"
        >
          Ca se passe sur Helloasso →
        </a>
      </div>

      <div v-if="loading">
        <p class="text-gray-500">Chargement...</p>
      </div>

      <div v-else-if="error" class="p-3 bg-red-50 text-red-700">
        <p><strong>Erreur:</strong> {{ error }}</p>
      </div>

      <div v-else-if="userData" class="flex-1 overflow-y-auto">
        <form @submit.prevent="updateUser" class="space-y-3 bg-white p-3 rounded-lg shadow-sm">
          <div>
            <label for="email" class="block text-sm font-medium text-secondary-600 mb-1">
              Email
            </label>
            <input
              id="email"
              type="email"
              :value="userData.email"
              readonly
              class="w-full px-3 py-2 bg-gray-50 text-gray-500"
            />
          </div>

          <div>
            <label for="currentScore" class="block text-sm font-medium text-secondary-600 mb-1">
              Coins (12 derniers mois)
            </label>
            <input
              id="currentScore"
              type="number"
              :value="userData.currentScore || 0"
              readonly
              class="w-full px-3 py-2 bg-gray-50 text-gray-500 mb-2"
            />
          </div>

          <div>
            <label for="firstName" class="block text-sm font-medium text-secondary-600 mb-1">
              Prénom <span class="text-red-500">*</span>
            </label>
            <input
              id="firstName"
              v-model="formData.firstName"
              type="text"
              required
              minlength="2"
              maxlength="50"
              placeholder="Utilise ton vrai prénom"
              class="w-full px-3 py-2 bg-gray-50 focus:bg-primary-400/10 focus:outline-none"
            />
            <p v-if="validationErrors.firstName" class="mt-1 text-xs text-red-600">
              {{ validationErrors.firstName }}
            </p>
          </div>

          <div>
            <label for="lastName" class="block text-sm font-medium text-secondary-600 mb-1">
              Nom <span class="text-red-500">*</span>
            </label>
            <input
              id="lastName"
              v-model="formData.lastName"
              type="text"
              required
              minlength="2"
              maxlength="50"
              placeholder="Utilise ton vrai nom"
              class="w-full px-3 py-2 bg-gray-50 focus:bg-primary-400/10 focus:outline-none"
            />
            <p v-if="validationErrors.lastName" class="mt-1 text-xs text-red-600">
              {{ validationErrors.lastName }}
            </p>
          </div>

          <p v-if="isCityMissing" id="city-help" class="text-xs text-gray-600">
            Indique le numéro, la rue et le code postal dans <strong>Adresse</strong> (ex. 26 Av.
            Félix Viallet, 38000). Saisis ta commune dans <strong>Ville</strong> (ex. Grenoble).
          </p>

          <div>
            <label for="address" class="block text-sm font-medium text-secondary-600 mb-1">
              Adresse <span class="text-red-500">*</span>
            </label>
            <input
              id="address"
              :aria-describedby="isCityMissing ? 'city-help' : undefined"
              v-model="formData.address"
              type="text"
              required
              minlength="5"
              maxlength="200"
              class="w-full px-3 py-2 bg-gray-50 focus:bg-primary-400/10 focus:outline-none"
            />
            <p v-if="validationErrors.address" class="mt-1 text-xs text-red-600">
              {{ validationErrors.address }}
            </p>
          </div>

          <div>
            <label for="city" class="block text-sm font-medium text-secondary-600 mb-1">
              Ville <span class="text-red-500">*</span>
            </label>
            <input
              id="city"
              :aria-describedby="isCityMissing ? 'city-help' : undefined"
              v-model.trim="formData.city"
              type="text"
              autocomplete="address-level2"
              required
              class="w-full px-3 py-2 bg-gray-50 focus:bg-primary-400/10 focus:outline-none"
            />
            <p v-if="validationErrors.city" class="mt-1 text-xs text-red-600">
              {{ validationErrors.city }}
            </p>
          </div>

          <div>
            <label for="phoneNumber" class="block text-sm font-medium text-secondary-600 mb-1">
              Téléphone <span class="text-red-500">*</span>
            </label>
            <input
              id="phoneNumber"
              v-model="formData.phoneNumber"
              type="tel"
              required
              pattern="^(\+33|0)[1-9](\d{2}){4}$"
              placeholder="Ex: 0612345678"
              class="w-full px-3 py-2 bg-gray-50 focus:bg-primary-400/10 focus:outline-none"
            />
            <p v-if="validationErrors.phoneNumber" class="mt-1 text-xs text-red-600">
              {{ validationErrors.phoneNumber }}
            </p>
          </div>

          <div v-if="updateError" class="p-3 bg-red-50 text-red-700 text-sm">
            <p><strong>Erreur:</strong> {{ updateError }}</p>
          </div>

          <div v-if="updateSuccess" class="p-3 bg-primary-400/20 text-secondary-600 text-sm">
            <p>✓ Informations mises à jour</p>
          </div>

          <div class="pt-3">
            <button
              type="submit"
              :disabled="updating"
              class="bg-secondary-600 text-white transition text-sm px-4 py-2 rounded disabled:opacity-50"
            >
              {{ updating ? 'Mise à jour...' : 'Mettre à jour' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { adhesionLink } from 'shared';

import type { UserFormData, ValidationErrors } from '~/types/user';

definePageMeta({
  middleware: 'auth',
  pageTitle: 'Mon compte',
});

const {
  userData,
  loading,
  error,
  updating,
  updateError,
  updateSuccess,
  getUser,
  updateUser: updateUserData,
  validateUserForm,
  getMissingProfileFields,
} = useUser();

const { getDisplay: userStatus } = useUserStatus();

const profileDialog = ref<HTMLDialogElement | null>(null);
const missingProfileFields = computed(() => getMissingProfileFields(userData.value));
const isCityMissing = computed(() => missingProfileFields.value.some(({ key }) => key === 'city'));

const acknowledgeMissingFields = () => {
  profileDialog.value?.close();
  const firstMissingField = missingProfileFields.value[0];
  if (firstMissingField) document.getElementById(firstMissingField.key)?.focus();
};

const showAdhesionBanner = computed(() => {
  if (!userData.value?.isActive) return true;
  if (!userData.value?.activeUntil) return false;

  const activeUntil = new Date(userData.value.activeUntil);
  const oneMonthBefore = new Date(activeUntil);
  oneMonthBefore.setMonth(oneMonthBefore.getMonth() - 1);
  return new Date() >= oneMonthBefore;
});

const formData = ref<UserFormData>({
  firstName: '',
  lastName: '',
  address: '',
  city: '',
  phoneNumber: '',
});

const validationErrors = ref<ValidationErrors>({
  firstName: '',
  lastName: '',
  address: '',
  city: '',
  phoneNumber: '',
});

onMounted(async () => {
  try {
    await getUser();

    if (userData.value) {
      formData.value = {
        firstName: userData.value.firstName || '',
        lastName: userData.value.lastName || '',
        address: userData.value.address || '',
        city: userData.value.city || '',
        phoneNumber: userData.value.phoneNumber || '',
      };

      if (missingProfileFields.value.length > 0) {
        await nextTick();
        profileDialog.value?.showModal();
      }
    }
  } catch (e) {
    console.error('Error loading user:', e);
  }
});

const updateUser = async () => {
  try {
    const validation = validateUserForm(formData.value);
    validationErrors.value = validation.errors;

    if (!validation.isValid) {
      return;
    }

    await updateUserData(formData.value);
    if (sessionStorage.getItem('pendingPackHandover')) await navigateTo('/');
  } catch (e) {
    console.error('Error updating user:', e);
  }
};
</script>
