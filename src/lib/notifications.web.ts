import type { Credit } from '@/types/creditTypes';

/** Browser counterpart of notifications.ts: no local schedule and no icon badge. */
export async function requestNotificationPermission(): Promise<boolean> {
  return false;
}
export async function cancelAllNotifications(): Promise<void> {}
export async function updateBadgeCount(_credits: Credit[]): Promise<void> {}
export async function clearBadge(): Promise<void> {}
export async function registerNotificationCategories(): Promise<void> {}
