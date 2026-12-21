import { memo } from 'react';
import { I18nManager, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { HomeEntry } from '@/lib/homeTimeline';
import { toneColors } from '@/lib/urgency';
import type { HomeEntryView } from './useHomeEntry';

interface Props {
  entry: HomeEntry;
  view: HomeEntryView;
  expanded: boolean;
  /** Another day is picked in the strip. */
  dimmed: boolean;
  onToggle: () => void;
}

/**
 * One date on the home screen: the day on a block coloured by how soon it is,
 * what happens, and the amount. When there is more than opening the item, a tap
 * shows the actions; otherwise it opens the item.
 */
/** Lets a name take its own direction: "Disney+" in a Hebrew line, not "+Disney". */
const isolate = (text: string) => `\u2068${text}\u2069`;

export const HomeRow = memo(function HomeRow({ entry, view, expanded, dimmed, onToggle }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const { color, bgColor } = toneColors(entry.tone, colors);
  const hasMore = view.actions.length > 1;
  const quiet = entry.tone === 'neutral';

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: expanded ? colors.border : colors.separator, opacity: dimmed ? 0.4 : 1 },
      ]}
    >
      <TouchableOpacity
        style={styles.row}
        onPress={hasMore ? onToggle : view.actions[0].onPress}
        accessibilityRole="button"
        accessibilityLabel={`${view.title}, ${view.detail}${view.amount ? `, ${view.amount}` : ''}`}
        aria-expanded={hasMore ? expanded : undefined}
      >
        <View style={[styles.dateBlock, { backgroundColor: quiet ? colors.neutralSurface : bgColor }]}>
          <Text style={[styles.dateDay, { color: quiet ? colors.textPrimary : color }]}>{entry.date.getDate()}</Text>
          <Text style={[styles.dateMonth, { color: quiet ? colors.textSecondary : color }]}>
            {t(`home.monthShort.${entry.date.getMonth()}`)}
          </Text>
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>{isolate(view.title)}</Text>
          <View style={styles.detailRow}>
            <Ionicons name={view.icon} size={13} color={colors.textSecondary} />
            <Text style={[styles.detail, { color: quiet ? colors.textSecondary : color }]} numberOfLines={1}>{view.detail}</Text>
          </View>
        </View>
        {!!view.amount && <Text style={[styles.amount, { color: colors.textPrimary }]}>{view.amount}</Text>}
        <Ionicons
          name={hasMore ? (expanded ? 'chevron-up' : 'chevron-down') : I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
          size={16}
          color={colors.iconInactive}
          style={styles.chevron}
        />
      </TouchableOpacity>
      {expanded && hasMore && (
        <View style={[styles.actions, { borderTopColor: colors.separator }]}>
          {view.actions.map((action) => (
            <TouchableOpacity
              key={action.key}
              style={[styles.action, { backgroundColor: colors.primarySurface }]}
              onPress={action.onPress}
              accessibilityRole="button"
              accessibilityLabel={action.label}
            >
              <Ionicons name={action.icon} size={16} color={colors.primary} />
              <Text style={[styles.actionLabel, { color: colors.primary }]}>{action.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginBottom: 8, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, minHeight: 64 },
  dateBlock: { width: 46, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dateDay: { fontSize: 19, fontWeight: '700', lineHeight: 22, fontVariant: ['tabular-nums'] },
  dateMonth: { fontSize: 11, fontWeight: '600' },
  text: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontWeight: '600', alignSelf: 'flex-start' },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', maxWidth: '100%' },
  detail: { fontSize: 13, flexShrink: 1 },
  amount: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  chevron: { marginStart: -4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22 },
  actionLabel: { fontSize: 14, fontWeight: '600' },
});
