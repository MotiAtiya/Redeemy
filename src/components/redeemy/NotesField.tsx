import { useState } from 'react';
import { I18nManager, StyleSheet, TextInput, View } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';
import { FieldLabel } from './FormStep';

interface Props {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
}

/** Free text over a few lines. */
export function NotesField({ label, placeholder, value, onChange, onFocus }: Props) {
  const colors = useAppTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <FieldLabel>{label}</FieldLabel>
      <TextInput
        style={[
          styles.input,
          { borderColor: focused ? colors.primary : colors.border, backgroundColor: colors.surface, color: colors.textPrimary },
        ]}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={label}
        multiline
        value={value}
        onChangeText={onChange}
        onFocus={() => { setFocused(true); onFocus?.(); }}
        onBlur={() => setFocused(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 88,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    lineHeight: 22,
    textAlign: I18nManager.isRTL ? 'right' : 'left',
    textAlignVertical: 'top',
  },
});
