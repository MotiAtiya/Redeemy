import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';

interface Props<T extends string | number> {
  /** The question, for screen readers. */
  label: string;
  options: { value: T; label: string }[];
  selected: T | null;
  onSelect: (value: T) => void;
  /** Chips as wide as their text, over as many lines as needed. Otherwise they share one line. */
  wrap?: boolean;
}

/** Short options, one of them chosen. */
export function ChoiceChips<T extends string | number>({ label, options, selected, onSelect, wrap = false }: Props<T>) {
  const colors = useAppTheme();
  return (
    <View style={[styles.row, wrap && styles.wrap]} accessibilityRole="radiogroup" aria-label={label}>
      {options.map((option) => {
        const isSelected = option.value === selected;
        return (
          <TouchableOpacity
            key={option.value}
            style={[
              styles.chip,
              !wrap && styles.shared,
              isSelected
                ? { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primarySurface }
                : { margin: 1, borderColor: colors.border, backgroundColor: colors.surface },
            ]}
            onPress={() => onSelect(option.value)}
            accessibilityRole="radio"
            aria-checked={isSelected}
          >
            <Text style={[styles.text, { color: isSelected ? colors.primary : colors.textPrimary }]}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  wrap: { flexWrap: 'wrap' },
  chip: {
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shared: { flex: 1, paddingHorizontal: 6 },
  text: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
