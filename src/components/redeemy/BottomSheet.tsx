import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { IconButton } from './IconButton';
import { SheetPanel, useSheetAnimation } from './SheetPanel';

interface Props {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** A panel that slides up from the bottom, with a title and a close button. */
export function BottomSheet({ visible, title, onClose, children }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const animation = useSheetAnimation();
  return (
    <Modal visible={visible} transparent animationType={animation} onRequestClose={onClose} aria-label={title}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <SheetPanel onClose={onClose} style={styles.sheet} handle>
          <View style={styles.titleRow}>
            <View style={styles.fill}>
              <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">{title}</Text>
            </View>
            <IconButton icon="close" label={t('common.close')} size={22} color={colors.textSecondary} onPress={onClose} />
          </View>
          {children}
        </SheetPanel>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { padding: 20, paddingBottom: 40 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  title: { fontSize: 17, fontWeight: '700', alignSelf: 'flex-start' },
});
