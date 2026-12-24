import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState } from '@/components/redeemy/EmptyState';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { OCCASION_TYPE_ICONS } from '@/constants/occasionTypeIcons';
import type { AppColors } from '@/constants/colors';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { getListInvite, joinOccasionList, type JoinListError } from '@/lib/firestoreOccasionLists';
import { formatDate } from '@/lib/formatDate';
import { textStart } from '@/lib/textStart';
import { useAuthStore } from '@/stores/authStore';
import { useOccasionListsStore } from '@/stores/occasionListsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { showToast } from '@/stores/toastStore';
import { useUIStore } from '@/stores/uiStore';
import type { ListInvite } from '@/types/occasionListTypes';
import type { OccasionType } from '@/types/occasionTypes';
import { TicketLoader } from '@/components/redeemy/brand/TicketLoader';

const JOIN_ERRORS: Record<JoinListError, string> = {
  'invalid-code': 'occasionLists.landing.errors.invalidCode',
  'expired-code': 'occasionLists.landing.errors.expiredCode',
  'list-full': 'occasionLists.landing.errors.listFull',
  'network-error': 'occasionLists.landing.errors.networkError',
};

const TYPES: OccasionType[] = ['birthday', 'anniversary', 'yahrzeit', 'other'];

/**
 * Where a list's invite link leads (redeemy.vercel.app/invite/CODE). Says who
 * invites, to which list and what is in it — before signing in too — and joins.
 */
export default function InviteScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const colors = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { code } = useLocalSearchParams<{ code: string }>();
  const user = useAuthStore((s) => s.currentUser);
  const dateFormat = useSettingsStore((s) => s.dateFormat);

  const [invite, setInvite] = useState<ListInvite | null | undefined>(undefined);
  const [loadFailed, setLoadFailed] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alreadyIn = useOccasionListsStore((s) => !!invite && s.lists.some((l) => l.id === invite.listId));
  // Whether the user is already in it is known only once the lists arrived
  const listsKnown = useOccasionListsStore((s) => s.loaded || s.failed);
  const hasOnboarded = useSettingsStore((s) => s.hasOnboarded);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    setLoadFailed(false);
    getListInvite(code)
      .then((found) => { if (!cancelled) setInvite(found); })
      .catch(() => { if (!cancelled) setLoadFailed(true); });
    return () => { cancelled = true; };
  }, [code]);

  const expired = !!invite && invite.expiresAt.getTime() <= Date.now();

  async function handleJoin() {
    if (!code || !invite) return;
    if (!user) {
      useUIStore.getState().setPendingInvite(code);
      router.push('/auth/sign-in');
      return;
    }
    if (alreadyIn) {
      router.replace(`/occasion-lists/${invite.listId}`);
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const listId = await joinOccasionList(code, user);
      showToast(t('toasts.listJoined'));
      // Somebody new to the app (signed up from the link) still gets the tour.
      // Their occasions are in the app anyway, so there is nothing to tidy up.
      if (!hasOnboarded) router.replace('/onboarding');
      else router.replace(`/occasion-lists/${listId}?joined=1`);
    } catch (reason) {
      setJoining(false);
      setError(t(JOIN_ERRORS[reason as JoinListError] ?? JOIN_ERRORS['network-error']));
    }
  }

  const leave = () => {
    if (user && !hasOnboarded) router.replace('/onboarding');
    else exitScreen(user ? '/(tabs)/occasions' : '/auth/sign-in');
  };

  if (invite === undefined && !loadFailed) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.centered}><TicketLoader /></View>
      </SafeAreaView>
    );
  }

  if (!invite || expired) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader title="" onBack={leave} />
        <EmptyState
          icon="link-outline"
          title={t(loadFailed
            ? 'occasionLists.landing.errors.networkError'
            : expired ? 'occasionLists.landing.errors.expiredCode' : 'occasionLists.landing.invalid')}
        />
      </SafeAreaView>
    );
  }

  const types = TYPES.filter((type) => (invite.counts[type] ?? 0) > 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenHeader title="" onBack={leave} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <View style={styles.icon}>
            <Ionicons name="people" size={30} color={colors.primary} />
          </View>
          {!!invite.inviterName && (
            <Text style={styles.from}>{t('occasionLists.landing.from', { name: invite.inviterName })}</Text>
          )}
          <Text style={styles.name}>{invite.listName}</Text>
        </View>

        {types.length > 0 && (
          <View style={styles.tiles}>
            {types.map((type) => {
              const count = invite.counts[type] ?? 0;
              return (
                <View key={type} style={styles.tile}>
                  <Ionicons name={OCCASION_TYPE_ICONS[type]} size={20} color={colors.primary} />
                  <Text style={styles.tileCount}>{count}</Text>
                  <Text style={styles.tileLabel} numberOfLines={2}>{t(`occasionLists.landing.counts.${type}`, { count })}</Text>
                </View>
              );
            })}
          </View>
        )}

        <Text style={styles.body}>{t('occasionLists.landing.body')}</Text>

        {alreadyIn && <Text style={styles.body}>{t('occasionLists.landing.already')}</Text>}
        {!!error && <Text style={[styles.body, { color: colors.danger }]}>{error}</Text>}

        <PrimaryButton
          label={t(alreadyIn
            ? 'occasionLists.landing.open'
            : user ? 'occasionLists.landing.join' : 'occasionLists.landing.signIn')}
          onPress={handleJoin}
          loading={joining || (!!user && !listsKnown)}
        />

        <View style={styles.points}>
          {(['noInstall', 'onlyEvents', 'leaveAnytime'] as const).map((key) => (
            <View key={key} style={styles.point}>
              <Ionicons name="checkmark-circle-outline" size={18} color={colors.primary} />
              <Text style={styles.pointText}>{t(`occasionLists.landing.${key}`)}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.valid}>
          {t('occasionLists.landing.validUntil', { date: formatDate(invite.expiresAt, dateFormat) })}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    content: { paddingHorizontal: 20, paddingBottom: 32, gap: 18 },
    head: { alignItems: 'center', gap: 6 },
    icon: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: colors.primarySurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 6,
    },
    from: { fontSize: 15, color: colors.textSecondary, textAlign: 'center' },
    name: { fontSize: 26, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
    tile: {
      minWidth: 92,
      flexGrow: 1,
      flexBasis: 0,
      alignItems: 'center',
      gap: 2,
      paddingVertical: 12,
      paddingHorizontal: 8,
      borderRadius: 14,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.separator,
    },
    tileCount: { fontSize: 22, fontWeight: '800', color: colors.textPrimary },
    tileLabel: { fontSize: 13, color: colors.textSecondary, textAlign: 'center' },
    body: { fontSize: 15, lineHeight: 22, color: colors.textPrimary, ...textStart },
    points: { gap: 10 },
    point: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    pointText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textSecondary, ...textStart },
    valid: { fontSize: 13, color: colors.textSecondary, textAlign: 'center' },
  });
}
