import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';

interface Props<T extends string> {
  options: { value: T; title: string; description: string }[];
  selected: T;
  onSelect: (value: T) => void;
  /** Follow-up questions of the chosen option, shown right under it. */
  renderDetails?: (value: T) => ReactNode;
}

/** Large cards for a question with a few answers, one of them chosen. */
export function ChoiceCards<T extends string>({ options, selected, onSelect, renderDetails }: Props<T>) {
  const colors = useAppTheme();
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {options.map(({ value, title, description }) => {
        const isSelected = value === selected;
        const details = isSelected ? renderDetails?.(value) : null;
        return (
          <View key={value} style={styles.item}>
            <Pressable
              style={[
                styles.card,
                {
                  borderColor: isSelected ? colors.primary : colors.separator,
                  backgroundColor: isSelected ? colors.primarySurface : colors.background,
                },
              ]}
              onPress={() => onSelect(value)}
              accessibilityRole="radio"
              aria-checked={isSelected}
            >
              <Text style={[styles.title, { color: isSelected ? colors.primary : colors.textPrimary }]}>{title}</Text>
              <Text style={[styles.description, { color: colors.textSecondary }]}>{description}</Text>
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
  card: { borderWidth: 2, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 18, gap: 4 },
  title: { fontSize: 17, fontWeight: '600', alignSelf: 'flex-start' },
  description: { fontSize: 13, lineHeight: 18, ...textStart },
  details: { paddingHorizontal: 4, paddingBottom: 8 },
});
