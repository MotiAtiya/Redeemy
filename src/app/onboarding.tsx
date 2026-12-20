import { useState, useRef, type ComponentProps } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  I18nManager,
  Linking,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { registerNotificationCategories } from '@/lib/notifications';
import { pushNoteKey, usePushToggle } from '@/hooks/usePush';
import { markUserOnboarded } from '@/lib/auth';
import { exitScreen } from '@/lib/exitScreen';
import { useTranslation } from 'react-i18next';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';
import { IconButton } from '@/components/redeemy/IconButton';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';

const logoLight = require('../../assets/images/logo-light.png');
const logoDark = require('../../assets/images/logo-dark.png');

type IconName = ComponentProps<typeof Ionicons>['name'];

interface Slide {
  id: string;
  /** The welcome page shows the logo instead. */
  icon?: IconName;
  titleKey: string;
  subtitleKey: string;
  hintKey?: string;
  isNotification?: boolean;
}

const FEATURE_CHIPS: { icon: IconName; labelKey: string; href: Href }[] = [
  { icon: 'wallet-outline', labelKey: 'onboarding.complete.addCredit', href: '/add-credit' },
  { icon: 'repeat-outline', labelKey: 'onboarding.complete.addSubscription', href: '/add-subscription' },
  { icon: 'shield-checkmark-outline', labelKey: 'onboarding.complete.addWarranty', href: '/add-warranty' },
  { icon: 'heart-outline', labelKey: 'onboarding.complete.addOccasion', href: '/add-occasion' },
  { icon: 'documents-outline', labelKey: 'onboarding.complete.addDocument', href: '/add-document' },
];

