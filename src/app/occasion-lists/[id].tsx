import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '@/components/redeemy/Avatar';
import { BottomSheet } from '@/components/redeemy/BottomSheet';
import { ChoiceChips } from '@/components/redeemy/ChoiceChips';
import { FormField } from '@/components/redeemy/FormField';
import { FieldLabel } from '@/components/redeemy/FormStep';
import { IconButton } from '@/components/redeemy/IconButton';
import { ListColorPicker, ListDot } from '@/components/redeemy/ListColorPicker';
import { NotFoundScreen } from '@/components/redeemy/NotFoundScreen';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { DangerRow, RowSeparator, SectionTitle, SettingsCard, SettingsRow } from '@/components/redeemy/SettingsList';
import { OCCASION_TYPE_ICONS } from '@/constants/occasionTypeIcons';
import type { AppColors } from '@/constants/colors';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { deleteOccasion } from '@/lib/firestoreOccasions';
import {
  ensureListInvite,
  leaveOccasionList,
  removeListMember,
  setListReminderLevel,
  updateOccasionList,
} from '@/lib/firestoreOccasionLists';
import { formatDate } from '@/lib/formatDate';
import { getNextOccasionDate } from '@/lib/hebrewDate';
import { blockedOffline } from '@/lib/itemDialogs';
import { getOccasionTitle } from '@/lib/occasionTitle';
import { findDuplicates, LIST_NAME_MAX, listInviteUrl, reminderLevelOf } from '@/lib/occasionLists';
import { openLink } from '@/lib/openLink';
import { copyText, shareMessage, whatsAppUrl } from '@/lib/shareText';
import { textStart } from '@/lib/textStart';
import { useAuthStore } from '@/stores/authStore';
import { useOccasionList, useOccasionListsStore } from '@/stores/occasionListsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { showToast } from '@/stores/toastStore';
import { useUIStore } from '@/stores/uiStore';
import type { ListMember, ListReminderLevel } from '@/types/occasionListTypes';
import type { Occasion } from '@/types/occasionTypes';

const LEVELS: ListReminderLevel[] = ['all', 'day', 'none'];

