import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import DateTimePicker, { type DateTimePickerEvent } from '@/components/redeemy/DateTimePicker';
import { confirmDocumentRenewal, deleteDocument } from '@/lib/firestoreDocuments';
import { useAuthStore } from '@/stores/authStore';
import { useFamilyStore } from '@/stores/familyStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { showToast } from '@/stores/toastStore';
import { useAppTheme } from '@/hooks/useAppTheme';
import { sheetWidth } from '@/constants/layout';
import { textStart } from '@/lib/textStart';
import { addYears } from '@/lib/dateUtils';
import { formatDate } from '@/lib/formatDate';
import { useSettingsStore } from '@/stores/settingsStore';
import type { Document } from '@/types/documentTypes';

interface Props {
  document: Document;
  /** Caller usually navigates back after a successful action. */
  onResolved?: () => void;
}

// `documentNeedsRenewal` lives in src/lib/documentUtils.ts now (non-RN file
// so tests can import it without dragging native modules); re-exported here
// for back-compat with existing screen imports.
export { documentNeedsRenewal } from '@/lib/documentUtils';

/**
 * Banner rendered on the document detail screen when the document has expired.
 * Asks the user whether they renewed (→ pick a new expiration date) or whether
 * the document is no longer relevant (→ delete entirely). (Story 19.6)
 */
export function DocumentRenewalPrompt({ document, onResolved }: Props) {
  const { t } = useTranslation();
  const colors = useAppTheme();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const updateDocInStore = useDocumentsStore((s) => s.updateDocument);
  const removeDocFromStore = useDocumentsStore((s) => s.removeDocument);

  const currentUid = useAuthStore((st) => st.currentUser?.uid);
  const familyAdminId = useFamilyStore((st) => st.family?.adminId);
  const canDelete = document.userId === currentUid || familyAdminId === currentUid;

  const [busy, setBusy] = useState<'renew' | 'discard' | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  // Default the picker to one year from today as a sensible starting point —
  // most documents (license, passport) renew for at least a year.
  const [pickedDate, setPickedDate] = useState<Date>(() => addYears(new Date(), 1));

  function handleRenewPress() {
    setShowPicker(true);
  }

  function handlePickerChange(event: DateTimePickerEvent, date?: Date) {
    if (Platform.OS === 'android') {
      setShowPicker(false);
      // Cancelling the Android dialog also passes a date
      if (event.type === 'set' && date) {
        void writeRenewal(date);
      }
    } else if (date) {
      setPickedDate(date);
    }
  }

  async function writeRenewal(newDate: Date) {
    setBusy('renew');
    try {
      updateDocInStore(document.id, { expirationDate: newDate });
      await confirmDocumentRenewal(document.id, newDate);
      showToast(t('toasts.documentRenewed'));
      onResolved?.();
    } catch (err) {
      updateDocInStore(document.id, document);
      const message = err instanceof Error ? err.message : String(err);
      Alert.alert(t('document.renewalPrompt.errorTitle'), message);
    } finally {
      setBusy(null);
    }
  }

  function handleDiscardPress() {
    Alert.alert(
      t('document.renewalPrompt.confirmDiscardTitle'),
      t('document.renewalPrompt.confirmDiscardMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('document.renewalPrompt.discardConfirm'),
          style: 'destructive',
          onPress: async () => {
            // Navigate away FIRST so the parent screen doesn't flash "not
            // found" while the firestore write resolves.
            onResolved?.();
            showToast(t('toasts.documentDiscarded'));
            try {
              removeDocFromStore(document.id);
              await deleteDocument(document.id);
            } catch (err) {
              const message = err instanceof Error ? err.message : String(err);
              Alert.alert(t('document.renewalPrompt.errorTitle'), message);
            }
          },
        },
      ],
    );
  }

  return (
    <>
      <View style={[styles.container, { backgroundColor: colors.urgencyAmberSurface }]}>
        <View style={styles.headerRow}>
          <Ionicons name="alert-circle" size={20} color={colors.urgencyAmber} />
          <Text style={[styles.title, { color: colors.urgencyAmber }]}>
            {t('document.renewalPrompt.title')}
          </Text>
        </View>
        <Text style={[styles.body, { color: colors.textPrimary }]}>
          {t('document.renewalPrompt.body')}
        </Text>
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.button, styles.buttonPrimary, { backgroundColor: colors.primary }]}
            onPress={handleRenewPress}
            disabled={busy !== null}
            accessibilityRole="button"
          >
            {busy === 'renew' ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.buttonPrimaryText}>{t('document.renewalPrompt.renew')}</Text>
            )}
          </TouchableOpacity>
          {canDelete && (
          <TouchableOpacity
            style={[styles.button, styles.buttonSecondary, { borderColor: colors.urgencyAmber }]}
            onPress={handleDiscardPress}
            disabled={busy !== null}
            accessibilityRole="button"
          >
            {busy === 'discard' ? (
              <ActivityIndicator color={colors.urgencyAmber} size="small" />
            ) : (
              <Text style={[styles.buttonSecondaryText, { color: colors.urgencyAmber }]}>
                {t('document.renewalPrompt.discard')}
              </Text>
            )}
          </TouchableOpacity>
          )}
        </View>
      </View>

      {/* iOS: inline spinner + confirm/cancel modal. Android: handled inline above. */}
      {Platform.OS !== 'android' && (
        <Modal
          visible={showPicker}
          transparent
          animationType="slide"
          onRequestClose={() => setShowPicker(false)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setShowPicker(false)}
          />
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {t('document.renewalPrompt.pickDateTitle')}
            </Text>
            <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
              {formatDate(pickedDate, dateFormat)}
            </Text>
            <DateTimePicker
              value={pickedDate}
              mode="date"
              display="spinner"
              minimumDate={new Date()}
              onChange={handlePickerChange}
              textColor={colors.textPrimary}
              locale="en-GB"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.button, styles.buttonSecondary, { borderColor: colors.separator }]}
                onPress={() => setShowPicker(false)}
              >
                <Text style={[styles.buttonSecondaryText, { color: colors.textSecondary }]}>
                  {t('common.cancel')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.buttonPrimary, { backgroundColor: colors.primary }]}
                onPress={() => {
                  setShowPicker(false);
                  void writeRenewal(pickedDate);
                }}
              >
                <Text style={styles.buttonPrimaryText}>
                  {t('document.renewalPrompt.confirmDate')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
      {Platform.OS === 'android' && showPicker && (
        <DateTimePicker
          value={pickedDate}
          mode="date"
          display="default"
          minimumDate={new Date()}
          onChange={handlePickerChange}
          locale="en-GB"
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    padding: 14,
    marginHorizontal: 16,
    marginBottom: 12,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: { fontSize: 15, fontWeight: '700', alignSelf: 'flex-start' },
  // Rule 6 (CLAUDE.md): wrapping text needs textAlign:'left' to get visual-right
  // alignment in RTL — alignSelf alone only works for single-line strings.
  body: { fontSize: 14, lineHeight: 20, alignSelf: 'stretch', ...textStart },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  buttonPrimary: {},
  buttonPrimaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  buttonSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
  },
  buttonSecondaryText: { fontSize: 15, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  modalSheet: {
    ...sheetWidth,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 40,
    gap: 8,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', alignSelf: 'flex-start' },
  modalSubtitle: { fontSize: 14, alignSelf: 'flex-start' },
  modalActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
