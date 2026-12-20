import { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { pushNoteKey, usePushToggle } from '@/hooks/usePush';
import { textStart } from '@/lib/textStart';
import { showToast } from '@/stores/toastStore';
import { IconButton } from './IconButton';

const DISMISSED_KEY = '@redeemy/reminder-banner-dismissed';
const DISMISSED_MS = 14 * 24 * 60 * 60 * 1000;

/** Shown above a list while reminders do not reach this browser. */
export function ReminderBanner() {
  const colors = useAppTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const push = usePushToggle();
  // True until storage was read, so the banner never flashes
  const [dismissed, setDismissed] = useState(true);

  // On focus, because each list has its own banner
  useFocusEffect(useCallback(() => {
    let active = true;
    AsyncStorage.getItem(DISMISSED_KEY).then(
      (at) => { if (active) setDismissed(Date.now() - Number(at ?? 0) < DISMISSED_MS); },
      () => { if (active) setDismissed(false); },
    );
    return () => { active = false; };
  }, []));

  const needsInstall = push.state === 'needs-install';
  if (dismissed || (push.state !== 'off' && !needsInstall)) return null;

  async function handlePress() {
    if (needsInstall) {
      router.push('/notification-settings');
      return;
    }
    const result = await push.toggle(true);
    if (result === 'on') showToast(t('reminderBanner.turnedOn'));
    else if (result !== 'off') showToast(t(pushNoteKey(result)), 'info');
  }

  function dismiss() {
    setDismissed(true);
    AsyncStorage.setItem(DISMISSED_KEY, String(Date.now())).catch(() => {});
  }

  const action = t(needsInstall ? 'reminderBanner.howTo' : 'reminderBanner.turnOn');
  return (
    <View style={[styles.banner, { backgroundColor: colors.primarySurface }]}>
      <Ionicons name="notifications-off-outline" size={18} color={colors.primary} />
      <Text style={[styles.text, { color: colors.textPrimary }]}>{t('reminderBanner.text')}</Text>
      <TouchableOpacity
        style={styles.action}
        onPress={handlePress}
        disabled={push.busy}
        accessibilityRole="button"
        aria-busy={push.busy}
      >
        <Text style={[styles.actionText, { color: colors.primary }]}>{action}</Text>
      </TouchableOpacity>
      <IconButton icon="close" label={t('common.close')} size={18} color={colors.textSecondary} onPress={dismiss} style={styles.close} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingStart: 12,
    borderRadius: 12,
    gap: 8,
  },
  text: { flex: 1, fontSize: 14, ...textStart },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  actionText: { fontSize: 14, fontWeight: '700' },
  close: { margin: 0 },
});
