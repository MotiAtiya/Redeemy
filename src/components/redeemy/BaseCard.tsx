import type { ReactNode } from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';

interface Props {
  onPress: () => void;
  /** Everything the card shows: a label replaces the content for screen readers. */
  accessibilityLabel: string;
  children: ReactNode;
}

/** The shell of a card in a list. */
export function BaseCard({ onPress, accessibilityLabel, children }: Props) {
  const colors = useAppTheme();
  const isDark = useIsDark();
  return (
    <TouchableOpacity
      // Shadows don't show on a dark page, so the edge is drawn there
      style={[styles.card, { backgroundColor: colors.surface, borderColor: isDark ? colors.separator : 'transparent' }]}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    marginHorizontal: 16,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    gap: 12,
    minHeight: 84,
  },
});
