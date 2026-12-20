import { useState, useEffect, useMemo } from 'react';
import { showToast } from '@/stores/toastStore';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/components/redeemy/Avatar';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useFamilyStore } from '@/stores/familyStore';

// expo-clipboard uses a native module not available in Expo Go — guard it.
let clipboardModule: { setStringAsync: (text: string) => Promise<void> } | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  clipboardModule = require('expo-clipboard');
} catch {
  clipboardModule = null;
}
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useUIStore } from '@/stores/uiStore';
import {
  generateInviteCode,
  leaveFamily,
  removeMember,
  renameFamily,
  transferAdmin,
} from '@/lib/firestoreFamilies';
import { unshareItemsFromFamily } from '@/lib/familyItems';
import { formatInviteCode, inviteTimeLeft } from '@/lib/inviteCode';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { FamilyRole, type FamilyMember } from '@/types/familyTypes';
import { BottomSheet } from '@/components/redeemy/BottomSheet';
import { FormField } from '@/components/redeemy/FormField';
import { IconButton } from '@/components/redeemy/IconButton';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { DangerRow, RowSeparator, SectionTitle, SettingsCard, SettingsRow } from '@/components/redeemy/SettingsList';
import type { AppColors } from '@/constants/colors';

const SITE_URL = 'https://redeemy.vercel.app';

/** Often enough for a countdown in minutes. */
const COUNTDOWN_TICK_MS = 10_000;

