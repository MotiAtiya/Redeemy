import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppLanguage } from '@/lib/i18n';
import type { CurrencyCode } from '@/constants/currencySymbols';

export { CURRENCY_SYMBOLS, type CurrencyCode } from '@/constants/currencySymbols';

export type ThemeMode = 'light' | 'dark' | 'system';
export type DateFormat = 'DD/MM/YYYY' | 'MM/DD/YYYY';

interface SettingsStore {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  notificationsEnabled: boolean;
  setNotificationsEnabled: (enabled: boolean) => void;
  appIconBadge: boolean;
  setAppIconBadge: (enabled: boolean) => void;
  creditReminderDays: number;
  setCreditReminderDays: (days: number) => void;
  warrantyReminderDays: number;
  setWarrantyReminderDays: (days: number) => void;
  subscriptionReminderDays: number;
  setSubscriptionReminderDays: (days: number) => void;
  creditLastDayAlert: boolean;
  setCreditLastDayAlert: (enabled: boolean) => void;
  warrantyLastDayAlert: boolean;
  setWarrantyLastDayAlert: (enabled: boolean) => void;
  subscriptionLastDayAlert: boolean;
  setSubscriptionLastDayAlert: (enabled: boolean) => void;
  occasionEarlyReminderDays: number;
  setOccasionEarlyReminderDays: (days: number) => void;
  occasionOnDayAlert: boolean;
  setOccasionOnDayAlert: (enabled: boolean) => void;
  documentReminderDays: number;
  setDocumentReminderDays: (days: number) => void;
  documentExpiryAlert: boolean;
  setDocumentExpiryAlert: (enabled: boolean) => void;
  currency: CurrencyCode;
  setCurrency: (code: CurrencyCode) => void;
  dateFormat: DateFormat;
  setDateFormat: (format: DateFormat) => void;
  notificationHour: number;
  notificationMinute: number;
  setNotificationTime: (hour: number, minute: number) => void;
  /** No reminders on Shabbat and festivals: they come before or after (see computeReminders). */
  shabbatMode: boolean;
  setShabbatMode: (on: boolean) => void;
  familyId: string | null;
  setFamilyId: (id: string | null) => void;
  hasOnboarded: boolean;
  setHasOnboarded: (done: boolean) => void;
  /** "Not now" on the suggestion to share occasions in a list. */
  listNudgeDismissed: boolean;
  setListNudgeDismissed: (dismissed: boolean) => void;
  /** Suggestions the user said no to on this device, as "photo:{id}", "date:{id}", "billing-day:{id}". */
  dismissedSuggestions: string[];
  dismissSuggestion: (key: string) => void;
  /** Opening the vault on this device asks for Face ID / a fingerprint. Per device: the key lives here. */
  vaultLock: boolean;
  setVaultLock: (on: boolean) => void;
}

/** Enough for years of use; the oldest are for items long gone. */
const MAX_DISMISSED = 300;

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      themeMode: 'system',
      setThemeMode: (themeMode) => set({ themeMode }),
      language: 'system',
      setLanguage: (language) => set({ language }),
      notificationsEnabled: true,
      setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
      appIconBadge: true,
      setAppIconBadge: (appIconBadge) => set({ appIconBadge }),
      creditReminderDays: 7,
      setCreditReminderDays: (creditReminderDays) => set({ creditReminderDays }),
      warrantyReminderDays: 7,
      setWarrantyReminderDays: (warrantyReminderDays) => set({ warrantyReminderDays }),
      subscriptionReminderDays: 3,
      setSubscriptionReminderDays: (subscriptionReminderDays) => set({ subscriptionReminderDays }),
      creditLastDayAlert: true,
      setCreditLastDayAlert: (creditLastDayAlert) => set({ creditLastDayAlert }),
      warrantyLastDayAlert: true,
      setWarrantyLastDayAlert: (warrantyLastDayAlert) => set({ warrantyLastDayAlert }),
      subscriptionLastDayAlert: true,
      setSubscriptionLastDayAlert: (subscriptionLastDayAlert) => set({ subscriptionLastDayAlert }),
      occasionEarlyReminderDays: 0,
      setOccasionEarlyReminderDays: (occasionEarlyReminderDays) => set({ occasionEarlyReminderDays }),
      occasionOnDayAlert: true,
      setOccasionOnDayAlert: (occasionOnDayAlert) => set({ occasionOnDayAlert }),
      documentReminderDays: 30,
      setDocumentReminderDays: (documentReminderDays) => set({ documentReminderDays }),
      documentExpiryAlert: true,
      setDocumentExpiryAlert: (documentExpiryAlert) => set({ documentExpiryAlert }),
      currency: 'ILS',
      setCurrency: (currency) => set({ currency }),
      dateFormat: 'DD/MM/YYYY',
      setDateFormat: (dateFormat) => set({ dateFormat }),
      notificationHour: 9,
      notificationMinute: 0,
      setNotificationTime: (notificationHour, notificationMinute) => set({ notificationHour, notificationMinute }),
      shabbatMode: false,
      setShabbatMode: (shabbatMode) => set({ shabbatMode }),
      familyId: null,
      setFamilyId: (familyId) => set({ familyId }),
      hasOnboarded: false,
      setHasOnboarded: (hasOnboarded) => set({ hasOnboarded }),
      vaultLock: false,
      setVaultLock: (vaultLock) => set({ vaultLock }),
      dismissedSuggestions: [],
      dismissSuggestion: (key) => set((s) => ({
        dismissedSuggestions: [...s.dismissedSuggestions.filter((k) => k !== key), key].slice(-MAX_DISMISSED),
      })),
      listNudgeDismissed: false,
      setListNudgeDismissed: (listNudgeDismissed) => set({ listNudgeDismissed }),
    }),
    {
      name: 'redeemy-settings',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
