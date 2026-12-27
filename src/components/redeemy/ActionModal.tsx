import { type ComponentProps, useRef } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { SheetPanel, useSheetAnimation } from './SheetPanel';

type IoniconsName = ComponentProps<typeof Ionicons>['name'];

export interface ActionItem {
  icon: IoniconsName;
  label: string;
  color: string;
  onPress: () => void;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Pass null to leave an action out. */
  actions: (ActionItem | null)[];
}

/**
 * The "more actions" sheet of a detail screen. The chosen action runs once the
 * sheet is closed: iOS can't open a dialog or another screen while it closes.
 */
export function ActionModal({ visible, onClose, actions }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const chosen = useRef<(() => void) | null>(null);
  const animation = useSheetAnimation();

  function choose(action: () => void) {
    chosen.current = action;
    onClose();
    // Modal.onDismiss does not exist on Android, so wait for the slide instead
    if (Platform.OS === 'android') setTimeout(runChosen, 300);
  }

  function runChosen() {
    const action = chosen.current;
    chosen.current = null;
    action?.();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType={animation}
      onRequestClose={onClose}
      onDismiss={runChosen}
      aria-label={t('common.moreActions')}
    >
      <SheetPanel onClose={onClose} style={styles.sheet} handle>
        {actions.map((action) => action && (
          <TouchableOpacity key={action.label} style={styles.button} onPress={() => choose(action.onPress)} accessibilityRole="button">
            <Ionicons name={action.icon} size={22} color={action.color} />
            <Text style={[styles.label, { color: action.color }]}>{action.label}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[styles.cancelButton, { backgroundColor: colors.neutralSurface }]}
          onPress={onClose}
          accessibilityRole="button"
        >
          <Text style={[styles.cancelText, { color: colors.textPrimary }]}>{t('common.cancel')}</Text>
        </TouchableOpacity>
      </SheetPanel>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { padding: 16, paddingBottom: 36, gap: 4 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 10 },
  label: { fontSize: 16 },
  cancelButton: { alignItems: 'center', padding: 14, marginTop: 8, borderRadius: 10 },
  cancelText: { fontSize: 16, fontWeight: '600' },
});
