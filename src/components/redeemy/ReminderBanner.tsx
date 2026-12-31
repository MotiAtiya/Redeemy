import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useReminderPermission } from '@/hooks/useReminderPermission';
import { textStart } from '@/lib/textStart';
import { useSettingsStore } from '@/stores/settingsStore';
import { showToast } from '@/stores/toastStore';
import { IconButton } from './IconButton';

const DISMISSED_KEY = '@redeemy/reminder-banner-dismissed';
const DISMISSED_MS = 14 * 24 * 60 * 60 * 1000;

interface Props {
  /** Home suggests nothing else while this shows. */
  onVisible?: (visible: boolean) => void;
}

/** Shown above a list while reminders do not reach this device. Not to someone who turned them off in the settings. */
export function ReminderBanner({ onVisible }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const { permission, busy, turnOn } = useReminderPermission();
  const enabled = useSettingsStore((s) => s.notificationsEnabled);
  // True until storage was read, so the banner never flashes
  const [dismissed, setDismissed] = useState(true);
  // How to turn them on in an iPhone browser, under the banner's line
  const [explained, setExplained] = useState(false);

  // On focus, because each list has its own banner
  useFocusEffect(useCallback(() => {
    let active = true;
    AsyncStorage.getItem(DISMISSED_KEY).then(
      (at) => { if (active) setDismissed(Date.now() - Number(at ?? 0) < DISMISSED_MS); },
      () => { if (active) setDismissed(false); },
    );
    return () => { active = false; };
  }, []));

  const visible = !dismissed && enabled && (permission === 'ask' || permission === 'install');
  useEffect(() => {
    onVisible?.(visible);
    return () => onVisible?.(false);
  }, [visible, onVisible]);
  if (!visible) return null;

  async function handlePress() {
    if (permission === 'install') {
      setExplained((shown) => !shown);
      return;
    }
    const { on, noteKey } = await turnOn();
    if (on) showToast(t('reminderBanner.turnedOn'));
    else if (noteKey) showToast(t(noteKey), 'info');
  }

  function dismiss() {
    setDismissed(true);
    AsyncStorage.setItem(DISMISSED_KEY, String(Date.now())).catch(() => {});
  }

  return (
    <View style={[styles.banner, { backgroundColor: colors.urgencyAmberSurface }]}>
      <View style={styles.line}>
      <Ionicons name="notifications-off-outline" size={20} color={colors.urgencyAmber} />
      <Text style={[styles.text, { color: colors.textPrimary }]}>{t(permission === 'install' ? 'reminderBanner.notYet' : 'reminderBanner.text')}</Text>
      <TouchableOpacity
        style={styles.action}
        onPress={handlePress}
        disabled={busy}
        accessibilityRole="button"
        aria-busy={busy}
        aria-expanded={permission === 'install' ? explained : undefined}
      >
        <Text style={[styles.actionText, { color: colors.urgencyAmber }]}>
          {t(permission === 'install' ? 'reminderBanner.howTo' : 'reminderBanner.turnOn')}
        </Text>
      </TouchableOpacity>
      <IconButton icon="close" label={t('common.close')} size={18} color={colors.textSecondary} onPress={dismiss} style={styles.close} />
      </View>
      {explained && permission === 'install' && (
        <Text style={[styles.how, { color: colors.textPrimary }]}>{t('reminderBanner.install')}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { marginHorizontal: 16, marginBottom: 10, borderRadius: 14 },
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingStart: 14, gap: 8 },
  how: { fontSize: 14, lineHeight: 21, paddingHorizontal: 14, paddingBottom: 12, ...textStart },
  text: { flex: 1, fontSize: 14, lineHeight: 19, fontWeight: '600', paddingVertical: 6, ...textStart },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  actionText: { fontSize: 14, fontWeight: '700' },
  close: { margin: 0 },
});
