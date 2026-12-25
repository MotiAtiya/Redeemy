import type { ComponentProps } from 'react';
import { StyleSheet, Text, TouchableOpacity, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { TicketLoader } from './brand/TicketLoader';

interface Props {
  label: string;
  onPress: () => void;
  icon?: ComponentProps<typeof Ionicons>['name'];
  /** 'outline' for a second choice, 'dangerOutline' for an action that ends something. */
  variant?: 'primary' | 'outline' | 'danger' | 'dangerOutline';
  disabled?: boolean;
  loading?: boolean;
  /** Said next to the loader while loading ("שומרים…"); the label itself when missing. */
  loadingLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** The wide button at the bottom of a screen, sheet or form. */
export function PrimaryButton({ label, onPress, icon, variant = 'primary', disabled = false, loading = false, loadingLabel, style }: Props) {
  const colors = useAppTheme();
  const isOutline = variant === 'outline' || variant === 'dangerOutline';
  const accent = variant === 'danger' || variant === 'dangerOutline' ? colors.danger : colors.primary;
  const onFill = variant === 'danger' ? colors.onDanger : colors.onPrimary;
  const color = disabled ? colors.disabledText : isOutline ? accent : onFill;
  return (
    <TouchableOpacity
      style={[
        styles.button,
        isOutline
          ? [styles.outline, { borderColor: disabled ? colors.border : accent }]
          : { backgroundColor: disabled ? colors.disabledSurface : accent },
        style,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-busy={loading}
    >
      {loading ? (
        <>
          <TicketLoader size="small" color={color} />
          <Text style={[styles.text, isOutline && styles.outlineText, { color }]}>{loadingLabel ?? label}</Text>
        </>
      ) : (
        <>
          {icon && <Ionicons name={icon} size={20} color={color} />}
          <Text style={[styles.text, isOutline && styles.outlineText, { color }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  outline: { minHeight: 48, borderWidth: 1.5 },
  text: { fontSize: 17, fontWeight: '700', textAlign: 'center' },
  outlineText: { fontSize: 16, fontWeight: '600' },
});
