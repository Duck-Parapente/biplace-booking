import { createSharedComposable } from '@vueuse/core';
import type { NewsFeedEntry } from 'shared';

export const useNews = createSharedComposable(() => {
  const { callApi, callPublicApi } = useApi();
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const { value: lastSeenVersion, setValue: setLastSeenVersion } = useLocalStorage<number>(
    'news-last-seen-version',
    0,
  );

  const news = ref<NewsFeedEntry[]>([]);
  const loading = ref(true);
  const loadError = ref('');
  const account = computed(() => {
    if (authLoading.value) return undefined;
    return isAuthenticated.value ? user.value?.sub : null;
  });

  // A slow response for the previous account must never replace the current feed.
  let latestRequest = 0;
  async function refresh() {
    const request = ++latestRequest;
    loading.value = true;
    loadError.value = '';
    if (account.value === undefined) return;

    try {
      const fetchNews = account.value === null ? callPublicApi : callApi;
      const feed = await fetchNews<NewsFeedEntry[]>('/news');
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
