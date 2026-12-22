import { useEffect, useState, useMemo, type ComponentProps } from 'react';
import {
  View,
  Platform,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Linking,
  Share,
  I18nManager,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Avatar } from '@/components/redeemy/Avatar';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import Constants from 'expo-constants';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore, type DateFormat, type CurrencyCode, CURRENCY_SYMBOLS } from '@/stores/settingsStore';
import { useFamilyStore } from '@/stores/familyStore';
import { useOccasionListsStore } from '@/stores/occasionListsStore';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';
import { openStoreReview } from '@/lib/storeReview';
import { useRemindersOn } from '@/hooks/usePush';
import { useExportData } from '@/hooks/useExportData';

const logoLight = require('../../assets/images/logo-light.png');
const logoDark = require('../../assets/images/logo-dark.png');
import { saveLanguage, resolveLanguage, applyRTL, restartApp, type AppLanguage } from '@/lib/i18n';
import i18n from '@/lib/i18n';
import { ChoiceSheet } from '@/components/redeemy/ChoiceSheet';
import { RowSeparator, SectionTitle, SettingsCard, SettingsRow, SwitchRow } from '@/components/redeemy/SettingsList';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { exitScreen } from '@/lib/exitScreen';
import { enableVaultLock, forgetVaultLock, unlockVault, vaultLockSupported } from '@/lib/vaultLock';
import { showToast } from '@/stores/toastStore';
import { useVaultOpen } from '@/stores/vaultStore';
import type { AppColors } from '@/constants/colors';

type ThemeMode = 'light' | 'dark' | 'system';

const APP_IN_STORE = false;

const DATE_FORMAT_OPTIONS: { value: DateFormat; label: string }[] = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
];


function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    container: { paddingHorizontal: 16, paddingBottom: 32 },
    accountRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      gap: 12,
    },
    accountInfo: { flex: 1 },
    displayName: { fontSize: 15, fontWeight: '600', color: colors.textPrimary, alignSelf: 'flex-start' },
    email: { fontSize: 13, color: colors.textSecondary, marginTop: 1, alignSelf: 'flex-start' },
    aboutAppName: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: 4,
    },
    aboutTagline: {
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: 6,
    },
    aboutVersion: {
      fontSize: 12,
      color: colors.textTertiary,
      textAlign: 'center',
    },
    aboutHeader: {
      alignItems: 'center',
      paddingVertical: 28,
      paddingHorizontal: 16,
    },
    aboutLogoImage: {
      width: 88,
      height: 88,
      borderRadius: 20,
      marginBottom: 14,
    },
  });
}

function openSupportMail() {
  const url = 'mailto:a.moti96@gmail.com?subject=Redeemy%20Support';
  // On web openURL opens a new tab, which stays behind empty
  if (Platform.OS === 'web') window.location.href = url;
  else void Linking.openURL(url);
}

