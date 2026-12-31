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
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { registerNotificationCategories } from '@/lib/notifications';
import { pushNoteKey, usePushToggle } from '@/hooks/usePush';
import { markUserOnboarded } from '@/lib/auth';
import { exitScreen } from '@/lib/exitScreen';
import { textStart } from '@/lib/textStart';
import { useTranslation } from 'react-i18next';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppTheme } from '@/hooks/useAppTheme';
import { IconButton } from '@/components/redeemy/IconButton';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { QuickStart } from '@/components/redeemy/onboarding/QuickStart';
import { LogoTicket } from '@/components/redeemy/brand/Logo';


type IconName = ComponentProps<typeof Ionicons>['name'];

interface Slide {
  id: string;
  /** The welcome page shows the logo instead. */
  icon?: IconName;
  titleKey: string;
  subtitleKey?: string;
  /** The page that shows everything the app keeps, one line each. */
  isOverview?: boolean;
  isNotification?: boolean;
}

const OVERVIEW: { icon: IconName; key: string }[] = [
  { icon: 'pricetag-outline', key: 'credits' },
  { icon: 'repeat-outline', key: 'subscriptions' },
  { icon: 'file-tray-full-outline', key: 'vault' },
  { icon: 'gift-outline', key: 'occasions' },
  { icon: 'people-outline', key: 'family' },
];

const SLIDES: Slide[] = [
  { id: 'welcome', titleKey: 'onboarding.welcome.title', subtitleKey: 'onboarding.welcome.subtitle' },
  { id: 'overview', titleKey: 'onboarding.overview.title', isOverview: true },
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

  /** After the last slide: the quick start, or back to settings for someone who has seen it all. */
  function complete() {
    if (isViewingAgain) exitScreen('/settings');
    else animateTransition(() => setIsComplete(true));
  }

  function goToNext() {
    if (currentIndex >= SLIDES.length - 1) {
      complete();
      return;
    }
    // Limited because a fast double tap runs this twice during the fade.
    animateTransition(() => setCurrentIndex((prev) => Math.min(SLIDES.length - 1, prev + 1)));
  }

  async function handleAllowNotifications() {
    if (Platform.OS === 'web') {
      // When it cannot work, the page stays and explains why (see pushBlocked)
      const result = await push.toggle(true);
      if (result === 'on' || result === 'off') complete();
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
    complete();
  }

  function handleSkipNotifications() {
    complete();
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
    if (!icon) return <LogoTicket size={180} style={styles.logo} />;
    return (
      <View style={[styles.iconCircle, { backgroundColor: colors.primarySurface }]}>
        <Ionicons name={icon} size={52} color={colors.primary} />
      </View>
    );
  }

  // ─── Quick start ─────────────────────────────────────────────────────────
  if (isComplete) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <Animated.View key="content" style={[styles.fill, { opacity: fadeAnim }]}>
          <QuickStart onDone={() => finish()} onFamilyCode={familyId ? undefined : () => finish('/family/join')} />
        </Animated.View>
      </SafeAreaView>
    );
  }

  // ─── Slide screen ────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      {/* In the page's flow, where every other screen has its header: positioned over the
          page it would count the status bar twice */}
      <View style={styles.header}>
        {/* From slide 2 onwards */}
        {currentIndex > 0 ? (
          <IconButton
            icon={isRTL ? 'arrow-forward' : 'arrow-back'}
            label={t('common.back')}
            color={colors.textSecondary}
            onPress={goToPrev}
          />
        ) : <View />}
        {/* Close (viewing again) or Skip (first time) */}
        {isViewingAgain ? (
          <IconButton icon="close" label={t('common.close')} color={colors.textSecondary} onPress={() => exitScreen('/settings')} />
        ) : (
          <TouchableOpacity style={styles.skip} onPress={() => finish()} accessibilityRole="button">
            <Text style={[styles.skipText, { color: colors.textSecondary }]}>{t('onboarding.skip')}</Text>
          </TouchableOpacity>
        )}
      </View>

      <Animated.View key="content" style={[styles.container, { opacity: fadeAnim }]}>
        {/* Illustration */}
        <View style={styles.slideContent}>
          {!slide.isOverview && renderPicture(slide.icon)}
          <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">{t(slide.titleKey)}</Text>
          {!!slide.subtitleKey && (
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{t(slide.subtitleKey)}</Text>
          )}
          {slide.isOverview && (
            <View style={styles.overview}>
              {OVERVIEW.map(({ icon, key }) => (
                <View key={key} style={styles.overviewRow}>
                  <View style={[styles.overviewIcon, { backgroundColor: colors.primarySurface }]}>
                    <Ionicons name={icon} size={22} color={colors.primary} />
                  </View>
                  <View style={styles.fill}>
                    <Text style={[styles.overviewTitle, { color: colors.textPrimary }]}>{t(`onboarding.overview.${key}.title`)}</Text>
                    <Text style={[styles.overviewBody, { color: colors.textSecondary }]}>{t(`onboarding.overview.${key}.body`)}</Text>
                  </View>
                </View>
              ))}
            </View>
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
  fill: { flex: 1 },
  overview: { alignSelf: 'stretch', gap: 16, marginTop: 12 },
  overviewRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  overviewIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  overviewTitle: { fontSize: 16, fontWeight: '700', alignSelf: 'flex-start' },
  overviewBody: { fontSize: 14, marginTop: 1, ...textStart },
  // The same measures as ScreenHeader and the forms' header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  // A 44px target that takes no more of the row than an icon button does
  skip: { minHeight: 44, minWidth: 44, marginVertical: -10, alignItems: 'center', justifyContent: 'center' },
  skipText: { fontSize: 15 },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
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
  // The ticket fills only the middle of its box
  logo: { marginTop: -36, marginBottom: 4 },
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
  textLink: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  textLinkLabel: { fontSize: 15 },
});
