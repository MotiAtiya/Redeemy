import { useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, type PressableStateCallbackType } from 'react-native';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';
import { CardSelectedContext } from './ListPane';

interface Props {
  onPress: () => void;
  /** Everything the card shows: a label replaces the content for screen readers. */
  accessibilityLabel: string;
  children: ReactNode;
}

/** react-native-web adds `hovered` to a Pressable's state; React Native's types do not list it. */
type PressState = PressableStateCallbackType & { hovered?: boolean };

/** The shell of a card in a list. Marked when it is the item open beside the list (desktop browser). */
export function BaseCard({ onPress, accessibilityLabel, children }: Props) {
  const colors = useAppTheme();
  const isDark = useIsDark();
  const selected = useContext(CardSelectedContext);
  // Shadows don't show on a dark page, so the edge is drawn there
  const edge = selected ? colors.primary : isDark ? colors.separator : 'transparent';
  return (
    <Pressable
      style={({ pressed, hovered }: PressState) => [
        styles.card,
        { backgroundColor: selected ? colors.primarySurface : colors.surface, borderColor: edge },
        hovered && !selected && [styles.hovered, { borderColor: colors.separator }],
        pressed && styles.pressed,
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      aria-current={selected ? 'true' : undefined}
    >
      {children}
    </Pressable>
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
  hovered: { shadowOpacity: 0.12, shadowRadius: 10 },
  pressed: { opacity: 0.75 },
});
