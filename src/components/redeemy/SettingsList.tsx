import type { ComponentProps, ReactNode } from 'react';
import { I18nManager, Pressable, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';
import { AppSwitch } from './AppSwitch';
import { TicketLoader } from './brand/TicketLoader';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Small title above a group of rows. */
export function SectionTitle({ children }: { children: string }) {
  const colors = useAppTheme();
  return <Text style={[styles.title, { color: colors.textTertiary }]} accessibilityRole="header">{children}</Text>;
}

export function SettingsCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useAppTheme();
  return <View style={[styles.card, { backgroundColor: colors.surface }, style]}>{children}</View>;
}

export function RowSeparator() {
  const colors = useAppTheme();
  return <View style={[styles.separator, { backgroundColor: colors.separator }]} />;
}

interface RowProps {
  /** An icon name, or something of its own (a coloured dot). */
  icon?: IconName | ReactNode;
  label: string;
  /** Second line under the label. */
  subtitle?: string;
  /** Current choice, shown at the end of the row. */
  value?: string;
  /** Leaves the app (mail, store) instead of opening a screen. */
  external?: boolean;
  onPress: () => void;
  disabled?: boolean;
}

/** A row that opens something. */
export function SettingsRow({ icon, label, subtitle, value, external = false, onPress, disabled = false }: RowProps) {
  const colors = useAppTheme();
  const faint = disabled ? colors.disabledText : colors.textTertiary;
  const chevron = I18nManager.isRTL ? 'chevron-back' : 'chevron-forward';
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={[label, subtitle, value].filter(Boolean).join(', ')}
    >
      {typeof icon === 'string'
        ? <Ionicons name={icon as IconName} size={20} color={disabled ? colors.disabledText : colors.textSecondary} />
        : icon}
      <View style={styles.fill}>
        <Text style={[styles.label, { color: disabled ? colors.disabledText : colors.textPrimary }]}>{label}</Text>
        {!!subtitle && <Text style={[styles.subtitle, { color: faint }]}>{subtitle}</Text>}
      </View>
      {!!value && <Text style={[styles.value, { color: faint }]}>{value}</Text>}
      <Ionicons name={external ? 'open-outline' : chevron} size={16} color={faint} />
    </TouchableOpacity>
  );
}

interface SwitchRowProps {
  icon: IconName | ReactNode;
  label: string;
  subtitle?: string;
  /** Full name for a screen reader, when the label alone repeats on the screen. */
  accessibilityLabel?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}

/** A row with an on/off switch. Tapping the text switches it too. */
export function SwitchRow({ icon, label, subtitle, accessibilityLabel = label, value, onValueChange, disabled = false }: SwitchRowProps) {
  const colors = useAppTheme();
  return (
    <View style={[styles.row, styles.switchRow]}>
      {typeof icon === 'string'
        ? <Ionicons name={icon as IconName} size={20} color={disabled ? colors.disabledText : colors.textSecondary} />
        : icon}
      {/* Not focusable: the switch beside it is the control, this only makes it easier to hit */}
      <Pressable style={styles.switchLabel} onPress={() => onValueChange(!value)} disabled={disabled} accessible={false} tabIndex={-1}>
        <Text style={[styles.label, { color: disabled ? colors.disabledText : colors.textPrimary }]}>{label}</Text>
        {!!subtitle && <Text style={[styles.subtitle, { color: colors.textTertiary }]}>{subtitle}</Text>}
      </Pressable>
      <AppSwitch value={value} onValueChange={onValueChange} disabled={disabled} accessibilityLabel={accessibilityLabel} />
    </View>
  );
}

interface DangerRowProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}

/** A centred red row for leaving, signing out or deleting. */
export function DangerRow({ icon, label, onPress, disabled = false, loading = false }: DangerRowProps) {
  const colors = useAppTheme();
  const color = disabled ? colors.disabledText : colors.danger;
  return (
    <TouchableOpacity
      style={[styles.row, styles.dangerRow]}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-busy={loading}
    >
      {loading ? (
        <TicketLoader size="small" color={colors.danger} />
      ) : (
        <>
          <Ionicons name={icon} size={20} color={color} />
          <Text style={[styles.dangerText, { color }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  title: { fontSize: 13, fontWeight: '600', marginBottom: 8, marginStart: 4, alignSelf: 'flex-start' },
  card: { borderRadius: 12, overflow: 'hidden', marginBottom: 20 },
  separator: { height: 1, marginStart: 16 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  switchRow: { paddingVertical: 4 },
  switchLabel: { flex: 1, minHeight: 44, justifyContent: 'center' },
  dangerRow: { justifyContent: 'center', gap: 8 },
  label: { fontSize: 15, ...textStart },
  subtitle: { fontSize: 13, marginTop: 1, ...textStart },
  value: { fontSize: 13, marginEnd: 4 },
  dangerText: { fontSize: 15, fontWeight: '600' },
});
