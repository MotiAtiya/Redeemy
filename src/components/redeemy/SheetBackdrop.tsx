import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

/** The dark area above a bottom sheet. Tapping it closes the sheet. */
export function SheetBackdrop({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable style={styles.backdrop} onPress={onPress} accessibilityRole="button" accessibilityLabel={t('common.close')} />
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
});
