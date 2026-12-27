import { memo, useState } from 'react';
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
  /** With a mouse on a wide window: the row opens the item, its other actions show while the pointer is over it. */
  hoverActions?: boolean;
}

/**
 * One date on the home screen: the day on a block coloured by how soon it is,
 * what happens, and the amount. When there is more than opening the item, a tap
 * shows the actions; otherwise it opens the item. With a mouse on a wide window
 * the row always opens the item, and the other actions wait at its end.
 */
/** Lets a name take its own direction: "Disney+" in a Hebrew line, not "+Disney". */
const isolate = (text: string) => `\u2068${text}\u2069`;

export const HomeRow = memo(function HomeRow({ entry, view, expanded, dimmed, onToggle, hoverActions = false }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const { color, bgColor } = toneColors(entry.tone, colors);
  const hasMore = view.actions.length > 1 && !hoverActions;
  const quiet = entry.tone === 'neutral';
  const [hovered, setHovered] = useState(false);
  // Shown for the keyboard too: Tab onto an action and the actions appear
  const [focused, setFocused] = useState(false);
  const extra = hoverActions ? view.actions.slice(1) : [];

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: expanded || hovered ? colors.border : colors.separator, opacity: dimmed ? 0.4 : 1 },
      ]}
      onPointerEnter={hoverActions ? () => setHovered(true) : undefined}
      onPointerLeave={hoverActions ? () => setHovered(false) : undefined}
    >
      <View style={styles.line}>
        <TouchableOpacity
          style={[styles.row, styles.fill]}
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
        {extra.length > 0 && (
          <View
            style={[styles.hoverActions, { backgroundColor: colors.surface, opacity: hovered || focused ? 1 : 0 }]}
            pointerEvents={hovered || focused ? 'auto' : 'none'}
          >
            {extra.map((action) => (
              <TouchableOpacity
                key={action.key}
                style={[styles.hoverAction, { backgroundColor: colors.primarySurface }]}
                onPress={action.onPress}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                accessibilityRole="button"
                accessibilityLabel={`${action.label}: ${view.title}`}
              >
                <Ionicons name={action.icon} size={15} color={colors.primary} />
                <Text style={[styles.actionLabel, { color: colors.primary }]}>{action.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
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
  line: { flexDirection: 'row', alignItems: 'center', position: 'relative' },
  fill: { flex: 1, minWidth: 0 },
  // Over the end of the row (the amount and the arrow) while the pointer is on it
  hoverActions: {
    position: 'absolute', top: 0, bottom: 0, end: 0,
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingStart: 16, paddingEnd: 12,
  },
  hoverAction: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 18 },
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
