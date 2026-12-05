export default defineNuxtRouteMiddleware(async (to) => {
  const { isAuthenticated, waitUntilReady } = useAuth();
  const { getUser, isProfileComplete, userData } = useUser();
  const lastProfileCheck = useState<number>('lastProfileCheck', () => 0);

  await waitUntilReady();

  if (!isAuthenticated.value) {
    return navigateTo('/login');
  }

  if (to.path === '/mon-compte' || to.path === '/login') {
    return;
  }

  const cacheDuration = 12 * 60 * 60 * 1000;
  if (Date.now() - lastProfileCheck.value < cacheDuration && isProfileComplete(userData.value)) {
    return;
  }

  try {
    const user = await getUser();
    const profileComplete = isProfileComplete(user);
    lastProfileCheck.value = Date.now();

    if (!profileComplete) {
      return navigateTo('/mon-compte');
    }
  } catch (error) {
    console.error('Error checking profile completion:', error);
    return navigateTo('/mon-compte');
  }
});
