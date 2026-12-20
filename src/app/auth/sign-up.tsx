import { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  I18nManager,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { registerWithEmail, mapFirebaseAuthError } from '@/lib/auth';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { textStart } from '@/lib/textStart';
import { FormField } from '@/components/redeemy/FormField';
import { IconButton } from '@/components/redeemy/IconButton';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import type { AppColors } from '@/constants/colors';

// ---------------------------------------------------------------------------
// Password strength
// ---------------------------------------------------------------------------

type StrengthLevel = 'weak' | 'medium' | 'strong';

function getPasswordStrength(password: string): StrengthLevel {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1) return 'weak';
  if (score <= 3) return 'medium';
  return 'strong';
}

const STRENGTH_COLOR: Record<StrengthLevel, 'urgencyRed' | 'urgencyAmber' | 'urgencyGreen'> = {
  weak: 'urgencyRed',
  medium: 'urgencyAmber',
  strong: 'urgencyGreen',
};

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    flex: { flex: 1 },
    container: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 16, paddingBottom: 40 },
    back: { marginBottom: 14, alignSelf: 'flex-start' },
    title: { fontSize: 28, fontWeight: '700', color: colors.textPrimary, marginBottom: 8, alignSelf: 'flex-start' },
    subtitle: { fontSize: 14, color: colors.textSecondary, marginBottom: 32, ...textStart },
    fieldContainer: { marginBottom: 16 },
    strengthContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 8 },
    strengthBars: { flex: 1, flexDirection: 'row', gap: 4 },
    strengthBar: { flex: 1, height: 4, borderRadius: 2 },
    strengthLabel: { fontSize: 12, fontWeight: '600', minWidth: 46 },
    errorText: { fontSize: 13, color: colors.danger, marginBottom: 8, textAlign: 'center' },
    button: { marginTop: 8 },
    footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 12, gap: 4 },
    footerLink: { minHeight: 44, justifyContent: 'center' },
    footerText: { color: colors.textSecondary, fontSize: 14 },
    link: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  });
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function SignUpScreen() {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const STRENGTH_LABEL: Record<StrengthLevel, string> = {
    weak: t('auth.strength.weak'),
    medium: t('auth.strength.medium'),
    strong: t('auth.strength.strong'),
  };

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayNameError, setDisplayNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [loading, setLoading] = useState(false);

  const strength = password.length > 0 ? getPasswordStrength(password) : null;

  // ---- validation ----------------------------------------------------------

  function validateEmail(value: string): string {
    if (!value) return t('auth.validation.emailRequired');
    if (
      !/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/.test(value)
    ) {
      return t('auth.validation.emailInvalidAddress');
    }
    return '';
  }

  function validatePassword(value: string): string {
    if (!value) return t('auth.validation.passwordRequired');
    if (value.length < 8) return t('auth.validation.passwordMin');
    if (!/[A-Z]/.test(value)) return t('auth.validation.passwordUppercase');
    if (!/[0-9]/.test(value)) return t('auth.validation.passwordNumber');
    if (!/[^A-Za-z0-9]/.test(value)) return t('auth.validation.passwordSpecial');
    return '';
  }

  function validateConfirm(value: string): string {
    if (!value) return t('auth.validation.confirmRequired');
    if (value !== password) return t('auth.validation.passwordMismatch');
    return '';
  }

  // ---- submit --------------------------------------------------------------

  async function handleCreateAccount() {
    const nErr = displayName.trim() ? '' : t('auth.validation.displayNameRequired');
    const eErr = validateEmail(email);
    const pErr = validatePassword(password);
    const cErr = validateConfirm(confirmPassword);
    setDisplayNameError(nErr);
    setEmailError(eErr);
    setPasswordError(pErr);
    setConfirmError(cErr);
    setGeneralError('');

    if (nErr || eErr || pErr || cErr) return;

    setLoading(true);
    try {
      await registerWithEmail(email.trim(), password, displayName.trim());
      // AuthGate in _layout.tsx handles redirect once auth state updates
    } catch (err: any) {
      setGeneralError(mapFirebaseAuthError(err?.code ?? ''));
    } finally {
      setLoading(false);
    }
  }

  // ---- render --------------------------------------------------------------

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <IconButton
            icon={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
            label={t('common.back')}
            onPress={() => exitScreen('/auth/sign-in')}
            style={styles.back}
          />

          <Text style={styles.title} accessibilityRole="header">{t('auth.signUp.title')}</Text>
          <Text style={styles.subtitle}>{t('auth.signUp.subtitle')}</Text>

          <FormField
            style={styles.fieldContainer}
            placeholder={t('auth.displayName')}
            error={displayNameError}
            autoCapitalize="words"
            returnKeyType="next"
            value={displayName}
            onChangeText={(v) => { setDisplayName(v); setDisplayNameError(''); }}
          />

          <FormField
            style={styles.fieldContainer}
            placeholder={t('auth.email')}
            error={emailError}
            autoCapitalize="none"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
            value={email}
            onChangeText={(v) => { setEmail(v); setEmailError(''); }}
          />

          <View style={styles.fieldContainer}>
            <FormField
              password
              placeholder={t('auth.password')}
              error={passwordError}
              returnKeyType="next"
              value={password}
              onChangeText={(v) => { setPassword(v); setPasswordError(''); }}
            />

            {/* Strength indicator */}
            {strength && (
              <View style={styles.strengthContainer}>
                <View style={styles.strengthBars}>
                  {(['weak', 'medium', 'strong'] as StrengthLevel[]).map((level, i) => {
                    const levelIndex = { weak: 0, medium: 1, strong: 2 };
                    const isActive = levelIndex[strength] >= i;
                    return (
                      <View
                        key={level}
                        style={[
                          styles.strengthBar,
                          { backgroundColor: isActive ? colors[STRENGTH_COLOR[strength]] : colors.separator },
                        ]}
                      />
                    );
                  })}
                </View>
                <Text style={[styles.strengthLabel, { color: colors[STRENGTH_COLOR[strength]] }]}>
                  {STRENGTH_LABEL[strength]}
                </Text>
              </View>
            )}
          </View>

          <FormField
            style={styles.fieldContainer}
            password
            placeholder={t('auth.signUp.confirmPassword')}
            error={confirmError}
            returnKeyType="done"
            onSubmitEditing={handleCreateAccount}
            value={confirmPassword}
            onChangeText={(v) => { setConfirmPassword(v); setConfirmError(''); }}
          />

          {/* General / Firebase error */}
          {generalError ? (
            <Text style={styles.errorText} accessibilityRole="alert">{generalError}</Text>
          ) : null}

          {/* Primary action */}
          <PrimaryButton
            style={styles.button}
            label={t('auth.signUp.button')}
            onPress={handleCreateAccount}
            loading={loading}
          />

          {/* Sign-in link */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>{t('auth.signUp.haveAccount')}</Text>
            <TouchableOpacity style={styles.footerLink} onPress={() => exitScreen('/auth/sign-in')} accessibilityRole="link">
              <Text style={styles.link}>{t('auth.signUp.signInLink')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
