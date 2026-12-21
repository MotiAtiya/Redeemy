import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';

export type VaultPart = 'documents' | 'warranties';

interface Props {
  label: string;
  parts: { value: VaultPart; label: string }[];
  selected: VaultPart;
  onSelect: (part: VaultPart) => void;
}

/** The two halves of the vault, side by side in one track. */
export function VaultSwitch({ label, parts, selected, onSelect }: Props) {
  const colors = useAppTheme();
  return (
    <View style={[styles.track, { backgroundColor: colors.neutralSurface }]} accessibilityRole="tablist" aria-label={label}>
      {parts.map((part) => {
        const isSelected = part.value === selected;
        return (
          <TouchableOpacity
            key={part.value}
            style={[styles.part, isSelected && [styles.selected, { backgroundColor: colors.surface }]]}
            onPress={() => onSelect(part.value)}
            accessibilityRole="tab"
            aria-selected={isSelected}
            activeOpacity={0.7}
          >
            <Text style={[styles.text, { color: isSelected ? colors.textPrimary : colors.textSecondary }, isSelected && styles.selectedText]}>
              {part.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 12, padding: 3, borderRadius: 12, gap: 3 },
  part: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  selected: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  text: { fontSize: 14, fontWeight: '500' },
  selectedText: { fontWeight: '700' },
});
