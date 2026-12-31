import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/redeemy/Avatar';
import { TicketLoader } from '@/components/redeemy/brand/TicketLoader';
import { ReminderAsk } from '@/components/redeemy/quickAdd/ReminderAsk';
import { ReminderTicket } from '@/components/redeemy/quickAdd/ReminderTicket';
import { StepLayout } from '@/components/redeemy/quickAdd/StepLayout';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useReminderPermission } from '@/hooks/useReminderPermission';
import { reminderLevelOf } from '@/lib/occasionLists';
import type { ReminderItems } from '@/lib/reminders/computeReminders';
import { getReminderSettings } from '@/lib/reminders/reminderSettings';
import { upcomingReminders } from '@/lib/reminders/upcoming';
import { useAuthStore } from '@/stores/authStore';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useFamilyStore } from '@/stores/familyStore';
import { useOccasionListsStore } from '@/stores/occasionListsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { FamilyRole } from '@/types/familyTypes';

/** Right after joining: whose family it is, who is in it, and the nearest reminder that is now the user's too. */
export function JoinedFamily({ onFinish }: { onFinish: () => void }) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const reminders = useReminderPermission();
  const uid = useAuthStore((s) => s.currentUser?.uid);
  const family = useFamilyStore((s) => s.family);
  const credits = useCreditsStore((s) => s.credits);
  const documents = useDocumentsStore((s) => s.documents);
  const subscriptions = useSubscriptionsStore((s) => s.subscriptions);
  const occasions = useOccasionsStore((s) => s.occasions);
  const warranties = useWarrantiesStore((s) => s.warranties);
  const lists = useOccasionListsStore((s) => s.lists);

  const items = useMemo<ReminderItems>(
    () => ({
      credits, documents, subscriptions, occasions, warranties,
      occasionListLevels: uid ? Object.fromEntries(lists.map((list) => [list.id, reminderLevelOf(list.members, uid)])) : {},
    }),
    [credits, documents, subscriptions, occasions, warranties, lists, uid],
  );
  const [first] = useMemo(() => upcomingReminders(items, getReminderSettings(), { evenIfOff: true }), [items]);

  return (
    <StepLayout
      title={family ? t('family.joined.title', { name: family.name }) : t('family.joined.titleLoading')}
      subtitle={t('family.joined.subtitle')}
      footer={<ReminderAsk reminders={reminders} onDone={onFinish} doneLabel={t('quickAdd.done.enter')} />}
    >
      {family ? (
        <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
          {family.memberList.map((member, index) => {
            const role = member.userId === uid ? t('family.joined.you')
              : member.role === FamilyRole.ADMIN ? t('family.manageScreen.adminBadge') : '';
            return (
              <View key={member.userId} style={[styles.row, index > 0 && { borderTopWidth: 1, borderTopColor: colors.separator }]}>
                <Avatar name={member.displayName} photoURL={member.photoURL} uid={member.userId} size={36} />
                <View style={styles.fill}>
                  <Text style={[styles.name, { color: colors.textPrimary }]}>{member.displayName}</Text>
                </View>
                {!!role && <Text style={[styles.role, { color: colors.textSecondary }]}>{role}</Text>}
              </View>
            );
          })}
        </View>
      ) : (
        <View style={styles.loading}><TicketLoader /></View>
      )}
      {family && first && <ReminderTicket kicker={t('quickAdd.ticket.next')} reminder={first} items={items} />}
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  list: { marginTop: 18, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8 },
  name: { fontSize: 16, fontWeight: '600', alignSelf: 'flex-start' },
  role: { fontSize: 13 },
  loading: { paddingVertical: 48, alignItems: 'center' },
});
