import { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  I18nManager,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { sendPasswordResetEmail, mapFirebaseAuthError } from '@/lib/auth';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { textStart } from '@/lib/textStart';
import { FormField } from '@/components/redeemy/FormField';
import { IconButton } from '@/components/redeemy/IconButton';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import type { AppColors } from '@/constants/colors';

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    backButton: { margin: 6, alignSelf: 'flex-start' },
    container: { flex: 1, justifyContent: 'flex-start', paddingHorizontal: 24, paddingTop: 32 },
    form: { width: '100%' },
    title: { fontSize: 24, fontWeight: '600', color: colors.textPrimary, marginBottom: 8, alignSelf: 'flex-start' },
    description: { fontSize: 14, color: colors.textSecondary, marginBottom: 24, alignSelf: 'flex-start', lineHeight: 20, ...textStart },
    button: { marginTop: 16 },
    successContainer: { alignItems: 'center', gap: 16, paddingHorizontal: 8 },
    successIcon: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: colors.primarySurface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    successTitle: { fontSize: 24, fontWeight: '700', color: colors.textPrimary, textAlign: 'center' },
    successDescription: { fontSize: 15, color: colors.textSecondary, textAlign: 'center', lineHeight: 22 },
    backLink: { width: '100%', marginTop: 8 },
  });
}

export default function ForgotPasswordScreen() {
  const colors = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t } = useTranslation();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  function validateEmail(value: string): string {
    if (!value.trim()) return t('auth.validation.emailRequired');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return t('auth.validation.emailInvalid');
    return '';
  }

  async function handleSubmit() {
    const err = validateEmail(email);
    setEmailError(err);
    if (err) return;

    setLoading(true);
    try {
      await sendPasswordResetEmail(email.trim());
    } catch (e: any) {
      // auth/user-not-found: show success anyway for security
      const code = e?.code ?? '';
      if (code !== 'auth/user-not-found') {
        setEmailError(mapFirebaseAuthError(code));
        setLoading(false);
        return;
      }
    }
    setLoading(false);
    setSent(true);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <IconButton
        icon={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
        label={t('common.back')}
        onPress={() => exitScreen('/auth/sign-in')}
        style={styles.backButton}
      />

      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {sent ? (
          <View style={styles.successContainer}>
            <View style={styles.successIcon}>
              <Ionicons name="mail-outline" size={36} color={colors.primary} />
            </View>
            <Text style={styles.successTitle} accessibilityRole="header">{t('auth.forgotPassword.successTitle')}</Text>
            <Text style={styles.successDescription}>{t('auth.forgotPassword.successDescription')}</Text>
            <PrimaryButton
              style={styles.backLink}
              label={t('auth.forgotPassword.backToSignIn')}
              onPress={() => exitScreen('/auth/sign-in')}
            />
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.title} accessibilityRole="header">{t('auth.forgotPassword.title')}</Text>
            <Text style={styles.description}>{t('auth.forgotPassword.description')}</Text>

            <FormField
              placeholder={t('auth.email')}
              error={emailError}
              autoCapitalize="none"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="done"
              onSubmitEditing={handleSubmit}
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                setEmailError('');
              }}
            />

            <PrimaryButton
              style={styles.button}
              label={t('auth.forgotPassword.button')}
              onPress={handleSubmit}
              loading={loading}
            />
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
