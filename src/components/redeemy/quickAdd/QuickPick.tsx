import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { QUICK_SECTIONS, quickExisting, quickIcon, type QuickItem } from '@/lib/quickStart';
import { isolate, textStart } from '@/lib/textStart';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { PrimaryButton } from '../PrimaryButton';
import { StepLayout } from './StepLayout';
import { useQuickNames } from './useQuickNames';

interface Props {
  firstTime: boolean;
  picked: string[];
  onToggle: (item: QuickItem) => void;
  onContinue: () => void;
  onLeave: () => void;
  /** First time only: straight into the app. */
  onSkip: () => void;
}

/** "What do you already have?": the items to tick. Someone who uses the app already sees what they keep. */
export function QuickPick({ firstTime, picked, onToggle, onContinue, onLeave, onSkip }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const { itemName } = useQuickNames();
  const documents = useDocumentsStore((s) => s.documents);
  const subscriptions = useSubscriptionsStore((s) => s.subscriptions);
  const when = firstTime ? 'new' : 'again';

  function tile(item: QuickItem) {
    const on = picked.includes(item.id);
    const name = itemName(item);
    const has = quickExisting(item, { documents, subscriptions });
    const note = Array.isArray(has) && has.length > 0 ? t('quickAdd.pick.has', { names: has.join(', ') }) : null;
    return (
      <View key={item.id} style={styles.cell}>
        <TouchableOpacity
          style={[
            styles.tile,
            { backgroundColor: on ? colors.primarySurface : colors.surface, borderColor: on ? colors.primary : colors.border },
            on && styles.picked,
          ]}
          onPress={() => onToggle(item)}
          accessibilityRole="checkbox"
          aria-checked={on}
          accessibilityLabel={note ? `${name}, ${note}` : name}
        >
          <Ionicons name={quickIcon(item)} size={20} color={colors.primary} />
          <View style={styles.fill}>
            <Text style={[styles.name, { color: colors.textPrimary }]}>{name}</Text>
            {note && <Text style={[styles.has, { color: colors.textSecondary }]} numberOfLines={1}>{note}</Text>}
          </View>
          {on && (
            <View style={[styles.check, { backgroundColor: colors.primary }]}>
              <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
            </View>
          )}
        </TouchableOpacity>
      </View>
    );
  }

  function chip(item: QuickItem) {
    const on = picked.includes(item.id);
    const name = itemName(item);
    if (quickExisting(item, { documents, subscriptions }) === true) {
      return (
        <View key={item.id} style={[styles.chip, { backgroundColor: colors.neutralSurface, borderColor: colors.neutralSurface }]}>
          <Text style={[styles.chipText, { color: colors.textSecondary }]}>{t('quickAdd.pick.hasIt', { name: isolate(name) })}</Text>
        </View>
      );
    }
    return (
      <TouchableOpacity
        key={item.id}
        style={[
          styles.chip,
          { backgroundColor: on ? colors.primarySurface : colors.surface, borderColor: on ? colors.primary : colors.border },
          on && styles.pickedChip,
        ]}
        onPress={() => onToggle(item)}
        accessibilityRole="checkbox"
        aria-checked={on}
        accessibilityLabel={name}
      >
        {on && <Ionicons name="checkmark" size={16} color={colors.primary} />}
        <Text style={[styles.chipText, { color: colors.textPrimary }]}>{name}</Text>
      </TouchableOpacity>
    );
  }

  const count = picked.length;
  const footer = count > 0
    ? <PrimaryButton label={t('quickAdd.pick.continue', { count })} onPress={onContinue} />
    : firstTime
      ? <PrimaryButton label={t('quickAdd.pick.nothing')} onPress={onSkip} variant="outline" />
      : <PrimaryButton label={t('quickAdd.pick.pickOne')} onPress={() => {}} disabled />;

  return (
    <StepLayout
      onBack={firstTime ? onLeave : undefined}
      onClose={firstTime ? undefined : onLeave}
      title={t(`quickAdd.pick.title_${when}`)}
      subtitle={t(`quickAdd.pick.subtitle_${when}`)}
      footer={footer}
    >
      {QUICK_SECTIONS.map(({ key, items }) => (
        <View key={key} style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]} accessibilityRole="header">
            {t(`quickAdd.sections.${key}`)}
          </Text>
          {key === 'subscriptions'
            ? <View style={styles.chips}>{items.map(chip)}</View>
            : <View style={styles.grid}>{items.map(tile)}</View>}
        </View>
      ))}
      {firstTime && <Text style={[styles.later, { color: colors.textSecondary }]}>{t('quickAdd.pick.later')}</Text>}
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  section: { marginTop: 14 },
  sectionTitle: { fontSize: 13, fontWeight: '700', marginBottom: 8, alignSelf: 'flex-start' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -4 },
  cell: { width: '50%', padding: 4 },
  tile: {
    flex: 1, minHeight: 52, borderRadius: 14, borderWidth: 1, margin: 1, paddingHorizontal: 10, paddingVertical: 6,
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  // The thicker outline takes the margin's room, so nothing moves
  picked: { borderWidth: 2, margin: 0 },
  name: { fontSize: 15, lineHeight: 20, fontWeight: '600', ...textStart },
  has: { fontSize: 12, lineHeight: 16, ...textStart },
  check: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minHeight: 44, borderRadius: 22, borderWidth: 1, margin: 1, paddingHorizontal: 14,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  pickedChip: { borderWidth: 2, margin: 0 },
  chipText: { fontSize: 14, fontWeight: '600' },
  later: { fontSize: 13, lineHeight: 19, marginTop: 14, ...textStart },
});