/** One shared list: inviting, who is in it, one's own reminders for it, and leaving. */
export default function OccasionListScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const colors = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { id, joined } = useLocalSearchParams<{ id: string; joined?: string }>();

  const user = useAuthStore((s) => s.currentUser);
  const list = useOccasionList(id);
  const listsLoaded = useOccasionListsStore((s) => s.loaded);
  const occasions = useOccasionsStore((s) => s.occasions);
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const offline = useUIStore((s) => s.offlineMode);

  const listOccasions = useMemo(() => occasions.filter((o) => o.listId === id), [occasions, id]);
  const isAdmin = !!list && list.adminId === user?.uid;
  const myLevel = reminderLevelOf(list?.members, user?.uid ?? '');

  // The invite link: made (or renewed) as the screen opens, once the list's
  // occasions are in (the invite tells how many there are)
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [inviteFailed, setInviteFailed] = useState(false);
  const hasList = !!list;
  const occasionsIn = useOccasionListsStore((s) => !!s.answered[id]);
  useEffect(() => {
    if (!hasList || !occasionsIn || !user || offline || inviteCode) return;
    let cancelled = false;
    const current = useOccasionListsStore.getState().lists.find((l) => l.id === id);
    if (!current) return;
    setInviteFailed(false);
    ensureListInvite(current, user, useOccasionsStore.getState().occasions)
      .then((code) => { if (!cancelled) setInviteCode(code); })
      .catch((error) => {
        console.error('Preparing the list invite failed:', error);
        if (!cancelled) setInviteFailed(true);
      });
    return () => { cancelled = true; };
  }, [hasList, occasionsIn, user, offline, inviteCode, id]);

  // Right after joining: what was already in one's own occasions
  const [showJoined, setShowJoined] = useState(joined === '1');
  const duplicates = useMemo(() => {
    if (!showJoined || !user) return [];
    const mine = occasions.filter((o) => !o.listId && o.userId === user.uid && !o.id.startsWith('temp-'));
    return findDuplicates(listOccasions, mine);
  }, [showJoined, user, occasions, listOccasions]);
  // Nothing is deleted unless chosen, pair by pair
  const [keepShared, setKeepShared] = useState<Set<string>>(() => new Set());
  const [cleaning, setCleaning] = useState(false);
  const toDelete = duplicates.filter((pair) => keepShared.has(pair.mine.id));

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [removingUid, setRemovingUid] = useState<string | null>(null);

  if (!list) {
    if (leaving || !listsLoaded) {
      return (
        <SafeAreaView style={styles.safe} edges={['top']}>
          <ScreenHeader title="" onBack={() => exitScreen('/occasion-lists')} />
          <View style={styles.centered}><ActivityIndicator color={colors.primary} size="large" /></View>
        </SafeAreaView>
      );
    }
    return <NotFoundScreen message={t('occasionLists.notFound')} fallback="/occasion-lists" />;
  }

  const message = inviteCode ? t('occasionLists.invite.message', { name: list.name, url: listInviteUrl(inviteCode) }) : '';

  async function handleCopy() {
    if (!inviteCode) return;
    const url = listInviteUrl(inviteCode);
    if (await copyText(url)) showToast(t('toasts.inviteLinkCopied'));
    else showToast(url, 'info');
  }

  async function handleShare() {
    if (!inviteCode) return;
    const result = await shareMessage(message);
    if (result === 'copied') showToast(t('toasts.inviteLinkCopied'));
    else if (result === 'failed') showToast(listInviteUrl(inviteCode), 'info');
  }

  async function handleLevel(level: ListReminderLevel) {
    if (!user || !list || level === myLevel || blockedOffline()) return;
    try {
      await setListReminderLevel(list.id, user.uid, level);
    } catch (error) {
      console.error('Saving the list reminders failed:', error);
      Alert.alert(t('common.error'), t('occasionLists.reminders.failed'));
    }
  }

  function handleRemove(member: ListMember) {
    if (!list) return;
    Alert.alert(t('occasionLists.remove'), t('occasionLists.removeConfirm', { name: member.displayName }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('occasionLists.remove'),
        style: 'destructive',
        onPress: async () => {
          if (blockedOffline()) return;
          setRemovingUid(member.userId);
          try {
            await removeListMember(list.id, member.userId);
          } catch (error) {
            console.error('Removing a list member failed:', error);
            Alert.alert(t('common.error'), t('occasionLists.removeFailed'));
          } finally {
            setRemovingUid(null);
          }
        },
      },
    ]);
  }

  function openEdit() {
    if (!list) return;
    setEditName(list.name);
    setEditColor(list.color);
    setEditing(true);
  }

  async function handleSaveEdit() {
    if (!list || !editName.trim() || savingEdit || blockedOffline()) return;
    setSavingEdit(true);
    try {
      await updateOccasionList(list.id, { name: editName, color: editColor });
      setEditing(false);
    } catch (error) {
      console.error('Saving the list failed:', error);
      Alert.alert(t('common.error'), t('occasionLists.edit.failed'));
    } finally {
      setSavingEdit(false);
    }
  }

  function handleLeave() {
    if (!list || !user) return;
    const last = list.memberIds.length <= 1;
    Alert.alert(
      t('occasionLists.leave.title'),
      t(last ? 'occasionLists.leave.lastMessage' : 'occasionLists.leave.message', { name: list.name }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('occasionLists.leave.button'),
          style: 'destructive',
          onPress: async () => {
            if (blockedOffline()) return;
            setLeaving(true);
            try {
              await leaveOccasionList(list, user.uid);
              showToast(t('toasts.listLeft'));
              router.replace('/(tabs)/occasions');
            } catch (error) {
              console.error('Leaving the list failed:', error);
              setLeaving(false);
              Alert.alert(t('common.error'), t('occasionLists.leave.failed'));
            }
          },
        },
      ],
    );
  }

  async function handleDuplicatesDone() {
    if (toDelete.length === 0) { setShowJoined(false); return; }
    if (blockedOffline()) return;
    setCleaning(true);
    const store = useOccasionsStore.getState();
    const results = await Promise.allSettled(toDelete.map(async ({ mine }) => {
      await deleteOccasion(mine.id);
      store.removeOccasion(mine.id);
    }));
    setCleaning(false);
    if (results.some((r) => r.status === 'rejected')) {
      Alert.alert(t('common.error'), t('occasionLists.duplicates.failed'));
      return;
    }
    setShowJoined(false);
  }

  function toggleKeepShared(mineId: string) {
    setKeepShared((current) => {
      const next = new Set(current);
      if (next.has(mineId)) next.delete(mineId);
      else next.add(mineId);
      return next;
    });
  }

  const occasionLine = (o: Occasion) => `${getOccasionTitle(o, t)} · ${formatDate(getNextOccasionDate(o), dateFormat)}`;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title={list.name} onBack={() => exitScreen('/occasion-lists')} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <ListDot color={list.color} size={14} />
          <Text style={styles.heroText}>
            {[
              t('occasionLists.eventCount', { count: listOccasions.length }),
              t('occasionLists.memberCount', { count: list.memberIds.length }),
            ].join(' · ')}
          </Text>
        </View>

        {showJoined && (
          <View style={[styles.banner, { backgroundColor: colors.primarySurface }]}>
            <View style={styles.bannerHead}>
              <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
              <Text style={styles.bannerTitle}>{t('occasionLists.joined.title')}</Text>
            </View>
            <Text style={styles.bannerBody}>{t('occasionLists.joined.body', { name: list.name })}</Text>

            {duplicates.length > 0 && (
              <View style={styles.duplicates}>
                <Text style={styles.bannerTitle}>{t('occasionLists.duplicates.title', { count: duplicates.length })}</Text>
                <Text style={styles.bannerBody}>{t('occasionLists.duplicates.body')}</Text>
                {duplicates.map(({ mine, shared }) => (
                  <View key={mine.id} style={styles.pair}>
                    <View style={styles.pairRow}>
                      <Ionicons name={OCCASION_TYPE_ICONS[mine.type]} size={18} color={colors.textSecondary} />
                      <Text style={styles.pairText} numberOfLines={2}>
                        {`${t('occasionLists.duplicates.mine')}: ${occasionLine(mine)}`}
                      </Text>
                    </View>
                    <View style={styles.pairRow}>
                      <ListDot color={list.color} size={10} />
                      <Text style={styles.pairText} numberOfLines={2}>
                        {`${t('occasionLists.duplicates.shared')}: ${occasionLine(shared)}`}
                      </Text>
                    </View>
                    <ChoiceChips
                      label={getOccasionTitle(mine, t)}
                      options={[
                        { value: 'both', label: t('occasionLists.duplicates.keepBoth') },
                        { value: 'shared', label: t('occasionLists.duplicates.keepShared') },
                      ]}
                      selected={keepShared.has(mine.id) ? 'shared' : 'both'}
                      onSelect={(value) => { if ((value === 'shared') !== keepShared.has(mine.id)) toggleKeepShared(mine.id); }}
                    />
                  </View>
                ))}
              </View>
            )}

            <PrimaryButton
              label={toDelete.length > 0
                ? t('occasionLists.duplicates.deleteDone', { count: toDelete.length })
                : t('occasionLists.duplicates.done')}
              onPress={handleDuplicatesDone}
              loading={cleaning}
            />
          </View>
        )}

        <SectionTitle>{t('occasionLists.invite.title')}</SectionTitle>
        <SettingsCard style={styles.invite}>
          {inviteCode ? (
            <>
              <View style={styles.linkRow}>
                <Text style={styles.link} numberOfLines={1} selectable>{listInviteUrl(inviteCode)}</Text>
                <IconButton
                  icon="copy-outline"
                  label={t('occasionLists.invite.copy')}
                  size={20}
                  color={colors.primary}
                  onPress={handleCopy}
                  style={styles.copyButton}
                />
              </View>
              <PrimaryButton icon="logo-whatsapp" label={t('occasionLists.invite.whatsapp')} onPress={() => void openLink(whatsAppUrl(message))} />
              <PrimaryButton variant="outline" icon="share-outline" label={t('occasionLists.invite.share')} onPress={handleShare} />
              <Text style={styles.note}>{t('occasionLists.invite.note')}</Text>
            </>
          ) : inviteFailed || offline ? (
            <>
              <Text style={styles.note}>{t('occasionLists.invite.failed')}</Text>
              <PrimaryButton variant="outline" label={t('loadError.retry')} onPress={() => { setInviteFailed(false); setInviteCode(null); }} disabled={offline} />
            </>
          ) : (
            <ActivityIndicator color={colors.primary} />
          )}
        </SettingsCard>

        <SectionTitle>{t('occasionLists.members')}</SectionTitle>
        <SettingsCard>
          {list.memberList.map((member, index) => {
            const isMe = member.userId === user?.uid;
            return (
              <View key={member.userId}>
                {index > 0 && <RowSeparator />}
                <View style={styles.memberRow}>
                  <Avatar photoURL={member.photoURL} name={member.displayName} uid={member.userId} size={36} />
                  <View style={styles.memberName}>
                    <Text style={styles.memberText} numberOfLines={1}>
                      {isMe ? `${member.displayName} (${t('occasionLists.me')})` : member.displayName}
                    </Text>
                  </View>
                  {member.isAdmin && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{t('occasionLists.admin')}</Text>
                    </View>
                  )}
                  {isAdmin && !isMe && (
                    <IconButton
                      icon="person-remove-outline"
                      label={`${t('occasionLists.remove')}: ${member.displayName}`}
                      size={18}
                      color={colors.danger}
                      onPress={() => handleRemove(member)}
                      loading={removingUid === member.userId}
                    />
                  )}
                </View>
              </View>
            );
          })}
        </SettingsCard>

        <SectionTitle>{t('occasionLists.reminders.title')}</SectionTitle>
        <View style={styles.reminders}>
          <ChoiceChips
            label={t('occasionLists.reminders.title')}
            options={LEVELS.map((level) => ({ value: level, label: t(`occasionLists.reminders.${level}`) }))}
            selected={myLevel}
            onSelect={handleLevel}
          />
          <Text style={styles.note}>
            {`${t(`occasionLists.reminders.${myLevel}Note`)} ${t('occasionLists.reminders.onlyYou')}`}
          </Text>
        </View>

        {isAdmin && (
          <SettingsCard>
            <SettingsRow icon="create-outline" label={t('occasionLists.edit.row')} onPress={openEdit} />
          </SettingsCard>
        )}

        <SettingsCard>
          <DangerRow icon="exit-outline" label={t('occasionLists.leave.row')} onPress={handleLeave} loading={leaving} />
        </SettingsCard>
      </ScrollView>

      <BottomSheet visible={editing} title={t('occasionLists.edit.title')} onClose={() => setEditing(false)}>
        <View style={styles.sheet}>
          <FormField
            label={t('occasionLists.create.nameLabel')}
            value={editName}
            onChangeText={setEditName}
            placeholder={t('occasionLists.create.namePlaceholder')}
            maxLength={LIST_NAME_MAX}
            autoCapitalize="words"
            returnKeyType="done"
          />
          <FieldLabel>{t('occasionLists.create.color')}</FieldLabel>
          <ListColorPicker value={editColor} onChange={setEditColor} />
          <PrimaryButton
            label={t('occasionLists.edit.save')}
            onPress={handleSaveEdit}
            disabled={!editName.trim()}
            loading={savingEdit}
          />
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    content: { paddingHorizontal: 16, paddingBottom: 40 },
    hero: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4, paddingBottom: 8 },
    heroText: { fontSize: 15, color: colors.textSecondary },
    banner: { borderRadius: 16, padding: 16, gap: 10, marginTop: 8, marginBottom: 8 },
    bannerHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    bannerTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, ...textStart },
    bannerBody: { fontSize: 14, lineHeight: 20, color: colors.textPrimary, ...textStart },
    duplicates: { gap: 10, marginTop: 6 },
    pair: { gap: 6, padding: 12, borderRadius: 12, backgroundColor: colors.surface },
    pairRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    pairText: { flex: 1, fontSize: 14, color: colors.textPrimary, ...textStart },
    invite: { padding: 16, gap: 10 },
    linkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    link: { flex: 1, fontSize: 15, color: colors.textPrimary, writingDirection: 'ltr', textAlign: 'center' },
    copyButton: { margin: 0, backgroundColor: colors.primarySurface, borderRadius: 10 },
    note: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, ...textStart },
    memberRow: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
    memberName: { flex: 1 },
    memberText: { fontSize: 15, color: colors.textPrimary, alignSelf: 'flex-start' },
    badge: { backgroundColor: colors.primarySurface, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
    badgeText: { fontSize: 12, fontWeight: '600', color: colors.primary },
    reminders: { gap: 8, marginBottom: 16 },
    sheet: { gap: 12 },
  });
}
