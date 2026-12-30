// The page a tapped reminder opens stays open while the app starts (AuthGate in app/_layout.tsx)
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { Text } from 'react-native';
import { Slot } from 'expo-router';
import { act, renderRouter } from 'expo-router/testing-library';
import RootLayout from '@/app/_layout';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { AuthStatus } from '@/types/userTypes';

jest.mock('@/hooks/useAuthState', () => ({ useAuthState: () => {} }));
jest.mock('@/hooks/useBadgeUpdater', () => ({ useBadgeUpdater: () => {} }));
jest.mock('@/hooks/useNetworkMonitor', () => ({ useNetworkMonitor: () => {} }));
jest.mock('@/hooks/useFamilyListener', () => ({ useFamilyListener: () => {} }));
jest.mock('@/hooks/useFamilyIdRehydrate', () => ({ useFamilyIdRehydrate: () => {} }));
jest.mock('@/hooks/useFamilyMigration', () => ({ useFamilyMigration: () => {} }));
jest.mock('@/hooks/useWarrantiesListener', () => ({ useWarrantiesListener: () => {} }));
jest.mock('@/hooks/useCreditsListener', () => ({ useCreditsListener: () => {} }));
jest.mock('@/hooks/useDocumentsListener', () => ({ useDocumentsListener: () => {} }));
jest.mock('@/hooks/useSubscriptionsListener', () => ({ useSubscriptionsListener: () => {} }));
jest.mock('@/hooks/useOccasionsListener', () => ({ useOccasionsListener: () => {} }));
jest.mock('@/hooks/useOccasionListsListener', () => ({ useOccasionListsListener: () => {} }));
jest.mock('@/hooks/useReminderSync', () => ({ useReminderSync: () => {} }));
jest.mock('@/hooks/usePush', () => ({ usePushSync: () => {} }));
jest.mock('@/hooks/useNotificationNavigation', () => ({ useNotificationNavigation: () => {} }));
jest.mock('@/components/redeemy/AlertHost', () => ({ AlertHost: () => null }));
jest.mock('@/components/redeemy/AppFrame', () => ({ AppFrame: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/components/redeemy/OfflineToast', () => ({ OfflineToast: () => null }));
jest.mock('@/components/redeemy/Toast', () => ({ Toast: () => null }));
jest.mock('@/components/redeemy/brand/TicketLoader', () => ({ TicketLoader: () => null }));
jest.mock('@/lib/auth', () => ({ configureGoogleSignIn: () => {} }));
jest.mock('@/lib/eventLog', () => ({ logEvent: async () => {} }));
jest.mock('@/lib/splash', () => ({ hideSplash: () => {} }));
jest.mock('@/lib/i18n', () => ({ getSavedLanguage: async () => 'he', resolveLanguage: () => 'he', initI18n: () => {}, applyRTL: () => false, restartApp: () => {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/** Every page of the app by its real address, each showing only its name. */
const appDir = path.join(__dirname, '..', 'app');
const pages = Object.fromEntries(
  (readdirSync(appDir, { recursive: true }) as string[])
    .filter((file) => file.endsWith('.tsx') && !file.endsWith('_layout.tsx'))
    .map((file) => file.replace(/\.tsx$/, ''))
    .map((name) => [name, () => <Text>{name}</Text>]),
);

async function start(initialUrl: string) {
  useAuthStore.setState({ authStatus: AuthStatus.LOADING, currentUser: null });
  useSettingsStore.setState({ hasOnboarded: true });
  const app = renderRouter({ _layout: RootLayout, '(tabs)/_layout': () => <Slot />, ...pages }, { initialUrl });
  await act(async () => {});
  return app;
}
const answer = (authStatus: AuthStatus) => act(async () => { useAuthStore.setState({ authStatus }); });

it.each(['/credit/c', '/warranty/w', '/document/d', '/subscription/s', '/occasion/o', '/subscriptions'])(
  '%s opens once it is known who is signed in', async (url) => {
    const app = await start(url);
    await answer(AuthStatus.AUTHENTICATED);
    expect(app.getPathname()).toBe(url);
  });

it('is kept through signing in', async () => {
  const app = await start('/credit/c');
  await answer(AuthStatus.UNAUTHENTICATED);
  expect(app.getPathname()).toBe('/auth/sign-in');
  await answer(AuthStatus.AUTHENTICATED);
  expect(app.getPathname()).toBe('/credit/c');
});
