import { useState, type Ref } from 'react';
import { I18nManager, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';
import { IconButton } from './IconButton';

interface Props extends Omit<TextInputProps, 'style'> {
  ref?: Ref<TextInput>;
  /** What a screen reader says. The placeholder, when left out. */
  label?: string;
  error?: string | null;
  /** Hides the text and adds a button that shows it. */
  password?: boolean;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

/** A text field with its outline, its error, and a show button for passwords. */
export function FormField({ label, error, password = false, style, inputStyle, onFocus, onBlur, ...input }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;

  return (
    <View style={style}>
      <View style={[styles.box, { borderColor, backgroundColor: colors.surface }]}>
        <TextInput
          {...input}
          style={[styles.input, { color: colors.textPrimary, textAlign: I18nManager.isRTL ? 'right' : 'left' }, inputStyle]}
          placeholderTextColor={colors.textTertiary}
          secureTextEntry={password && !visible}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          accessibilityLabel={label ?? input.placeholder}
          aria-invalid={!!error}
        />
        {password && (
          <IconButton
            icon={visible ? 'eye-outline' : 'eye-off-outline'}
            label={t('common.showPassword')}
            size={20}
            color={colors.textTertiary}
            onPress={() => setVisible((v) => !v)}
            aria-pressed={visible}
            style={styles.eye}
          />
        )}
      </View>
      {!!error && <Text style={[styles.error, { color: colors.danger }]} accessibilityRole="alert">{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: 52, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  input: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingHorizontal: 16,
    fontSize: 16,
  },
  eye: { margin: 0, marginEnd: 4 },
  error: { fontSize: 13, marginTop: 4, ...textStart },
});
