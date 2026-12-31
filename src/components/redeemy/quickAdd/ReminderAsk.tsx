import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { useReminderPermission } from '@/hooks/useReminderPermission';
import { leavePermissionToScreen } from '@/lib/reminders/deliverReminders';
import { textStart } from '@/lib/textStart';
import { PrimaryButton } from '../PrimaryButton';
import { TextButton } from './TextButton';

interface Props {
  reminders: ReturnType<typeof useReminderPermission>;
  onDone: () => void;
  /** The button when there is nothing left to ask. */
  doneLabel: string;
}

/** The end of a screen that has just shown what reminders will come: turns them on, or says how. */
export function ReminderAsk({ reminders, onDone, doneLabel }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const { permission, noteKey, busy, turnOn } = reminders;

  // On a phone the system's own question would otherwise come up over this one
  useEffect(() => leavePermissionToScreen(true), []);

  async function allow() {
    if ((await turnOn()).on) {
      leavePermissionToScreen(false);
      onDone();
    }
  }

  const note = noteKey && (
    <View style={[styles.note, { backgroundColor: colors.primarySurface }]}>
      <Ionicons name={permission === 'install' ? 'share-outline' : 'notifications-off-outline'} size={22} color={colors.primary} />
      <Text style={[styles.noteText, { color: colors.textPrimary }]} accessibilityRole="alert">{t(permission === 'install' ? 'reminderBanner.install' : noteKey)}</Text>
    </View>
  );

  if (permission === 'ask') {
    return (
      <>
        {note}
        <PrimaryButton label={t('quickAdd.ask.turnOn')} onPress={allow} loading={busy} />
        <TextButton label={t('quickAdd.ask.later')} onPress={onDone} />
      </>
    );
  }
  return (
    <>
      {note}
      <PrimaryButton
        label={permission === 'install' || permission === 'blocked' ? t('quickAdd.ask.continue') : doneLabel}
        onPress={onDone}
        disabled={permission === 'loading'}
      />
    </>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, marginBottom: 8 },
  noteText: { flex: 1, fontSize: 14, lineHeight: 21, ...textStart },
});
