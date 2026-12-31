import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, I18nManager, Platform } from 'react-native';
import { Stack, useRouter, useSegments, usePathname, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuthState } from '@/hooks/useAuthState';
import { useBadgeUpdater } from '@/hooks/useBadgeUpdater';
import { useNetworkMonitor } from '@/hooks/useNetworkMonitor';
import { useFamilyListener } from '@/hooks/useFamilyListener';
import { useFamilyIdRehydrate } from '@/hooks/useFamilyIdRehydrate';
import { useFamilyMigration } from '@/hooks/useFamilyMigration';
import { useWarrantiesListener } from '@/hooks/useWarrantiesListener';
import { useCreditsListener } from '@/hooks/useCreditsListener';
import { useDocumentsListener } from '@/hooks/useDocumentsListener';
import { useSubscriptionsListener } from '@/hooks/useSubscriptionsListener';
import { useOccasionsListener } from '@/hooks/useOccasionsListener';
import { useOccasionListsListener } from '@/hooks/useOccasionListsListener';
import { useReminderSync } from '@/hooks/useReminderSync';
import { usePushSync } from '@/hooks/usePush';
import { useNotificationNavigation } from '@/hooks/useNotificationNavigation';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';
import { AlertHost } from '@/components/redeemy/AlertHost';
import { AppFrame } from '@/components/redeemy/AppFrame';
import { OfflineToast } from '@/components/redeemy/OfflineToast';
import { Toast } from '@/components/redeemy/Toast';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useUIStore } from '@/stores/uiStore';
import { AuthStatus } from '@/types/userTypes';
import { configureGoogleSignIn } from '@/lib/auth';
import { logEvent } from '@/lib/eventLog';
import { getSavedLanguage, resolveLanguage, initI18n, applyRTL, restartApp } from '@/lib/i18n';
import { TicketLoader } from '@/components/redeemy/brand/TicketLoader';
import { hideSplash } from '@/lib/splash';

// The forms. In the browser they stay over the screen they came from: on a wide window
// StepFormScreen draws them as a dialog with that screen dimmed around it.
const FORM_PRESENTATION = Platform.OS === 'web' ? 'transparentModal' : 'modal';

// One-time module-level setup
configureGoogleSignIn();

function AuthGate({ children }: { children: React.ReactNode }) {
  useAuthState();
  useBadgeUpdater();
  useNetworkMonitor();
  useFamilyIdRehydrate();
  const familyId = useSettingsStore((s) => s.familyId);
  useFamilyListener(familyId);

  const currentUser = useAuthStore((s) => s.currentUser);
  useWarrantiesListener(currentUser?.uid ?? null, familyId ?? null);
  useCreditsListener(currentUser?.uid ?? null, familyId ?? null);
  useDocumentsListener(currentUser?.uid ?? null, familyId ?? null);
  useSubscriptionsListener(currentUser?.uid ?? null, familyId ?? null);
  useOccasionsListener(currentUser?.uid ?? null, familyId ?? null);
  useOccasionListsListener(currentUser?.uid ?? null);
  useReminderSync();
  usePushSync();
  useFamilyMigration();

  const router = useRouter();
  const segments = useSegments();
  const pathname = usePathname();
  const authStatus = useAuthStore((s) => s.authStatus);
  const hasOnboarded = useSettingsStore((s) => s.hasOnboarded);
  const colors = useAppTheme();
  const isDark = useIsDark();

  // Fire `app_opened` once per cold start, after the user is authenticated.
  // Firestore rules require auth on the events/ collection, so we wait for it.
  const appOpenedLogged = useRef(false);
  useEffect(() => {
    if (appOpenedLogged.current) return;
    if (!currentUser?.uid) return;
    appOpenedLogged.current = true;
    void logEvent('app_opened');
  }, [currentUser?.uid]);

  // A link opened while signed out (e.g. from a reminder) is kept until after
  // sign-in. Only the first page: after a sign-out the next person starts at home.
  const linkedPath = useRef<string | null>(null);
  const wasSignedIn = useRef(false);

  useEffect(() => {
    if (authStatus === AuthStatus.LOADING) return;
    if (authStatus === AuthStatus.AUTHENTICATED) wasSignedIn.current = true;
    const inAuthGroup = segments[0] === 'auth';
    // A list invite shows who invites and to what before signing in
    const onInvite = segments[0] === 'invite';
    if (authStatus === AuthStatus.UNAUTHENTICATED && !inAuthGroup && !onInvite) {
      if (!wasSignedIn.current && pathname !== '/' && pathname !== '/onboarding') linkedPath.current = pathname;
      router.replace('/auth/sign-in');
    } else if (authStatus === AuthStatus.AUTHENTICATED && inAuthGroup) {
      const invite = useUIStore.getState().pendingInvite;
      if (invite) {
        // Straight back to the invite: joining comes before the tour
        useUIStore.getState().setPendingInvite(null);
        router.replace(`/invite/${invite}`);
      } else if (!hasOnboarded) {
        router.replace('/onboarding');
      } else {
        router.replace((linkedPath.current ?? '/(tabs)') as Href);
        linkedPath.current = null;
      }
    }
  }, [authStatus, segments, pathname, router, hasOnboarded]);

  useNotificationNavigation(authStatus === AuthStatus.AUTHENTICATED);

  // The page's opening screen (web) stays until it is known whether someone is signed in
  useEffect(() => {
    if (authStatus !== AuthStatus.LOADING) hideSplash();
  }, [authStatus]);

  if (authStatus === AuthStatus.LOADING) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <TicketLoader />
      </View>
    );
  }

  return (
    <AppFrame>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {children}
      <OfflineToast />
      <Toast />
      <AlertHost />
    </AppFrame>
  );
}

