import type { ComponentProps } from 'react';
import { StyleSheet, TouchableOpacity, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { TicketLoader } from './brand/TicketLoader';

interface Props {
  icon: ComponentProps<typeof Ionicons>['name'];
  /** What a screen reader says; the button has no visible text. */
  label: string;
  onPress: () => void;
  size?: number;
  color?: string;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  'aria-expanded'?: boolean;
  'aria-pressed'?: boolean;
  'aria-haspopup'?: 'menu';
}

/**
 * An icon that can be pressed. The target is 44×44 whatever the icon's size
 * (hitSlop does nothing in browsers); the negative margin keeps the icon itself
 * where it would sit without the extra space.
 */
export function IconButton({ icon, label, onPress, size = 24, color, disabled, loading = false, style, ...aria }: Props) {
  const colors = useAppTheme();
  return (
    <TouchableOpacity
      {...aria}
      style={[styles.button, style]}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-busy={loading}
    >
      {loading
        ? <TicketLoader size="small" color={color ?? colors.primary} />
        : <Ionicons name={icon} size={size} color={color ?? colors.textPrimary} />}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, margin: -10, alignItems: 'center', justifyContent: 'center' },
});
