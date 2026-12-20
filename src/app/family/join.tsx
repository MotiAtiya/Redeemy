import { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { joinFamily, type JoinFamilyError } from '@/lib/firestoreFamilies';
import { INVITE_CODE_LENGTH, formatInviteCode, normalizeInviteCode } from '@/lib/inviteCode';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { textStart } from '@/lib/textStart';
import { FormField } from '@/components/redeemy/FormField';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import type { AppColors } from '@/constants/colors';

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    keyboardAvoid: { flex: 1 },
    content: {
      flex: 1,
      paddingHorizontal: 16,
      paddingTop: 24,
    },
    subtitle: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: 24,
      ...textStart,
    },
    label: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 8,
      marginStart: 4,
      alignSelf: 'flex-start',
    },
    codeInput: {
      fontSize: 22,
      fontWeight: '700',
      letterSpacing: 4,
      writingDirection: 'ltr',
      textAlign: 'center',
    },
    note: { fontSize: 14, lineHeight: 20, color: colors.textSecondary, marginTop: 16, ...textStart },
    button: { marginTop: 24 },
  });
}

const JOIN_ERRORS: Record<JoinFamilyError, string> = {
  'invalid-code': 'family.join.errors.invalidCode',
  'expired-code': 'family.join.errors.expiredCode',
  'family-full': 'family.join.errors.familyFull',
  'network-error': 'family.join.errors.networkError',
};

export default function JoinFamilyScreen() {
  const router = useRouter();
  const colors = useAppTheme();
  const { t } = useTranslation();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const currentUser = useAuthStore((s) => s.currentUser);
  const setFamilyId = useSettingsStore((s) => s.setFamilyId);

  const [code, setCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleChangeCode(text: string) {
    setCode(normalizeInviteCode(text));
    if (error) setError(null);
  }

  async function handleJoin() {
    if (code.length !== INVITE_CODE_LENGTH || !currentUser || isLoading) return;

    setIsLoading(true);
    setError(null);

    try {
      const familyId = await joinFamily(code, currentUser);
      // Persist familyId immediately — this triggers useFamilyListener and
      // re-subscription of all listeners. The idempotent useFamilyMigration
      // then assigns familyId/createdBy to all of this user's items.
      setFamilyId(familyId);
      router.replace('/(tabs)');
    } catch (err) {
      const errorKey = JOIN_ERRORS[err as JoinFamilyError] ?? 'family.join.errors.networkError';
      setError(t(errorKey));
      setIsLoading(false);
    }
  }

  const canJoin = code.length === INVITE_CODE_LENGTH;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScreenHeader title={t('family.join.title')} onBack={() => exitScreen('/(tabs)/more')} />

        <View style={styles.content}>
          <Text style={styles.subtitle}>{t('family.join.subtitle')}</Text>

          <Text style={styles.label}>{t('family.join.codeLabel')}</Text>
          <FormField
            label={t('family.join.codeLabel')}
            error={error}
            inputStyle={styles.codeInput}
            value={formatInviteCode(code)}
            onChangeText={handleChangeCode}
            placeholder="ABCDE-FGH23"
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={canJoin ? handleJoin : undefined}
            editable={!isLoading}
            autoFocus
          />
          <Text style={styles.note}>{t('family.visibilityNote')}</Text>

          <PrimaryButton
            style={styles.button}
            label={t('family.join.button')}
            onPress={handleJoin}
            disabled={!canJoin}
            loading={isLoading}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