const SLIDES: Slide[] = [
  {
    id: 'welcome',
    titleKey: 'onboarding.welcome.title',
    subtitleKey: 'onboarding.welcome.subtitle',
  },
  {
    id: 'credits',
    icon: 'wallet-outline',
    titleKey: 'onboarding.credits.title',
    subtitleKey: 'onboarding.credits.subtitle',
    hintKey: 'onboarding.credits.hint',
  },
  {
    id: 'subscriptions',
    icon: 'repeat-outline',
    titleKey: 'onboarding.subscriptions.title',
    subtitleKey: 'onboarding.subscriptions.subtitle',
  },
  {
    id: 'warranties',
    icon: 'shield-checkmark-outline',
    titleKey: 'onboarding.warranties.title',
    subtitleKey: 'onboarding.warranties.subtitle',
  },
  {
    id: 'occasions',
    icon: 'heart-outline',
    titleKey: 'onboarding.occasions.title',
    subtitleKey: 'onboarding.occasions.subtitle',
  },
  {
    id: 'documents',
    icon: 'documents-outline',
    titleKey: 'onboarding.documents.title',
    subtitleKey: 'onboarding.documents.subtitle',
  },
  {
    id: 'family',
    icon: 'people-outline',
    titleKey: 'onboarding.family.title',
    subtitleKey: 'onboarding.family.subtitle',
  },
  {
    id: 'notifications',
    icon: 'notifications-outline',
    titleKey: 'onboarding.notifications.title',
    subtitleKey: 'onboarding.notifications.subtitle',
    isNotification: true,
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const push = usePushToggle();
  const colors = useAppTheme();
  const isRTL = I18nManager.isRTL;
  const isDark = useIsDark();
  const familyId = useSettingsStore((s) => s.familyId);
  const hasOnboarded = useSettingsStore((s) => s.hasOnboarded);
  const setHasOnboarded = useSettingsStore((s) => s.setHasOnboarded);

  // If user is viewing again from Settings, hasOnboarded is already true
  const isViewingAgain = hasOnboarded;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  function animateTransition(callback: () => void) {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 150,
      useNativeDriver: true,
    }).start(() => {
      callback();
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }).start();
    });
  }

  function goToPrev() {
    animateTransition(() => setCurrentIndex((prev) => Math.max(0, prev - 1)));
  }

  function goToNext() {
    if (currentIndex >= SLIDES.length - 1) {
      animateTransition(() => setIsComplete(true));
      return;
    }
    // Limited because a fast double tap runs this twice during the fade.
    animateTransition(() => setCurrentIndex((prev) => Math.min(SLIDES.length - 1, prev + 1)));
  }

  async function handleAllowNotifications() {
    if (Platform.OS === 'web') {
      // When it cannot work, the page stays and explains why (see pushBlocked)
      const result = await push.toggle(true);
      if (result === 'on' || result === 'off') animateTransition(() => setIsComplete(true));
      return;
    }
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    if (status === 'granted') {
      await registerNotificationCategories();
    } else if (canAskAgain) {
      const result = await Notifications.requestPermissionsAsync();
      if (result.status === 'granted') await registerNotificationCategories();
    } else {
      // Previously denied — OS won't show dialog again, open Settings instead
      Linking.openSettings();
      return;
    }
    animateTransition(() => setIsComplete(true));
  }

  function handleSkipNotifications() {
    animateTransition(() => setIsComplete(true));
  }

  function finish(next?: Href) {
    setHasOnboarded(true);
    markUserOnboarded().catch(() => { /* silent — local flag still set */ });
    router.replace('/(tabs)');
    if (next) {
      // After the tabs are in place, so that going back leads to them
      requestAnimationFrame(() => requestAnimationFrame(() => router.push(next)));
    }
  }

  const slide = SLIDES[currentIndex];
  // This browser cannot turn reminders on now, so the button only leads on
  const pushBlocked = Platform.OS === 'web' && !!push.state && push.state !== 'on' && push.state !== 'off';
  const pushNote = push.failed ? 'failed' : pushBlocked ? push.state : null;

  function renderPicture(icon?: IconName) {
    if (!icon) return <Image source={isDark ? logoDark : logoLight} style={styles.logo} contentFit="contain" />;
    return (
      <View style={[styles.iconCircle, { backgroundColor: colors.primarySurface }]}>
        <Ionicons name={icon} size={52} color={colors.primary} />
      </View>
    );
  }

  // ─── Completion screen ───────────────────────────────────────────────────
  if (isComplete) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        {/* Same key as on the slides: if this view were replaced, the fade-in that
            is already running would stop and leave the screen blank. */}
        <Animated.View key="content" style={[styles.container, { opacity: fadeAnim }]}>
          <View style={styles.slideContent}>
            {renderPicture('checkmark-outline')}
            <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
              {t('onboarding.complete.title')}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {t('onboarding.complete.subtitle')}
            </Text>
          </View>

          <View style={styles.actions}>
            <PrimaryButton label={t('onboarding.complete.goToApp')} onPress={() => finish()} />
            <Text style={[styles.orText, { color: colors.textTertiary }]}>
              {t('onboarding.complete.orStartWith')}
            </Text>
            <View style={styles.chipsRow}>
              {FEATURE_CHIPS.map((chip) => (
                <TouchableOpacity
                  key={chip.labelKey}
                  style={[styles.chip, { backgroundColor: colors.primarySurface }]}
                  onPress={() => finish(chip.href)}
                  accessibilityRole="button"
                >
                  <Ionicons name={chip.icon} size={18} color={colors.primary} />
                  <Text style={[styles.chipText, { color: colors.primary }]}>{t(chip.labelKey)}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {!familyId && (
              <TouchableOpacity style={styles.textLink} onPress={() => finish('/family/join')} accessibilityRole="button">
                <Text style={[styles.textLinkLabel, { color: colors.textSecondary }]}>{t('onboarding.haveFamilyCode')}</Text>
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
      </SafeAreaView>
    );
  }

  // ─── Slide screen ────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      {/* Back arrow — visible from slide 2 onwards */}
      {currentIndex > 0 && (
        <IconButton
          icon={isRTL ? 'arrow-forward' : 'arrow-back'}
          label={t('common.back')}
          color={colors.textSecondary}
          onPress={goToPrev}
          style={[styles.topAction, { start: 8 }]}
        />
      )}

      {/* Close (viewing again) or Skip (first time) */}
      {isViewingAgain ? (
        <IconButton
          icon="close"
          label={t('common.close')}
          color={colors.textSecondary}
          onPress={() => exitScreen('/(tabs)/more')}
          style={[styles.topAction, { end: 8 }]}
        />
      ) : (
        <TouchableOpacity style={[styles.topAction, styles.skip]} onPress={() => finish()} accessibilityRole="button">
          <Text style={[styles.skipText, { color: colors.textSecondary }]}>{t('onboarding.skip')}</Text>
        </TouchableOpacity>
      )}

      <Animated.View key="content" style={[styles.container, { opacity: fadeAnim }]}>
        {/* Illustration */}
        <View style={styles.slideContent}>
          {renderPicture(slide.icon)}
          <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">{t(slide.titleKey)}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t(slide.subtitleKey)}
          </Text>
          {/* Browsers show no number on an app icon */}
          {slide.hintKey && Platform.OS !== 'web' && (
            <Text style={[styles.hint, styles.slideHint, { color: colors.textTertiary }]}>
              {t(slide.hintKey)}
            </Text>
          )}
        </View>

        {/* Progress dots */}
        <View
          style={styles.dots}
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={SLIDES.length}
          aria-valuenow={currentIndex + 1}
          aria-label={t('common.stepNumber', { number: currentIndex + 1, total: SLIDES.length })}
        >
          {SLIDES.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                i === currentIndex
                  ? { width: 24, backgroundColor: colors.primary }
                  : { width: 8, backgroundColor: colors.border, opacity: 0.45 },
              ]}
            />
          ))}
        </View>

        {/* Actions */}
        {slide.isNotification ? (
          <View style={styles.actions}>
            <PrimaryButton
              label={t(pushBlocked ? 'onboarding.continue' : 'onboarding.notifications.allow')}
              onPress={pushBlocked ? handleSkipNotifications : handleAllowNotifications}
              loading={push.busy}
            />
            {pushNote && (
              <Text style={[styles.hint, { color: colors.textSecondary }]} accessibilityRole="alert">
                {t(pushNoteKey(pushNote))}
              </Text>
            )}
            {!pushBlocked && (
              <TouchableOpacity style={styles.textLink} onPress={handleSkipNotifications} accessibilityRole="button">
                <Text style={[styles.textLinkLabel, { color: colors.textSecondary }]}>
                  {t('onboarding.notifications.later')}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.actions}>
            <PrimaryButton label={t('onboarding.continue')} onPress={goToNext} />
          </View>
        )}
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topAction: {
    position: 'absolute',
    top: 56,
    zIndex: 10,
    margin: 0,
  },
  skip: { end: 16, minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  skipText: { fontSize: 15 },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 48,
    paddingBottom: 40,
    paddingHorizontal: 32,
  },
  slideContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 40,
  },
  logo: { width: 120, height: 120, borderRadius: 28, marginBottom: 40 },
  title: {
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
  },
  hint: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  slideHint: { marginTop: 16 },
  dots: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 32,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  actions: {
    width: '100%',
    gap: 12,
  },
  orText: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 4,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    minHeight: 44,
    borderRadius: 22,
    gap: 6,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500',
  },
  textLink: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  textLinkLabel: { fontSize: 15 },
});
