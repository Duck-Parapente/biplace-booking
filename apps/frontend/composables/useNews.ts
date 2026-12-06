import { NEWS } from 'shared';

const CURRENT_VERSION = Math.max(...NEWS.map((n) => n.version));

export const useNews = () => {
  const { value: lastSeenVersion, setValue: setLastSeenVersion } = useLocalStorage<number>(
    'news-last-seen-version',
    0,
  );

  const hasNewsToShow = computed(() => lastSeenVersion.value < CURRENT_VERSION);

  const markAsSeen = () => {
    setLastSeenVersion(CURRENT_VERSION);
  };

  return {
    news: NEWS,
    currentVersion: CURRENT_VERSION,
    hasNewsToShow,
    lastSeenVersion,
    markAsSeen,
  };
};
