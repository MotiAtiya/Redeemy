import { useSettingsStore } from '@/stores/settingsStore';
import type { ReminderSettings } from './computeReminders';

/** Only the reminder choices, without the store's actions, so they can be saved. */
export function getReminderSettings(): ReminderSettings {
  const s = useSettingsStore.getState();
  return {
    notificationsEnabled: s.notificationsEnabled,
    notificationHour: s.notificationHour,
    notificationMinute: s.notificationMinute,
    creditReminderDays: s.creditReminderDays,
    creditLastDayAlert: s.creditLastDayAlert,
    warrantyReminderDays: s.warrantyReminderDays,
    warrantyLastDayAlert: s.warrantyLastDayAlert,
    subscriptionReminderDays: s.subscriptionReminderDays,
    subscriptionLastDayAlert: s.subscriptionLastDayAlert,
    occasionEarlyReminderDays: s.occasionEarlyReminderDays,
    occasionOnDayAlert: s.occasionOnDayAlert,
    documentReminderDays: s.documentReminderDays,
    documentExpiryAlert: s.documentExpiryAlert,
    shabbatMode: s.shabbatMode,
  };
}