export default function RootLayout() {
  const [i18nReady, setI18nReady] = useState(false);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const colors = useAppTheme();

  useEffect(() => {
    getSavedLanguage().then((pref) => {
      const lang = resolveLanguage(pref);
      const needsRestart = applyRTL(lang);
      if (needsRestart) {
        // RTL direction changed (e.g. first launch on Hebrew device) — restart
        // silently before the user sees any UI so layout is correct from the start.
        restartApp();
        return;
      }
      initI18n(lang);
      setLanguage(pref);
      setI18nReady(true);
    });
  }, []);

  if (!i18nReady) {
    return (
      // Before the language is known: a short wait shows nothing (the loader needs its words)
      <View style={[styles.loading, { backgroundColor: colors.background }]} />
    );
  }

  return (
    <AuthGate>
      <Stack
        screenOptions={{
          // iOS UIKit auto-mirrors push animations in RTL, so 'default' gives
          // physical-left entry in Hebrew and physical-right in English with no
          // override needed. Android does NOT auto-mirror, so we flip explicitly.
          // (Setting slide_from_left on iOS RTL would double-flip back to physical right.)
          animation:
            Platform.OS === 'ios'
              ? 'default'
              : I18nManager.isRTL
                ? 'slide_from_left'
                : 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="auth/sign-in" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="auth/sign-up" options={{ headerShown: false }} />
        <Stack.Screen name="auth/forgot-password" options={{ headerShown: false }} />
        <Stack.Screen
          name="add-credit"
          options={{ headerShown: false, presentation: FORM_PRESENTATION }}
        />
        <Stack.Screen
          name="add-warranty"
          options={{ headerShown: false, presentation: FORM_PRESENTATION }}
        />
        <Stack.Screen name="credit/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="warranty/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="store/[name]" options={{ headerShown: false }} />
        <Stack.Screen name="subscription/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="add-subscription" options={{ headerShown: false, presentation: FORM_PRESENTATION }} />
        <Stack.Screen name="stores" options={{ headerShown: false }} />
        <Stack.Screen name="account" options={{ headerShown: false }} />
        <Stack.Screen name="history" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ headerShown: false }} />
        <Stack.Screen name="privacy" options={{ headerShown: false }} />
        <Stack.Screen name="notification-settings" options={{ headerShown: false }} />
        <Stack.Screen name="family/create" options={{ headerShown: false }} />
        <Stack.Screen name="family/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="family/join" options={{ headerShown: false }} />
        <Stack.Screen name="quick-add" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="add-occasion" options={{ headerShown: false, presentation: FORM_PRESENTATION }} />
        <Stack.Screen name="occasion/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="add-document" options={{ headerShown: false, presentation: FORM_PRESENTATION }} />
        <Stack.Screen name="document/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="occasion-lists/index" options={{ headerShown: false }} />
        <Stack.Screen name="occasion-lists/create" options={{ headerShown: false }} />
        <Stack.Screen name="occasion-lists/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="invite/[code]" options={{ headerShown: false }} />
      </Stack>
    </AuthGate>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
