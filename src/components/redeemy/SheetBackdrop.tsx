import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

/** The dark area above a bottom sheet (or around a dialog). Tapping it closes the sheet. */
export function SheetBackdrop({ onPress, style }: { onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  return (
    <Pressable style={[styles.backdrop, style]} onPress={onPress} accessibilityRole="button" accessibilityLabel={t('common.close')} />
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
});
