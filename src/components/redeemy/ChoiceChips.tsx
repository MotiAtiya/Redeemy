import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';

interface Props<T extends string | number> {
  options: { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
}

/** A row of short options, one of them chosen. */
export function ChoiceChips<T extends string | number>({ options, selected, onSelect }: Props<T>) {
  const colors = useAppTheme();
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {options.map(({ value, label }) => {
        const isSelected = value === selected;
        return (
          <TouchableOpacity
            key={value}
            style={[
              styles.chip,
              {
                borderColor: isSelected ? colors.primary : colors.separator,
                backgroundColor: isSelected ? colors.primary : colors.background,
              },
            ]}
            onPress={() => onSelect(value)}
            accessibilityRole="radio"
            aria-checked={isSelected}
          >
            <Text style={[styles.text, { color: isSelected ? '#FFFFFF' : colors.textSecondary }]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  text: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
