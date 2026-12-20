import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { CreditStatus, type Credit } from '@/types/creditTypes';
import { useSettingsStore } from '@/stores/settingsStore';

// ---------------------------------------------------------------------------
// Handler — show notification when app is in foreground
// ---------------------------------------------------------------------------

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------

/**
 * Requests notification permission. Returns true if granted.
 * Call before scheduling the first notification.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  // expo-modules-core PermissionResponse type not resolving transitively;
  // cast to access the well-documented .granted field at runtime.
  const existing = (await Notifications.getPermissionsAsync()) as unknown as { granted: boolean };
  if (existing.granted) return true;

  const result = (await Notifications.requestPermissionsAsync()) as unknown as { granted: boolean };
  return result.granted;
}

// ---------------------------------------------------------------------------
// Cancel
// ---------------------------------------------------------------------------

/** Cancels every pending reminder on this device (sign-out, notifications off). */
export async function cancelAllNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

// ---------------------------------------------------------------------------
// Badge count
// ---------------------------------------------------------------------------

/**
 * Updates the app icon badge to show the number of credits expiring within
 * the user's configured reminder window. Clears when the app is foregrounded.
 */
export async function updateBadgeCount(credits: Credit[]): Promise<void> {
  const { creditReminderDays, appIconBadge } = useSettingsStore.getState();
  if (!appIconBadge) {
    await Notifications.setBadgeCountAsync(0);
    return;
  }

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + creditReminderDays);

  const count = credits.filter(
    (c) =>
      c.status === CreditStatus.ACTIVE &&
      c.expirationDate != null &&
      new Date(c.expirationDate) <= cutoff,
  ).length;

  await Notifications.setBadgeCountAsync(count);
}

/** Clears the app icon badge. */
export async function clearBadge(): Promise<void> {
  await Notifications.setBadgeCountAsync(0);
}

// ---------------------------------------------------------------------------
// iOS notification actions (snooze)
// ---------------------------------------------------------------------------

const SNOOZE_CATEGORY_ID = 'CREDIT_EXPIRY';

export async function registerNotificationCategories(): Promise<void> {
  if (Platform.OS !== 'ios') return;

  await Notifications.setNotificationCategoryAsync(SNOOZE_CATEGORY_ID, [
    { identifier: 'SNOOZE_1D', buttonTitle: 'Remind in 1 Day', options: {} },
    { identifier: 'SNOOZE_3D', buttonTitle: 'Remind in 3 Days', options: {} },
    { identifier: 'SNOOZE_1W', buttonTitle: 'Remind in 1 Week', options: {} },
  ]);
}

// ---------------------------------------------------------------------------
// Tap target
// ---------------------------------------------------------------------------

/** The in-app route a tapped notification should open, or null. */
export function getUrlFromNotification(
  response: Notifications.NotificationResponse
): string | null {
  const data = response.notification.request.content.data as
    | { url?: string; subscriptionId?: string; creditId?: string }
    | undefined;
  if (data?.url) return data.url;
  // Reminders scheduled by older app versions
  if (data?.subscriptionId) return `/subscription/${data.subscriptionId}`;
  if (data?.creditId) return `/credit/${data.creditId}`;
  return null;
}