async function copyText(text: string): Promise<boolean> {
  try {
    await clipboardModule!.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    scrollContent: { paddingHorizontal: 16, paddingBottom: 40 },
    // Invite code section
    inviteCardPadding: { padding: 16 },
    inviteCodeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      marginBottom: 8,
    },
    inviteCode: {
      fontSize: 22,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: 3,
      writingDirection: 'ltr',
      textAlign: 'center',
    },
    copyButton: { margin: 0, backgroundColor: colors.primarySurface, borderRadius: 10 },
    countdownText: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: 12,
    },
    inviteActions: { gap: 8 },
    // Member row
    memberRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 14,
      gap: 12,
    },
    memberNameWrapper: {
      flex: 1,
    },
    memberName: {
      fontSize: 15,
      color: colors.textPrimary,
      alignSelf: 'flex-start',
    },
    adminBadge: {
      backgroundColor: colors.primarySurface,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    adminBadgeText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
    },
    // Loading state
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
    message: { fontSize: 16, lineHeight: 24, color: colors.textSecondary, textAlign: 'center' },
    sheetField: { marginBottom: 12 },
  });
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function FamilyManageScreen() {
  const router = useRouter();
  const colors = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t } = useTranslation();

  const { created } = useLocalSearchParams<{ created?: string }>();
  const family = useFamilyStore((s) => s.family);
  const currentUser = useAuthStore((s) => s.currentUser);
  const familyId = useSettingsStore((s) => s.familyId);
  const setFamilyId = useSettingsStore((s) => s.setFamilyId);
  const loadError = useFamilyStore((s) => s.error);
  const offline = useUIStore((s) => s.offlineMode);

  const isAdmin = family?.adminId === currentUser?.uid;

  // Invite code countdown
  const [now, setNow] = useState(() => Date.now());
  const timeLeft = family?.inviteCode ? inviteTimeLeft(family.inviteCodeExpiresAt, now) : null;
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Rename sheet
  const [showRenameSheet, setShowRenameSheet] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [isSavingRename, setIsSavingRename] = useState(false);

  // Action loading
  const [isLeaving, setIsLeaving] = useState(false);
  const [removingUid, setRemovingUid] = useState<string | null>(null);

  // Show "Family created!" toast on first open
  useEffect(() => {
    if (created === '1') showToast(t('toasts.familyCreated'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), COUNTDOWN_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  // ---------------------------------------------------------------------------
  // Invite code handlers
  // ---------------------------------------------------------------------------

  async function handleCopyCode() {
    if (!family) return;
    const code = formatInviteCode(family.inviteCode);
    // When copying fails, show the code itself so it can still be read
    if (await copyText(code)) showToast(t('toasts.inviteCopied'));
    else showToast(code, 'info');
  }

  async function handleSendInvite() {
    if (!family) return;
    const message = t('family.manageScreen.inviteMessage', { url: SITE_URL, code: formatInviteCode(family.inviteCode) });
    try {
      await Share.share({ message });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return; // closed the share sheet
      if (await copyText(message)) showToast(t('toasts.inviteMessageCopied'));
      else showToast(formatInviteCode(family.inviteCode), 'info');
    }
  }

  async function handleRegenerate() {
    if (!family || isRegenerating) return;
    setIsRegenerating(true);
    try {
      await generateInviteCode(family.id);
      setNow(Date.now());
    } catch {
      Alert.alert(t('common.error'), t('family.errors.generateFailed'));
    } finally {
      setIsRegenerating(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Rename handlers
  // ---------------------------------------------------------------------------

  function openRenameSheet() {
    if (!family) return;
    setRenameValue(family.name);
    setShowRenameSheet(true);
  }

  async function handleSaveRename() {
    if (!family || !renameValue.trim() || isSavingRename) return;
    if (renameValue.trim() === family.name) { setShowRenameSheet(false); return; }
    setIsSavingRename(true);
    try {
      await renameFamily(family.id, renameValue.trim());
      setShowRenameSheet(false);
    } catch {
      Alert.alert(t('common.error'), t('family.errors.renameFailed'));
    } finally {
      setIsSavingRename(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Transfer admin handler
  // ---------------------------------------------------------------------------

  function handleTransferAdmin() {
    if (!family) return;
    const candidates = family.memberList.filter((m) => m.userId !== currentUser?.uid);
    if (candidates.length === 0) return;

    const buttons = candidates.map((m) => ({
      text: m.displayName,
      onPress: async () => {
        try {
          await transferAdmin(family.id, m.userId);
        } catch {
          Alert.alert(t('common.error'), t('family.errors.transferAdminFailed'));
        }
      },
    }));

    Alert.alert(
      t('family.manageScreen.transferAdminTitle'),
      t('family.manageScreen.transferAdminMessage'),
      [...buttons, { text: t('common.cancel'), style: 'cancel' as const }]
    );
  }

  // ---------------------------------------------------------------------------
  // Remove member handler
  // ---------------------------------------------------------------------------

  function handleRemoveMember(member: FamilyMember) {
    if (!family) return;
    Alert.alert(
      t('family.manageScreen.removeConfirmTitle', { name: member.displayName }),
      t('family.manageScreen.removeConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('family.manageScreen.removeConfirmAction'),
          style: 'destructive',
          onPress: async () => {
            setRemovingUid(member.userId);
            try {
              await unshareItemsFromFamily(member.userId, family.id);
              await removeMember(family.id, member.userId);
            } catch {
              Alert.alert(t('common.error'), t('family.errors.removeFailed'));
            } finally {
              setRemovingUid(null);
            }
          },
        },
      ]
    );
  }

  // ---------------------------------------------------------------------------
  // Leave family handler
  // ---------------------------------------------------------------------------

  function handleLeave() {
    if (!family || !currentUser) return;
    Alert.alert(
      t('family.manageScreen.leaveConfirmTitle', { name: family.name }),
      t('family.manageScreen.leaveConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('family.manageScreen.leaveConfirmAction'),
          style: 'destructive',
          onPress: async () => {
            setIsLeaving(true);
            try {
              await leaveFamily(family.id, currentUser.uid);
              useFamilyStore.getState().setFamily(null);
              setFamilyId(null);
              router.replace('/(tabs)');
            } catch {
              Alert.alert(t('common.error'), t('family.errors.leaveFailed'));
              setIsLeaving(false);
            }
          },
        },
      ]
    );
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  // familyId is known before the family itself arrives. Leaving clears both just before the screen closes.
  const isLoading = isLeaving || (!!familyId && !loadError && !offline);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title={family?.name ?? t('family.sectionLabel')} onBack={() => exitScreen('/(tabs)/more')} />

      {!family ? (
        <View style={styles.centered}>
          {isLoading
            ? <ActivityIndicator color={colors.primary} size="large" />
            : <Text style={styles.message}>{t(familyId ? 'family.errors.loadFailed' : 'family.notFound')}</Text>}
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

          {/* Invite code — admin only */}
          {isAdmin && (
            <>
              <SectionTitle>{t('family.manageScreen.inviteSection')}</SectionTitle>
              <SettingsCard style={styles.inviteCardPadding}>
                {timeLeft ? (
                  <>
                    <View style={styles.inviteCodeRow}>
                      <Text style={styles.inviteCode}>{formatInviteCode(family.inviteCode)}</Text>
                      <IconButton
                        icon="copy-outline"
                        label={t('family.manageScreen.copyCode')}
                        size={20}
                        color={colors.primary}
                        onPress={handleCopyCode}
                        style={styles.copyButton}
                      />
                    </View>
                    <Text style={styles.countdownText}>
                      {timeLeft.hours > 0
                        ? t('family.manageScreen.inviteExpires', { time: `${timeLeft.hours}:${String(timeLeft.minutes).padStart(2, '0')}` })
                        : t('family.manageScreen.inviteExpiresMinutes', { count: timeLeft.minutes })}
                    </Text>
                    <View style={styles.inviteActions}>
                      <PrimaryButton icon="share-outline" label={t('family.manageScreen.inviteSend')} onPress={handleSendInvite} />
                      <PrimaryButton
                        variant="outline"
                        label={t('family.manageScreen.inviteRegenerate')}
                        onPress={handleRegenerate}
                        loading={isRegenerating}
                      />
                    </View>
                  </>
                ) : (
                  <PrimaryButton
                    label={t('family.manageScreen.inviteGenerateNew')}
                    onPress={handleRegenerate}
                    loading={isRegenerating}
                  />
                )}
              </SettingsCard>
            </>
          )}

          <SectionTitle>{t('family.manageScreen.membersSection')}</SectionTitle>
          <SettingsCard>
            {family.memberList.map((member: FamilyMember, index: number) => {
              const isCurrentUser = member.userId === currentUser?.uid;
              const isMemberAdmin = member.role === FamilyRole.ADMIN;
              const showAdminActions = isAdmin && !isCurrentUser && !isMemberAdmin;

              return (
                <View key={member.userId}>
                  {index > 0 && <RowSeparator />}
                  <View style={styles.memberRow}>
                    <Avatar
                      photoURL={member.photoURL}
                      name={member.displayName}
                      uid={member.userId}
                      size={36}
                    />
                    <View style={styles.memberNameWrapper}>
                      <Text style={styles.memberName} numberOfLines={1}>
                        {member.displayName}
                      </Text>
                    </View>
                    {isMemberAdmin && (
                      <View style={styles.adminBadge}>
                        <Text style={styles.adminBadgeText}>
                          {t('family.manageScreen.adminBadge')}
                        </Text>
                      </View>
                    )}
                    {showAdminActions && (
                      <IconButton
                        icon="person-remove-outline"
                        label={t('family.manageScreen.removeMember', { name: member.displayName })}
                        size={18}
                        color={colors.danger}
                        onPress={() => handleRemoveMember(member)}
                        loading={removingUid === member.userId}
                      />
                    )}
                  </View>
                </View>
              );
            })}
          </SettingsCard>

          {isAdmin && (
            <>
              <SectionTitle>{t('family.manageScreen.actionsSection')}</SectionTitle>
              <SettingsCard>
                <SettingsRow icon="create-outline" label={t('family.manageScreen.renameButton')} onPress={openRenameSheet} />
                {family.memberList.length > 1 && (
                  <>
                    <RowSeparator />
                    <SettingsRow icon="shield-outline" label={t('family.manageScreen.transferAdminButton')} onPress={handleTransferAdmin} />
                  </>
                )}
              </SettingsCard>
            </>
          )}

          <SettingsCard>
            <DangerRow icon="exit-outline" label={t('family.manageScreen.leaveButton')} onPress={handleLeave} loading={isLeaving} />
          </SettingsCard>
        </ScrollView>
      )}

      <BottomSheet visible={showRenameSheet} title={t('family.manageScreen.renameButton')} onClose={() => setShowRenameSheet(false)}>
        <FormField
          style={styles.sheetField}
          label={t('family.createScreen.namePlaceholder')}
          value={renameValue}
          onChangeText={setRenameValue}
          placeholder={t('family.createScreen.namePlaceholder')}
          maxLength={40}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={handleSaveRename}
        />
        <PrimaryButton
          label={t('more.editName.save')}
          onPress={handleSaveRename}
          disabled={!renameValue.trim()}
          loading={isSavingRename}
        />
      </BottomSheet>
    </SafeAreaView>
  );
}
