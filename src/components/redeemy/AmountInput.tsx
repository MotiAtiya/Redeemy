import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** e.g. "₪" */
  symbol: string;
  /** What a screen reader says. */
  label: string;
  autoFocus?: boolean;
  error?: string | null;
}

/** A large field for a sum of money, always left to right. */
export function AmountInput({ value, onChange, symbol, label, autoFocus, error }: Props) {
  const colors = useAppTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <View
        style={[
          styles.box,
          {
            borderColor: error ? colors.danger : focused ? colors.primary : colors.border,
            backgroundColor: colors.surface,
          },
        ]}
      >
        <Text style={[styles.symbol, { color: colors.textSecondary }]}>{symbol}</Text>
        <TextInput
          style={[styles.input, { color: colors.textPrimary }]}
          placeholder="0.00"
          placeholderTextColor={colors.textTertiary}
          keyboardType="decimal-pad"
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus={autoFocus}
          accessibilityLabel={label}
          aria-invalid={!!error}
        />
      </View>
      {!!error && <Text style={[styles.error, { color: colors.danger }]} accessibilityRole="alert">{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    height: 64,
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    gap: 6,
  },
  symbol: { fontSize: 20, fontWeight: '500' },
  input: { flex: 1, minWidth: 0, height: '100%', fontSize: 28, fontWeight: '500', textAlign: 'left' },
  error: { fontSize: 13, marginTop: 8, ...textStart },
});
