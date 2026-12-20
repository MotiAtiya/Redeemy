import { Alert, Modal, StyleSheet, Text, TouchableOpacity, View, type AlertButton } from 'react-native';
import { create } from 'zustand';
import { useAppTheme } from '@/hooks/useAppTheme';
import i18n from '@/lib/i18n';

interface AlertEntry {
  id: number;
  title: string;
  message?: string;
  buttons: AlertButton[];
}

/** Alerts wait in line, like the system ones on a phone. */
const useAlertStore = create<{ queue: AlertEntry[] }>(() => ({ queue: [] }));

let nextId = 1;

// react-native-web's Alert.alert is an empty function. Replace it once here so
// every screen keeps calling the same React Native API.
Alert.alert = (title, message, buttons) => {
  const entry: AlertEntry = {
    id: nextId++,
    title,
    message,
    buttons: buttons?.length ? buttons : [{ text: i18n.t('common.ok') }],
  };
  useAlertStore.setState(({ queue }) => ({ queue: [...queue, entry] }));
};

/** Longest label that still fits half of the dialog. */
const MAX_SIDE_BY_SIDE_LABEL = 16;

/**
 * In-app replacement for the system alert. Mount once at the root. The Modal is
 * mounted only while there is something to show, which places it after (above)
 * every other open modal.
 */
export function AlertHost() {
  const colors = useAppTheme();
  const entry = useAlertStore((s) => s.queue[0]);
  if (!entry) return null;

  const { id, title, message, buttons } = entry;
  const cancelButton =
    buttons.find((b) => b.style === 'cancel') ?? (buttons.length === 1 ? buttons[0] : undefined);
  const sideBySide =
    buttons.length === 2 && buttons.every((b) => (b.text?.length ?? 0) <= MAX_SIDE_BY_SIDE_LABEL);
  // Side by side the cancel button comes first; in a list it comes last.
  const others = buttons.filter((b) => b.style !== 'cancel');
  const cancels = buttons.filter((b) => b.style === 'cancel');
  const ordered = sideBySide ? [...cancels, ...others] : [...others, ...cancels];

  function press(button: AlertButton) {
    useAlertStore.setState(({ queue }) => ({ queue: queue.filter((e) => e.id !== id) }));
    // Synchronous: iOS opens the camera / photo picker only from within the tap.
    button.onPress?.();
  }

  function cancel() {
    if (cancelButton) press(cancelButton);
  }

  return (
    <Modal key={id} visible transparent animationType="fade" onRequestClose={cancel} aria-label={title}>
      <View style={styles.center}>
        {/* A plain View: the dialog moves focus to the first thing that can be focused, and that should be a button */}
        <View
          style={[StyleSheet.absoluteFill, styles.backdrop]}
          onStartShouldSetResponder={() => true}
          onResponderRelease={cancel}
        />
        <View
          style={[styles.card, { backgroundColor: colors.surfaceElevated }]}
          accessibilityRole="alert"
        >
          <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
          {!!message && (
            <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>
          )}
          <View style={[styles.buttons, sideBySide && styles.buttonsRow]}>
            {ordered.map((button, index) => {
              const isCancel = button.style === 'cancel';
              const isDestructive = button.style === 'destructive';
              // One way forward stands out; a list of equal choices stays quiet
              const isMain = !isCancel && !isDestructive && others.length === 1;
              return (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.button,
                    sideBySide && styles.buttonHalf,
                    { backgroundColor: isCancel ? colors.separator : isMain ? colors.primary : colors.primarySurface },
                    isDestructive && { backgroundColor: colors.urgencyRedSurface },
                  ]}
                  onPress={() => press(button)}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.buttonText,
                      { color: isCancel ? colors.textPrimary : isMain ? colors.onPrimary : colors.primary },
                      isDestructive && { color: colors.urgencyRed },
                    ]}
                  >
                    {button.text}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.45)' },
  card: { width: '100%', maxWidth: 340, borderRadius: 18, padding: 20 },
  title: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  message: { fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 8 },
  buttons: { gap: 8, marginTop: 20 },
  buttonsRow: { flexDirection: 'row' },
  button: {
    minHeight: 46,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonHalf: { flex: 1 },
  buttonText: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
});
