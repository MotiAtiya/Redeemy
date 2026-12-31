import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { LogoTicket } from '@/components/redeemy/brand/Logo';
import { JoinFamily } from '@/components/redeemy/family/JoinFamily';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { QuickAdd, type QuickDraft } from '@/components/redeemy/quickAdd/QuickAdd';
import { TextButton } from '@/components/redeemy/quickAdd/TextButton';
import { useAppTheme } from '@/hooks/useAppTheme';
import { markUserOnboarded } from '@/lib/auth';
import { useSettingsStore } from '@/stores/settingsStore';

type Step = 'welcome' | 'join' | 'quickAdd';

/**
 * Someone new: one welcome page, then what they already have (QuickAdd), or
 * the family they were invited to. They count as onboarded as soon as something
 * is saved, so that closing the app on the last question doesn't start it over.
 */
export default function OnboardingScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const colors = useAppTheme();
  const familyId = useSettingsStore((s) => s.familyId);
  // Read once: it changes while this screen is open
  const [firstTime] = useState(() => !useSettingsStore.getState().hasOnboarded);
  const [step, setStep] = useState<Step>('welcome');
  // What was ticked and answered stays when going back to the welcome page
  const draft = useRef<QuickDraft | null>(null);

  function markOnboarded() {
    useSettingsStore.getState().setHasOnboarded(true);
    markUserOnboarded().catch(() => { /* silent — local flag still set */ });
  }

  function finish() {
    markOnboarded();
    router.replace('/(tabs)');
  }

  // Reloaded on the last step, after everything was saved: there is nothing to start over
  if (!firstTime) return <Redirect href="/(tabs)" />;

  if (step === 'join') {
    return (
      <JoinFamily onBack={() => setStep('welcome')} onNoCode={() => setStep('quickAdd')} onJoined={markOnboarded} onFinish={finish} />
    );
  }
  if (step === 'quickAdd') {
    return <QuickAdd firstTime draft={draft} onLeave={() => setStep('welcome')} onSaved={markOnboarded} onFinish={finish} />;
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <LogoTicket size={200} style={styles.logo} />
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">{t('onboarding.welcome.title')}</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{t('onboarding.welcome.subtitle')}</Text>
      </View>
      <View style={styles.actions}>
        <PrimaryButton label={t('onboarding.start')} onPress={() => setStep('quickAdd')} />
        {!familyId && <TextButton label={t('onboarding.haveFamilyCode')} onPress={() => setStep('join')} />}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  // The ticket fills only the middle of its box
  logo: { marginBottom: 4 },
  title: { fontSize: 30, lineHeight: 37, fontWeight: '800', textAlign: 'center' },
  subtitle: { fontSize: 17, lineHeight: 25, textAlign: 'center', marginTop: 12 },
  actions: { paddingHorizontal: 24, paddingBottom: 16, gap: 4 },
});
