import { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import DateTimePicker, { type DateTimePickerEvent } from '@/components/redeemy/DateTimePicker';
import { requestNotificationPermission } from '@/lib/notifications';
import { ReminderSection } from '@/components/redeemy/ReminderSection';
import { type DaysOption } from '@/components/redeemy/DaysPickerSheet';
import { useSettingsStore } from '@/stores/settingsStore';
import { REMINDER_PRESETS } from '@/constants/reminders';
import { SUBSCRIPTION_REMINDER_PRESETS } from '@/constants/subscriptionReminders';
import { OCCASION_REMINDER_PRESETS } from '@/constants/occasionReminders';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { textStart } from '@/lib/textStart';
import { pushNoteKey, usePushToggle } from '@/hooks/usePush';
import { BottomSheet } from '@/components/redeemy/BottomSheet';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { RowSeparator, SectionTitle, SettingsCard, SettingsRow, SwitchRow } from '@/components/redeemy/SettingsList';
import i18n from '@/lib/i18n';
import type { AppColors } from '@/constants/colors';

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    container: { paddingHorizontal: 16, paddingBottom: 32 },
    sectionSeparator: { height: 1, backgroundColor: colors.separator },
    note: { fontSize: 13, color: colors.textTertiary, ...textStart },
    pushNote: { paddingHorizontal: 16, paddingBottom: 16 },
    offNote: { marginHorizontal: 4, marginBottom: 8 },
    badgeDot: {
      position: 'absolute',
      top: -2,
      end: -2,
      width: 10,
      height: 10,
      borderRadius: 5,
      borderWidth: 1.5,
      borderColor: colors.surface,
      backgroundColor: colors.danger,
    },
  });
}

