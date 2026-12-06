import { createSharedComposable } from '@vueuse/core';
import type { NewsFeedEntry } from 'shared';

export const useNews = createSharedComposable(() => {
  const { callApi } = useApi();
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const { value: lastSeenVersion, setValue: setLastSeenVersion } = useLocalStorage<number>(
    'news-last-seen-version',
    0,
  );

  const news = ref<NewsFeedEntry[]>([]);
  const loading = ref(false);
  const loadError = ref('');
  const account = computed(() =>
    isAuthenticated.value && !authLoading.value ? user.value?.sub : undefined,
  );

  // A slow response for the previous account must never replace the current feed.
  let latestRequest = 0;
  async function refresh() {
    const request = ++latestRequest;
    loading.value = !!account.value;
    loadError.value = '';
    if (!account.value) return;

    try {
      const feed = await callApi<NewsFeedEntry[]>('/news');
      if (request === latestRequest) news.value = feed;
    } catch {
      if (request === latestRequest) loadError.value = 'Impossible de charger les nouveautés.';
    } finally {
      if (request === latestRequest) loading.value = false;
    }
  }

  watch(
    account,
    () => {
      news.value = [];
      refresh();
    },
    { immediate: true },
  );

  const nextRequired = computed(() => news.value.find((entry) => entry.acknowledgementId));
  const optionalVersion = computed(() =>
    Math.max(
      0,
      ...news.value.filter((entry) => !entry.requiresAcknowledgement).map((entry) => entry.version),
    ),
  );
  const hasNewsToShow = computed(
    () => optionalVersion.value > lastSeenVersion.value || !!nextRequired.value,
  );

  function markAsSeen() {
    if (optionalVersion.value > lastSeenVersion.value) setLastSeenVersion(optionalVersion.value);
  }

  async function acknowledge(id: string) {
    await callApi(`/user/me/news/${id}/acknowledge`, { method: 'POST' });
    const entry = news.value.find((entry) => entry.acknowledgementId === id);
    if (entry) delete entry.acknowledgementId;
  }

  return {
    news,
    loading,
    loadError,
    refresh,
    nextRequired,
    hasNewsToShow,
    lastSeenVersion,
    markAsSeen,
    acknowledge,
  };
});