export default function SettingsScreen() {
  const router = useRouter();
  const colors = useAppTheme();
  const isDark = useIsDark();
  const isRTL = I18nManager.isRTL;
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t } = useTranslation();
  const { busy: exporting, progress: exportProgress, exportAll, isArchive } = useExportData();

  const THEME_OPTIONS: { value: ThemeMode; label: string; icon: ComponentProps<typeof Ionicons>['name'] }[] = [
    { value: 'light',  label: t('more.theme.light'),  icon: 'sunny-outline' },
    { value: 'dark',   label: t('more.theme.dark'),   icon: 'moon-outline' },
    { value: 'system', label: t('more.theme.system'), icon: 'phone-portrait-outline' },
  ];

  const LANGUAGE_OPTIONS: { value: AppLanguage; label: string }[] = [
    { value: 'system', label: t('more.language.system')  },
    { value: 'en',     label: t('more.language.english') },
    { value: 'he',     label: t('more.language.hebrew')  },
  ];

  const CURRENCY_OPTIONS: { value: CurrencyCode; label: string }[] = [
    { value: 'ILS', label: `₪  ${t('more.currency.ILS')}` },
    { value: 'USD', label: `$  ${t('more.currency.USD')}` },
    { value: 'EUR', label: `€  ${t('more.currency.EUR')}` },
    { value: 'GBP', label: `£  ${t('more.currency.GBP')}` },
  ];

  const currentUser = useAuthStore((s) => s.currentUser);
  const family = useFamilyStore((s) => s.family);
  const occasionListCount = useOccasionListsStore((s) => s.lists.length);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const remindersOn = useRemindersOn();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const setDateFormat = useSettingsStore((s) => s.setDateFormat);
  const currency = useSettingsStore((s) => s.currency);
  const setCurrency = useSettingsStore((s) => s.setCurrency);
  const vaultLock = useSettingsStore((s) => s.vaultLock);
  const setVaultLock = useSettingsStore((s) => s.setVaultLock);
  // null while the device is being asked whether it can confirm who is holding it
  const [lockSupported, setLockSupported] = useState<boolean | null>(null);
  const [lockBusy, setLockBusy] = useState(false);

  useEffect(() => {
    let active = true;
    vaultLockSupported().then((supported) => { if (active) setLockSupported(supported); });
    return () => { active = false; };
  }, []);

  async function handleVaultLock(on: boolean) {
    setLockBusy(true);
    try {
      if (on) {
        const result = await enableVaultLock(currentUser?.email ?? currentUser?.displayName ?? 'Redeemy');
        if (result === 'on') {
          setVaultLock(true);
          useVaultOpen.getState().setOpen(false);
          showToast(t('vaultLock.turnedOn'));
        } else {
          // Cancelled, timed out, or the window was not in front: say so rather than nothing
          showToast(t(result === 'unsupported' ? 'vaultLock.unsupported' : 'vaultLock.failed'), 'info');
        }
        return;
      }
      // Turning it off takes the same proof as opening, or anyone holding the phone could
      if (!(await unlockVault())) {
        showToast(t('vaultLock.failed'), 'info');
        return;
      }
      forgetVaultLock();
      setVaultLock(false);
      showToast(t('vaultLock.turnedOff'));
    } finally {
      setLockBusy(false);
    }
  }

  async function handleShareApp() {
    try {
      await Share.share({
        message: t('more.about.shareMessage'),
        url: 'https://apps.apple.com/app/id6744642246', // TODO: replace with actual App Store ID
      });
    } catch {
      // user dismissed share sheet — no action needed
    }
  }

  const [openSheet, setOpenSheet] = useState<'theme' | 'language' | 'dateFormat' | 'currency' | null>(null);
  const closeSheet = () => setOpenSheet(null);

  const themeModeLabel = THEME_OPTIONS.find((o) => o.value === themeMode)?.label ?? t('more.theme.system');
  const languageLabel = LANGUAGE_OPTIONS.find((o) => o.value === language)?.label ?? t('more.language.system');

  async function handleLanguageChange(newLang: AppLanguage) {
    const resolved = resolveLanguage(newLang);
    const needsRestart = I18nManager.isRTL !== (resolved === 'he');
    if (needsRestart) {
      Alert.alert(
        t('more.language.restartTitle'),
        t('more.language.restartMessage'),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('more.language.restartNow'),
            onPress: async () => {
              await saveLanguage(newLang);
              await i18n.changeLanguage(resolved);
              setLanguage(newLang);
              applyRTL(resolved);
              restartApp();
            },
          },
        ]
      );
    } else {
      await saveLanguage(newLang);
      await i18n.changeLanguage(resolved);
      setLanguage(newLang);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title={t('more.title')} onBack={() => exitScreen('/(tabs)')} />
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>

        <SectionTitle>{t('more.sections.account')}</SectionTitle>
        <SettingsCard>
          <TouchableOpacity
            style={styles.accountRow}
            onPress={() => router.push('/account')}
            accessibilityRole="button"
            activeOpacity={0.7}
          >
            <Avatar
              photoURL={currentUser?.photoURL}
              name={currentUser?.displayName ?? currentUser?.email}
              uid={currentUser?.uid}
              size={44}
            />
            <View style={styles.accountInfo}>
              {currentUser?.displayName ? (
                <Text style={styles.displayName}>{currentUser.displayName}</Text>
              ) : null}
              <Text style={styles.email} numberOfLines={1}>
                {currentUser?.email ?? ''}
              </Text>
            </View>
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.textTertiary} />
          </TouchableOpacity>
        </SettingsCard>

        <SectionTitle>{t('family.sectionLabel')}</SectionTitle>
        <SettingsCard>
          {family ? (
            <SettingsRow
              icon="people-outline"
              label={family.name}
              value={t('family.memberCount', { count: family.memberList.length })}
              onPress={() => router.push(`/family/${family.id}`)}
            />
          ) : (
            <>
              <SettingsRow icon="people-outline" label={t('family.createRow')} onPress={() => router.push('/family/create')} />
              <RowSeparator />
              <SettingsRow icon="link-outline" label={t('family.joinRow')} onPress={() => router.push('/family/join')} />
            </>
          )}
          <RowSeparator />
          <SettingsRow
            icon="list-outline"
            label={t('occasionLists.settingsRow')}
            value={occasionListCount > 0 ? String(occasionListCount) : undefined}
            onPress={() => router.push('/occasion-lists')}
          />
        </SettingsCard>

        <SectionTitle>{t('more.sections.settings')}</SectionTitle>
        <SettingsCard>
          <SettingsRow icon="contrast-outline" label={t('more.appearance')} value={themeModeLabel} onPress={() => setOpenSheet('theme')} />
          <RowSeparator />
          <SettingsRow icon="language-outline" label={t('more.language.label')} value={languageLabel} onPress={() => setOpenSheet('language')} />
          <RowSeparator />
          <SettingsRow
            icon="notifications-outline"
            label={t('more.notifications.label')}
            value={remindersOn ? t('common.on') : t('common.off')}
            onPress={() => router.push('/notification-settings')}
          />
          <RowSeparator />
          <SettingsRow icon="calendar-outline" label={t('more.dateFormat.label')} value={dateFormat} onPress={() => setOpenSheet('dateFormat')} />
          <RowSeparator />
          <SettingsRow
            icon="cash-outline"
            label={t('more.currency.label')}
            value={`${CURRENCY_SYMBOLS[currency]} ${currency}`}
            onPress={() => setOpenSheet('currency')}
          />
        </SettingsCard>

        <SectionTitle>{t('vault.title')}</SectionTitle>
        <SettingsCard>
          <SwitchRow
            icon="lock-closed-outline"
            label={t('vaultLock.label')}
            subtitle={lockSupported === false ? t('vaultLock.unsupported') : t('vaultLock.subtitle')}
            value={vaultLock}
            onValueChange={handleVaultLock}
            disabled={lockSupported !== true || lockBusy}
          />
        </SettingsCard>

        <SectionTitle>{t('more.dataSection')}</SectionTitle>
        <SettingsCard>
          <SettingsRow icon="shield-checkmark-outline" label={t('more.privacyRow')} onPress={() => router.push('/privacy')} />
          <RowSeparator />
          <SettingsRow
            icon="download-outline"
            label={t('more.exportRow')}
            subtitle={
              exportProgress
                ? t('export.progress', exportProgress)
                : t(isArchive ? 'more.exportRowSubtitleZip' : 'more.exportRowSubtitle')
            }
            onPress={exportAll}
            disabled={exporting}
          />
        </SettingsCard>

        <SectionTitle>{t('more.sections.general')}</SectionTitle>
        <SettingsCard>
          <SettingsRow icon="time-outline" label={t('more.historyRow')} onPress={() => router.push('/history')} />
          <RowSeparator />
          <SettingsRow icon="play-circle-outline" label={t('onboarding.viewTour')} onPress={() => router.push('/onboarding')} />
        </SettingsCard>

        <SectionTitle>{t('more.sections.about')}</SectionTitle>
        <SettingsCard style={styles.aboutHeader}>
          <Image source={isDark ? logoDark : logoLight} style={styles.aboutLogoImage} contentFit="contain" />
          <Text style={styles.aboutAppName}>Redeemy</Text>
          <Text style={styles.aboutTagline}>{t('more.about.tagline')}</Text>
          <Text style={styles.aboutVersion}>{t('more.about.version', { version: `\u2066${Constants.expoConfig?.version ?? ''}\u2069` })}</Text>
        </SettingsCard>

        <SectionTitle>{t('more.sections.support')}</SectionTitle>
        <SettingsCard>
          <SettingsRow icon="mail-outline" label={t('more.about.contact')} subtitle="a.moti96@gmail.com" external onPress={openSupportMail} />
          <RowSeparator />
          <SettingsRow
            icon="star-outline"
            label={t('more.about.rateUs')}
            subtitle={t('more.about.rateUsSubtitle')}
            external
            onPress={openStoreReview}
            disabled={!APP_IN_STORE}
          />
          <RowSeparator />
          <SettingsRow
            icon="share-social-outline"
            label={t('more.about.shareApp')}
            subtitle={t('more.about.shareAppSubtitle')}
            external
            onPress={handleShareApp}
            disabled={!APP_IN_STORE}
          />
        </SettingsCard>
      </ScrollView>

      <ChoiceSheet
        visible={openSheet === 'theme'}
        title={t('more.theme.title')}
        options={THEME_OPTIONS}
        selected={themeMode}
        onSelect={setThemeMode}
        onClose={closeSheet}
      />
      <ChoiceSheet
        visible={openSheet === 'language'}
        title={t('more.language.title')}
        options={LANGUAGE_OPTIONS}
        selected={language}
        onSelect={handleLanguageChange}
        onClose={closeSheet}
      />
      <ChoiceSheet
        visible={openSheet === 'dateFormat'}
        title={t('more.dateFormat.title')}
        options={DATE_FORMAT_OPTIONS}
        selected={dateFormat}
        onSelect={setDateFormat}
        onClose={closeSheet}
      />
      <ChoiceSheet
        visible={openSheet === 'currency'}
        title={t('more.currency.title')}
        options={CURRENCY_OPTIONS}
        selected={currency}
        onSelect={setCurrency}
        onClose={closeSheet}
      />
    </SafeAreaView>
  );
}