export default function NotificationSettingsScreen() {
  const colors = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t } = useTranslation();
  // In a browser reminders come from the server, which sends them to each browser
  const isWeb = Platform.OS === 'web';
  const push = usePushToggle();

  const enabledInSettings = useSettingsStore((s) => s.notificationsEnabled);
  const notificationsEnabled = enabledInSettings && (!isWeb || push.state === 'on');
  const setNotificationsEnabled = useSettingsStore((s) => s.setNotificationsEnabled);
  const notificationHour = useSettingsStore((s) => s.notificationHour);
  const notificationMinute = useSettingsStore((s) => s.notificationMinute);
  const setNotificationTime = useSettingsStore((s) => s.setNotificationTime);
  const shabbatMode = useSettingsStore((s) => s.shabbatMode);
  const setShabbatMode = useSettingsStore((s) => s.setShabbatMode);

  const creditReminderDays = useSettingsStore((s) => s.creditReminderDays);
  const setCreditReminderDays = useSettingsStore((s) => s.setCreditReminderDays);
  const creditLastDayAlert = useSettingsStore((s) => s.creditLastDayAlert);
  const setCreditLastDayAlert = useSettingsStore((s) => s.setCreditLastDayAlert);

  const warrantyReminderDays = useSettingsStore((s) => s.warrantyReminderDays);
  const setWarrantyReminderDays = useSettingsStore((s) => s.setWarrantyReminderDays);
  const warrantyLastDayAlert = useSettingsStore((s) => s.warrantyLastDayAlert);
  const setWarrantyLastDayAlert = useSettingsStore((s) => s.setWarrantyLastDayAlert);

  const subscriptionReminderDays = useSettingsStore((s) => s.subscriptionReminderDays);
  const setSubscriptionReminderDays = useSettingsStore((s) => s.setSubscriptionReminderDays);
  const subscriptionLastDayAlert = useSettingsStore((s) => s.subscriptionLastDayAlert);
  const setSubscriptionLastDayAlert = useSettingsStore((s) => s.setSubscriptionLastDayAlert);

  const occasionEarlyReminderDays = useSettingsStore((s) => s.occasionEarlyReminderDays);
  const setOccasionEarlyReminderDays = useSettingsStore((s) => s.setOccasionEarlyReminderDays);
  const occasionOnDayAlert = useSettingsStore((s) => s.occasionOnDayAlert);
  const setOccasionOnDayAlert = useSettingsStore((s) => s.setOccasionOnDayAlert);

  const documentReminderDays = useSettingsStore((s) => s.documentReminderDays);
  const setDocumentReminderDays = useSettingsStore((s) => s.setDocumentReminderDays);
  const documentExpiryAlert = useSettingsStore((s) => s.documentExpiryAlert);
  const setDocumentExpiryAlert = useSettingsStore((s) => s.setDocumentExpiryAlert);

  const appIconBadge = useSettingsStore((s) => s.appIconBadge);
  const setAppIconBadge = useSettingsStore((s) => s.setAppIconBadge);

  const [showNotifTimeSheet, setShowNotifTimeSheet] = useState(false);

  const notifTimeDate = new Date();
  notifTimeDate.setHours(notificationHour, notificationMinute, 0, 0);

  function formatNotifTime(hour: number, minute: number): string {
    const mm = String(minute).padStart(2, '0');
    if (i18n.language === 'he') return `${String(hour).padStart(2, '0')}:${mm}`;
    const suffix = hour < 12 ? 'AM' : 'PM';
    const h = hour % 12 === 0 ? 12 : hour % 12;
    return `${h}:${mm} ${suffix}`;
  }

  function reminderLabel(days: number): string {
    if (days === 0) return t('notificationSettings.none');
    if (days === 1) return t('reminder.1day');
    if (days === 7) return t('reminder.1week');
    if (days === 30) return t('reminder.1month');
    return t('reminder.3months');
  }

  function subscriptionReminderLabel(days: number): string {
    if (days === 0) return t('notificationSettings.none');
    if (days === 3) return t('addSubscription.reminder.3days');
    if (days === 7) return t('addSubscription.reminder.1week');
    if (days === 14) return t('addSubscription.reminder.2weeks');
    return t('addSubscription.reminder.1month');
  }

  function documentReminderLabel(days: number): string {
    if (days === 0) return t('notificationSettings.none');
    if (days === 7) return t('reminder.1week');
    if (days === 14) return t('reminder.2weeks');
    if (days === 30) return t('reminder.1month');
    return t('reminder.3months');
  }

  function occasionReminderLabel(days: number): string {
    if (days === 0) return t('notificationSettings.none');
    if (days === 1) return t('reminder.1day');
    if (days === 3) return t('reminder.3days');
    if (days === 7) return t('reminder.1week');
    return t('reminder.1month');
  }

  // Build the picker option arrays once per render.
  const creditOptions: DaysOption[] = REMINDER_PRESETS.map((p) => ({
    days: p.days,
    label: reminderLabel(p.days),
  }));
  const warrantyOptions = creditOptions; // identical preset list + label fn
  const subscriptionOptions: DaysOption[] = SUBSCRIPTION_REMINDER_PRESETS.map((p) => ({
    days: p.days,
    label: subscriptionReminderLabel(p.days),
  }));
  const occasionOptions: DaysOption[] = OCCASION_REMINDER_PRESETS.map((p) => ({
    days: p.days,
    label: occasionReminderLabel(p.days),
  }));
  const documentOptions: DaysOption[] = [0, 7, 14, 30, 90].map((days) => ({
    days,
    label: documentReminderLabel(days),
  }));

  // Changing a setting is enough: useReminderSync updates this device's reminders.
  function handleMasterToggle(enabled: boolean) {
    if (isWeb) {
      void push.toggle(enabled);
      return;
    }
    setNotificationsEnabled(enabled);
    if (enabled) void requestNotificationPermission();
  }

  function handleNotifTimeChange(event: DateTimePickerEvent, date?: Date) {
    // Android shows its own dialog: close first, or re-rendering opens it again
    if (Platform.OS === 'android') setShowNotifTimeSheet(false);
    if (event.type === 'dismissed' || !date) return;
    setNotificationTime(date.getHours(), date.getMinutes());
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title={t('notificationSettings.title')} onBack={() => exitScreen('/settings')} />
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <SettingsCard>
          <SwitchRow
            icon="notifications-outline"
            label={t('notificationSettings.enable')}
            value={notificationsEnabled}
            onValueChange={handleMasterToggle}
            disabled={isWeb && (push.busy || (push.state !== 'on' && push.state !== 'off'))}
          />
          {isWeb && (
            // Empty until the browser was checked, so no wrong text flashes
            <Text style={[styles.note, styles.pushNote]} aria-live="polite">
              {push.state === null ? ' ' : t(pushNoteKey(push.failed ? 'failed' : push.state))}
            </Text>
          )}
          <RowSeparator />
          <SettingsRow
            icon="time-outline"
            label={t('notificationSettings.notifTime')}
            value={formatNotifTime(notificationHour, notificationMinute)}
            onPress={() => setShowNotifTimeSheet(true)}
            disabled={!notificationsEnabled}
          />
          <RowSeparator />
          <SwitchRow
            icon="flame-outline"
            label={t('notificationSettings.shabbat.label')}
            subtitle={t('notificationSettings.shabbat.note')}
            value={shabbatMode}
            onValueChange={setShabbatMode}
            disabled={!notificationsEnabled}
          />
        </SettingsCard>

        <SectionTitle>{t('notificationSettings.autoReminders')}</SectionTitle>
        {!notificationsEnabled && !(isWeb && push.state === null) && (
          <Text style={[styles.note, styles.offNote]}>{t('notificationSettings.turnOnToChange')}</Text>
        )}
        <SettingsCard>
          <ReminderSection
            enabled={notificationsEnabled}
            typeLabel={t('notificationSettings.credits')}
            reminderIcon="card-outline"
            reminderLabel={t('notificationSettings.reminderBefore')}
            reminderSheetTitle={t('notificationSettings.sheetTitleCredit')}
            reminderOptions={creditOptions}
            reminderValue={creditReminderDays}
            onReminderChange={setCreditReminderDays}
            switchIcon="calendar-clear-outline"
            switchLabel={t('notificationSettings.lastDayAlert')}
            switchValue={creditLastDayAlert}
            onSwitchChange={setCreditLastDayAlert}
          />

          <View style={styles.sectionSeparator} />

          <ReminderSection
            enabled={notificationsEnabled}
            typeLabel={t('notificationSettings.warranties')}
            reminderIcon="shield-checkmark-outline"
            reminderLabel={t('notificationSettings.reminderBefore')}
            reminderSheetTitle={t('notificationSettings.sheetTitleWarranty')}
            reminderOptions={warrantyOptions}
            reminderValue={warrantyReminderDays}
            onReminderChange={setWarrantyReminderDays}
            switchIcon="calendar-clear-outline"
            switchLabel={t('notificationSettings.lastDayAlert')}
            switchValue={warrantyLastDayAlert}
            onSwitchChange={setWarrantyLastDayAlert}
          />

          <View style={styles.sectionSeparator} />

          <ReminderSection
            enabled={notificationsEnabled}
            typeLabel={t('notificationSettings.subscriptions')}
            reminderIcon="repeat-outline"
            reminderLabel={t('notificationSettings.reminderBeforeBilling')}
            reminderSheetTitle={t('notificationSettings.sheetTitleSubscription')}
            reminderOptions={subscriptionOptions}
            reminderValue={subscriptionReminderDays}
            onReminderChange={setSubscriptionReminderDays}
            switchIcon="calendar-clear-outline"
            switchLabel={t('notificationSettings.lastDayBeforeBilling')}
            switchValue={subscriptionLastDayAlert}
            onSwitchChange={setSubscriptionLastDayAlert}
          />

          <View style={styles.sectionSeparator} />

          <ReminderSection
            enabled={notificationsEnabled}
            typeLabel={t('notificationSettings.occasions')}
            reminderIcon="heart-outline"
            reminderLabel={t('notificationSettings.reminderBeforeOccasion')}
            reminderSheetTitle={t('notificationSettings.sheetTitleOccasion')}
            reminderOptions={occasionOptions}
            reminderValue={occasionEarlyReminderDays}
            onReminderChange={setOccasionEarlyReminderDays}
            switchIcon="calendar-outline"
            switchLabel={t('notificationSettings.onDayAlert')}
            switchValue={occasionOnDayAlert}
            onSwitchChange={setOccasionOnDayAlert}
          />

          <View style={styles.sectionSeparator} />

          <ReminderSection
            enabled={notificationsEnabled}
            typeLabel={t('notificationSettings.documents')}
            reminderIcon="documents-outline"
            reminderLabel={t('notificationSettings.reminderBeforeExpiry')}
            reminderSheetTitle={t('notificationSettings.sheetTitleDocument')}
            reminderOptions={documentOptions}
            reminderValue={documentReminderDays}
            onReminderChange={setDocumentReminderDays}
            switchIcon="calendar-clear-outline"
            switchLabel={t('notificationSettings.expiryDayAlert')}
            switchValue={documentExpiryAlert}
            onSwitchChange={setDocumentExpiryAlert}
          />
        </SettingsCard>

        {!isWeb && (
          <>
            <SectionTitle>{t('notificationSettings.appIconBadge.section')}</SectionTitle>
            <SettingsCard>
              <SwitchRow
                icon={
                  <View>
                    <Ionicons name="notifications-outline" size={20} color={colors.textSecondary} />
                    <View style={styles.badgeDot} />
                  </View>
                }
                label={t('notificationSettings.appIconBadge.label')}
                subtitle={t('notificationSettings.appIconBadge.subtitle')}
                value={appIconBadge}
                onValueChange={setAppIconBadge}
              />
            </SettingsCard>
          </>
        )}
      </ScrollView>

      {Platform.OS === 'android' && showNotifTimeSheet && (
        <DateTimePicker value={notifTimeDate} mode="time" display="default" onChange={handleNotifTimeChange} />
      )}
      <BottomSheet
        visible={showNotifTimeSheet && Platform.OS !== 'android'}
        title={t('more.notifTime.title')}
        onClose={() => setShowNotifTimeSheet(false)}
      >
        <DateTimePicker
          value={notifTimeDate}
          mode="time"
          display="spinner"
          onChange={handleNotifTimeChange}
          style={{ width: '100%' }}
          textColor={colors.textPrimary}
          accessibilityLabel={t('more.notifTime.title')}
        />
      </BottomSheet>
    </SafeAreaView>
  );
}
