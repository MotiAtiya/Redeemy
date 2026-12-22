import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { normalizeTimestampOrNow } from '@/lib/dateUtils';
import { formatDate } from '@/lib/formatDate';
import { textStart } from '@/lib/textStart';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

interface Props {
  item: { createdAt: unknown; familyId?: string | null; listId?: string; createdBy?: string; createdByName?: string };
  canDelete: boolean;
}

/** When the item was added, by whom in the family or shared list, and why "Delete" may be missing. */
export function DetailAddedFooter({ item, canDelete }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const currentUid = useAuthStore((s) => s.currentUser?.uid);
  const date = formatDate(normalizeTimestampOrNow(item.createdAt), dateFormat);
  const byOther = (!!item.familyId || !!item.listId) && !!item.createdByName && item.createdBy !== currentUid;
  const text = [styles.text, { color: colors.textSecondary }];
  return (
    <View style={styles.container}>
      <Text style={text}>
        {byOther ? t('detail.addedBy', { name: item.createdByName, date }) : t('detail.added', { date })}
      </Text>
      {!canDelete && <Text style={text}>{t(item.listId ? 'detail.deleteLimitedList' : 'detail.deleteLimited')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 4, paddingHorizontal: 4 },
  text: { fontSize: 13, lineHeight: 18, ...textStart },
});
