import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';

interface Props<T extends string> {
  /** The question, for screen readers. */
  label: string;
  options: { value: T; title: string; description?: string; icon?: ComponentProps<typeof Ionicons>['name'] }[];
  selected: T;
  onSelect: (value: T) => void;
  /** Follow-up questions of the chosen option, shown right under it. */
  renderDetails?: (value: T) => ReactNode;
}

/** Large cards for a question with a few answers, one of them chosen. */
export function ChoiceCards<T extends string>({ label, options, selected, onSelect, renderDetails }: Props<T>) {
  const colors = useAppTheme();
  return (
    <View style={styles.list} accessibilityRole="radiogroup" aria-label={label}>
      {options.map(({ value, title, description, icon }) => {
        const isSelected = value === selected;
        const details = isSelected ? renderDetails?.(value) : null;
        return (
          <View key={value} style={styles.item}>
            <Pressable
              style={[
                styles.card,
                isSelected
                  ? [styles.cardSelected, { borderColor: colors.primary, backgroundColor: colors.primarySurface }]
                  : { borderColor: colors.border, backgroundColor: colors.surface },
              ]}
              onPress={() => onSelect(value)}
              accessibilityRole="radio"
              aria-checked={isSelected}
            >
              {icon && <Ionicons name={icon} size={24} color={isSelected ? colors.primary : colors.textSecondary} />}
              <View style={styles.texts}>
                <Text style={[styles.title, { color: isSelected ? colors.primary : colors.textPrimary }]}>{title}</Text>
                {!!description && <Text style={[styles.description, { color: colors.textSecondary }]}>{description}</Text>}
              </View>
              {isSelected && <Ionicons name="checkmark-circle" size={22} color={colors.primary} />}
            </Pressable>
            {details ? <View style={styles.details}>{details}</View> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  item: { gap: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  // The thicker border takes its extra width from the padding, so nothing moves
  cardSelected: { borderWidth: 2, paddingVertical: 13, paddingHorizontal: 17 },
  texts: { flex: 1, gap: 4 },
  title: { fontSize: 17, fontWeight: '600', ...textStart },
  description: { fontSize: 13, lineHeight: 18, ...textStart },
  details: { paddingHorizontal: 4, paddingBottom: 8 },
});
