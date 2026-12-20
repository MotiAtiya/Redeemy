import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';
import { AppSwitch } from './AppSwitch';

interface Props {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** An on/off answer inside a form. Tapping the text switches it too. */
export function FormSwitch({ label, value, onChange }: Props) {
  const colors = useAppTheme();
  return (
    <View style={styles.switchRow}>
      {/* Not focusable: the switch beside it is the control, this only makes it easier to hit */}
      <Pressable style={styles.switchLabel} onPress={() => onChange(!value)} accessible={false} tabIndex={-1}>
        <Text style={[styles.switchText, { color: colors.textPrimary }]}>{label}</Text>
      </Pressable>
      <AppSwitch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  switchLabel: { flex: 1, minHeight: 48, justifyContent: 'center' },
  switchText: { fontSize: 16, ...textStart },
});
