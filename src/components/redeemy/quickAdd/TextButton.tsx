import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';

/** The quiet way out under a screen's main button. */
export function TextButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const colors = useAppTheme();
  return (
    <TouchableOpacity style={styles.button} onPress={onPress} disabled={disabled} accessibilityRole="button">
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  label: { fontSize: 15, fontWeight: '500', textAlign: 'center' },
});
