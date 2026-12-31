import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/redeemy/FormField';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { StepLayout } from '@/components/redeemy/quickAdd/StepLayout';
import { TextButton } from '@/components/redeemy/quickAdd/TextButton';
import { useAppTheme } from '@/hooks/useAppTheme';
import { joinFamily, type JoinFamilyError } from '@/lib/firestoreFamilies';
import { INVITE_CODE_LENGTH, formatInviteCode, readInviteCode } from '@/lib/inviteCode';
import { leavePermissionToScreen } from '@/lib/reminders/deliverReminders';
import { pasteText } from '@/lib/shareText';
import { textStart } from '@/lib/textStart';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { JoinedFamily } from './JoinedFamily';

const JOIN_ERRORS: Record<JoinFamilyError, string> = {
  'invalid-code': 'family.join.errors.invalidCode',
  'expired-code': 'family.join.errors.expiredCode',
  'family-full': 'family.join.errors.familyFull',
  'network-error': 'family.join.errors.networkError',
};

interface Props {
  onBack: () => void;
  /** Someone new who has no code after all. */
  onNoCode?: () => void;
  /** As soon as they are in, before the welcome. */
  onJoined?: () => void;
  onFinish: () => void;
}

/** Joining a family with an invite code: the code (or the whole message it came in), then who is there. */
export function JoinFamily({ onBack, onNoCode, onJoined, onFinish }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const currentUser = useAuthStore((s) => s.currentUser);
  const setFamilyId = useSettingsStore((s) => s.setFamilyId);

  const [code, setCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);

  function changeCode(text: string) {
    const next = readInviteCode(text);
    setCode(next);
    // A long text was pasted and there is no code in it
    setError(!next && text.trim() ? t('family.join.errors.noCodeInText') : null);
  }

  async function paste() {
    const text = await pasteText();
    if (text) changeCode(text);
    else setError(t('family.join.errors.pasteFailed'));
  }

  const canJoin = code.length === INVITE_CODE_LENGTH;

  async function join() {
    if (!canJoin || !currentUser || isLoading) return;
    // The family's items bring reminders at once; the next screen is the one to ask for permission
    leavePermissionToScreen(true);
    setIsLoading(true);
    setError(null);
    try {
      const familyId = await joinFamily(code, currentUser);
      // Persist familyId immediately — this triggers useFamilyListener and
      // re-subscription of all listeners. The idempotent useFamilyMigration
      // then assigns familyId/createdBy to all of this user's items.
      setFamilyId(familyId);
      setJoined(true);
      onJoined?.();
    } catch (err) {
      setError(t(JOIN_ERRORS[err as JoinFamilyError] ?? 'family.join.errors.networkError'));
    } finally {
      setIsLoading(false);
    }
  }

  if (joined) return <JoinedFamily onFinish={onFinish} />;

  return (
    <StepLayout
      onBack={onBack}
      title={t('family.join.title')}
      subtitle={t('family.join.subtitle')}
      footer={
        <>
          <PrimaryButton label={t('family.join.button')} onPress={join} disabled={!canJoin} loading={isLoading} />
          {onNoCode && <TextButton label={t('family.join.noCode')} onPress={onNoCode} disabled={isLoading} />}
        </>
      }
    >
      <Text style={[styles.label, { color: colors.textSecondary }]}>{t('family.join.codeLabel')}</Text>
      <View style={styles.codeRow}>
        <FormField
          style={styles.fill}
          label={t('family.join.codeLabel')}
          inputStyle={styles.codeInput}
          value={formatInviteCode(code)}
          onChangeText={changeCode}
          placeholder="ABCDE-FGH23"
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={canJoin ? join : undefined}
          editable={!isLoading}
        />
        <PrimaryButton label={t('family.join.paste')} onPress={paste} variant="outline" disabled={isLoading} />
      </View>
      {!!error && <Text style={[styles.error, { color: colors.danger }]} accessibilityRole="alert">{error}</Text>}
      <View style={[styles.note, { backgroundColor: colors.primarySurface }]}>
        <Ionicons name="people-outline" size={24} color={colors.primary} />
        <Text style={[styles.noteText, { color: colors.textPrimary }]}>{t('family.visibilityNote')}</Text>
      </View>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  label: { fontSize: 14, marginTop: 20, marginBottom: 6, alignSelf: 'flex-start' },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  codeInput: { fontSize: 20, fontWeight: '700', letterSpacing: 2, writingDirection: 'ltr', textAlign: 'center', paddingHorizontal: 8 },
  error: { fontSize: 13, lineHeight: 18, marginTop: 6, ...textStart },
  note: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, marginTop: 20 },
  noteText: { flex: 1, fontSize: 14, lineHeight: 21, ...textStart },
});
