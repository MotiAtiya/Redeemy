import { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  signInWithEmail,
  signInWithGoogle,
  signInWithApple,
  isAppleAuthAvailable,
  mapFirebaseAuthError,
} from '@/lib/auth';
import { Image } from 'expo-image';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';
import { FormField } from '@/components/redeemy/FormField';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import type { AppColors } from '@/constants/colors';
import { TicketLoader } from '@/components/redeemy/brand/TicketLoader';

const logoLight = require('../../../assets/images/logo-light.png');
const logoDark = require('../../../assets/images/logo-dark.png');

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    flex: { flex: 1 },
    container: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 24 },
    header: { alignItems: 'center', marginBottom: 40 },
    logoImage: { width: 90, height: 90, borderRadius: 20 },
    appName: { fontSize: 26, fontWeight: '700', color: colors.textPrimary, marginTop: 12 },
    tagline: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
    form: { width: '100%' },
    title: { fontSize: 24, fontWeight: '600', color: colors.textPrimary, marginBottom: 24, alignSelf: 'flex-start' },
    fieldContainer: { marginBottom: 16 },
    errorText: { fontSize: 13, color: colors.danger, marginBottom: 8, textAlign: 'center' },
    button: { marginTop: 8 },
    divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20, gap: 12 },
    dividerLine: { flex: 1, height: 1, backgroundColor: colors.separator },
    dividerText: { fontSize: 13, color: colors.textTertiary },
    socialButton: {
      height: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      backgroundColor: colors.surface,
      gap: 12,
      marginBottom: 12,
    },
    googleLogo: { width: 20, height: 20 },
    socialButtonText: { fontSize: 16, fontWeight: '500', color: colors.textPrimary },
    forgotLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    forgotLinkText: { color: colors.primary, fontSize: 14 },
    footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 },
    footerLink: { minHeight: 44, justifyContent: 'center' },
    footerText: { color: colors.textSecondary, fontSize: 14 },
    link: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  });
}

export default function SignInScreen() {
  const router = useRouter();
  const colors = useAppTheme();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t } = useTranslation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);

  // ---- validation ----------------------------------------------------------

  function validateEmail(value: string): string {
    if (!value) return t('auth.validation.emailRequired');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return t('auth.validation.emailInvalid');
    return '';
  }

  function validatePassword(value: string): string {
    if (!value) return t('auth.validation.passwordRequired');
    return '';
  }

  // ---- email sign-in -------------------------------------------------------

  async function handleSignIn() {
    const trimmedEmail = email.trim();
    const eErr = validateEmail(trimmedEmail);
    const pErr = validatePassword(password);
    setEmailError(eErr);
    setPasswordError(pErr);
    setGeneralError('');

    if (eErr || pErr) return;

    setLoading(true);
    try {
      await signInWithEmail(trimmedEmail, password);
      // AuthGate in _layout.tsx handles redirect
    } catch (err: any) {
      setGeneralError(mapFirebaseAuthError(err?.code ?? ''));
    } finally {
      setLoading(false);
    }
  }

  // ---- Google sign-in ------------------------------------------------------

  async function handleGoogleSignIn() {
    setGeneralError('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      // null = cancelled — AuthGate handles redirect on success
    } catch (err: any) {
      setGeneralError(mapFirebaseAuthError(err?.code ?? ''));
    } finally {
      setGoogleLoading(false);
    }
  }

  // ---- Apple sign-in -------------------------------------------------------

  async function handleAppleSignIn() {
    setGeneralError('');
    setAppleLoading(true);
    try {
      await signInWithApple();
    } catch (err: any) {
      console.error('Apple Sign-In error:', err);
      setGeneralError(mapFirebaseAuthError(err?.code ?? ''));
    } finally {
      setAppleLoading(false);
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
          showsVerticalScrollIndicator={false}
        >
        <View style={styles.header}>
          <Image
            source={isDark ? logoDark : logoLight}
            style={styles.logoImage}
            contentFit="contain"
          />
          <Text style={styles.appName}>Redeemy</Text>
          <Text style={styles.tagline}>{t('auth.tagline')}</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.title} accessibilityRole="header">{t('auth.signIn.title')}</Text>

          <FormField
            style={styles.fieldContainer}
            placeholder={t('auth.email')}
            error={emailError}
            autoCapitalize="none"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              setEmailError('');
            }}
          />

          <View style={styles.fieldContainer}>
            <FormField
              password
              placeholder={t('auth.password')}
              error={passwordError}
              returnKeyType="done"
              onSubmitEditing={handleSignIn}
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                setPasswordError('');
              }}
            />
            <TouchableOpacity
              style={styles.forgotLink}
              onPress={() => router.push('/auth/forgot-password')}
              accessibilityRole="link"
            >
              <Text style={styles.forgotLinkText}>{t('auth.signIn.forgotPassword')}</Text>
            </TouchableOpacity>
          </View>

          {/* General / Firebase error */}
          {generalError ? (
            <Text style={styles.errorText} accessibilityRole="alert">{generalError}</Text>
          ) : null}

          {/* Primary: email sign-in */}
          <PrimaryButton
            style={styles.button}
            label={t('auth.signIn.button')}
            onPress={handleSignIn}
            loading={loading}
            disabled={googleLoading}
          />

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>{t('auth.or')}</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Google Sign-In */}
          <TouchableOpacity
            style={styles.socialButton}
            onPress={handleGoogleSignIn}
            disabled={loading || googleLoading}
            accessibilityRole="button"
            accessibilityLabel={t('auth.google')}
            aria-busy={googleLoading}
          >
            {googleLoading ? (
              <TicketLoader size="small" color={colors.textPrimary} />
            ) : (
              <>
                <Svg viewBox="0 0 24 24" style={styles.googleLogo}>
                  <Path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <Path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <Path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                  <Path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </Svg>
                <Text style={styles.socialButtonText}>{t('auth.google')}</Text>
              </>
            )}
          </TouchableOpacity>


          {/* Create account */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>{t('auth.signIn.noAccount')}</Text>
            <TouchableOpacity style={styles.footerLink} onPress={() => router.push('/auth/sign-up')} accessibilityRole="link">
              <Text style={styles.link}>{t('auth.signIn.createLink')}</Text>
            </TouchableOpacity>
          </View>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
