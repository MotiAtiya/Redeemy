import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface FilterChip {
  key: string;
  label: string;
  isActive: boolean;
  onPress: () => void;
}

interface Props {
  chips: FilterChip[];
  /** Wrap to more lines instead of scrolling sideways. */
  wrap?: boolean;
}

/** Chips that narrow down a list. An active one is filled. */
export function FilterChips({ chips, wrap = false }: Props) {
  const colors = useAppTheme();
  const content = chips.map(({ key, label, isActive, onPress }) => (
    <TouchableOpacity
      key={key}
      style={styles.target}
      onPress={onPress}
      accessibilityRole="button"
      aria-pressed={isActive}
    >
      <View
        style={[
          styles.chip,
          isActive
            ? { backgroundColor: colors.primary, borderColor: colors.primary }
            : { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.text, { color: isActive ? colors.onPrimary : colors.textSecondary }, isActive && styles.textActive]}>
          {label}
        </Text>
      </View>
    </TouchableOpacity>
  ));
  if (wrap) return <View style={styles.wrap}>{content}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.row}>
      {content}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  row: { paddingHorizontal: 16, paddingBottom: 4, gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
  // The chip is drawn smaller than the area that can be tapped
  target: { minHeight: 44, justifyContent: 'center' },
  chip: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1 },
  text: { fontSize: 13 },
  textActive: { fontWeight: '600' },
});
