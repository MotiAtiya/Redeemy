import { useEffect } from 'react';
import { AppState } from 'react-native';
import i18n from '@/lib/i18n';
import { formatCurrency } from '@/lib/formatCurrency';
import { cancelAllNotifications } from '@/lib/notifications';
import { computeReminders } from '@/lib/reminders/computeReminders';
import { deliverReminders } from '@/lib/reminders/deliverReminders';
import { useAuthStore } from '@/stores/authStore';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { listsSettled, useOccasionListsStore } from '@/stores/occasionListsStore';
import { reminderLevelOf } from '@/lib/occasionLists';
import { CURRENCY_SYMBOLS, useSettingsStore, type CurrencyCode } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { useSyncStore } from '@/stores/syncStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { AuthStatus } from '@/types/userTypes';

const DEBOUNCE_MS = 800;

function syncNow(): void {
  const { currentUser, authStatus } = useAuthStore.getState();
  if (authStatus !== AuthStatus.AUTHENTICATED || !currentUser) return;
  // Before the server confirmed every list, a missing item may just not have arrived.
  if (!Object.values(useSyncStore.getState().confirmed).every(Boolean)) return;
  if (!listsSettled(useOccasionListsStore.getState())) return;

  const settings = useSettingsStore.getState();
  void deliverReminders(
    computeReminders(
      {
        credits: useCreditsStore.getState().credits,
        warranties: useWarrantiesStore.getState().warranties,
        subscriptions: useSubscriptionsStore.getState().subscriptions,
        occasions: useOccasionsStore.getState().occasions,
        documents: useDocumentsStore.getState().documents,
        occasionListLevels: Object.fromEntries(
          useOccasionListsStore.getState().lists.map((list) => [list.id, reminderLevelOf(list.members, currentUser.uid)]),
        ),
      },
      settings,
      {
        now: new Date(),
        language: i18n.language,
        t: (key, params) => i18n.t(key, params ?? {}) as string,
        formatAmount: (amount, currency) =>
          formatCurrency(amount, CURRENCY_SYMBOLS[(currency as CurrencyCode) ?? 'ILS']),
      },
    ),
  );
}

/**
 * Keeps this device's reminders in step with the data. Screens never schedule
 * or cancel anything: adding, editing, deleting, changing a setting or receiving
 * a family member's change all end up here. Call once at the root.
 */
export function useReminderSync(): void {
  const authStatus = useAuthStore((s) => s.authStatus);

  useEffect(() => {
    if (authStatus === AuthStatus.UNAUTHENTICATED) {
      void cancelAllNotifications();
      return;
    }
    if (authStatus !== AuthStatus.AUTHENTICATED) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(syncNow, DEBOUNCE_MS);
    };
    schedule();
    const unsubscribes = [
      useCreditsStore.subscribe(schedule),
      useWarrantiesStore.subscribe(schedule),
      useSubscriptionsStore.subscribe(schedule),
      useOccasionsStore.subscribe(schedule),
      useDocumentsStore.subscribe(schedule),
      useOccasionListsStore.subscribe(schedule),
      useSettingsStore.subscribe(schedule),
      useSyncStore.subscribe(schedule),
    ];
    const appState = AppState.addEventListener('change', (s) => { if (s === 'active') schedule(); });
    return () => {
      clearTimeout(timer);
      unsubscribes.forEach((u) => u());
      appState.remove();
    };
  }, [authStatus]);
}
