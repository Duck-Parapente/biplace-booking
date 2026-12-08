export default defineNuxtRouteMiddleware(async (to) => {
  const { isAuthenticated, waitUntilReady } = useAuth();
  const { getUser, isProfileComplete, userData } = useUser();

  await waitUntilReady();

  // Auth0 returns to the home page after login, including for links opened from email.
  if (
    to.path === '/infos-packs' &&
    typeof to.query.reservationId === 'string' &&
    typeof to.query.packId === 'string'
  ) {
    sessionStorage.setItem('pendingPackHandover', to.fullPath);
  }

  if (!isAuthenticated.value) {
    return navigateTo('/login');
  }

  const handover = sessionStorage.getItem('pendingPackHandover');
  if (to.path === '/' && handover?.startsWith('/infos-packs?')) return navigateTo(handover);

  if (to.path === '/mon-compte' || to.path === '/login') {
    return;
  }

  // Check localStorage cache first
  const CACHE_KEY = 'profile_complete_check_061226';
  const CACHE_DURATION = 12 * 60 * 60 * 1000; // 12 hours

  const cachedCheck = localStorage.getItem(CACHE_KEY);
  if (cachedCheck) {
    try {
      const { timestamp, isComplete } = JSON.parse(cachedCheck);
      const isExpired = Date.now() - timestamp > CACHE_DURATION;

      if (!isExpired && isComplete) {
        // Still populate userData if not yet loaded (needed for components that read it)
        if (!userData.value) {
          getUser().catch(console.error);
        }
        return;
      }
    } catch (e) {
      console.warn('Invalid cache data for profile completion check:', e);
      localStorage.removeItem(CACHE_KEY);
    }
  }

  try {
    const user = await getUser();
    const profileComplete = isProfileComplete(user);

    // Cache the result
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        timestamp: Date.now(),
        isComplete: profileComplete,
      }),
    );

    if (!profileComplete) {
      return navigateTo('/mon-compte');
    }
  } catch (error) {
    console.error('Error checking profile completion:', error);
    return navigateTo('/mon-compte');
  }
});
