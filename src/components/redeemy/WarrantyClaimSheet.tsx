import { Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { hasDayPassed, normalizeTimestamp } from '@/lib/dateUtils';
import { formatDate } from '@/lib/formatDate';
import { openLink } from '@/lib/openLink';
import { textStart } from '@/lib/textStart';
import { getWarrantyDisplayName } from '@/lib/warrantyUtils';
import { useSettingsStore } from '@/stores/settingsStore';
import { showToast } from '@/stores/toastStore';
import type { Warranty } from '@/types/warrantyTypes';
import { BottomSheet } from './BottomSheet';
import { PrimaryButton } from './PrimaryButton';

interface Props {
  warranty: Warranty;
  visible: boolean;
  onClose: () => void;
}

/**
 * "Something broke": whether the warranty still holds, what to do, and the
 * product's details ready to paste into a message to the store or the lab.
 */
export function WarrantyClaimSheet({ warranty: w, visible, onClose }: Props) {
  const colors = useAppTheme();
  const { t, i18n } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);

  const product = getWarrantyDisplayName(w, i18n.language) || w.storeName;
  const expiry = w.noExpiry ? undefined : normalizeTimestamp(w.expirationDate);
  const expired = !!expiry && hasDayPassed(expiry);
  const hasPhotos = !!(w.images?.length || w.imageUrl);

  const status = expired
    ? t('warrantyClaim.expired', { date: formatDate(expiry, dateFormat) })
    : expiry ? t('warrantyClaim.valid', { date: formatDate(expiry, dateFormat) }) : t('warrantyClaim.noEnd');

  const summary = [
    t('warrantyClaim.summary.product', { value: [product, w.brand, w.model].filter(Boolean).join(' ') }),
    w.storeName ? t('warrantyClaim.summary.store', { value: w.storeName }) : '',
    expiry ? t('warrantyClaim.summary.until', { value: formatDate(expiry, dateFormat) }) : '',
  ].filter(Boolean).join('\n');

  const steps = [
    t('warrantyClaim.step.contact', { store: w.storeName || t('warrantyClaim.theStore') }),
    t(hasPhotos ? 'warrantyClaim.step.receiptSaved' : 'warrantyClaim.step.receiptMissing'),
    t('warrantyClaim.step.describe'),
  ];

  async function copy() {
    await Clipboard.setStringAsync(summary);
    showToast(t('common.copied'));
  }

  async function share() {
    try {
      await Share.share({ message: summary });
    } catch {
      // A browser without a share sheet: copying does the same job
      await copy();
    }
  }

  const ok = !expired;
  return (
    <BottomSheet visible={visible} title={t('warrantyClaim.title')} onClose={onClose}>
      <View style={styles.body}>
        <View style={[styles.status, { backgroundColor: ok ? colors.urgencyGreenSurface : colors.urgencyRedSurface }]}>
          <Ionicons
            name={ok ? 'shield-checkmark-outline' : 'alert-circle-outline'}
            size={20}
            color={ok ? colors.urgencyGreen : colors.urgencyRed}
          />
          <View style={styles.fill}>
            <Text style={[styles.statusText, { color: ok ? colors.urgencyGreen : colors.urgencyRed }]}>{status}</Text>
            {expired && <Text style={[styles.statusHint, { color: colors.textSecondary }]}>{t('warrantyClaim.expiredHint')}</Text>}
          </View>
        </View>

        {steps.map((step, index) => (
          <View key={index} style={styles.step}>
            <View style={[styles.stepNumber, { backgroundColor: colors.primarySurface }]}>
              <Text style={[styles.stepNumberText, { color: colors.primary }]}>{index + 1}</Text>
            </View>
            <View style={styles.fill}>
              <Text style={[styles.stepText, { color: colors.textPrimary }]}>{step}</Text>
            </View>
          </View>
        ))}

        <View style={[styles.summary, { backgroundColor: colors.neutralSurface }]}>
          <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>{t('warrantyClaim.summaryLabel')}</Text>
          <Text style={[styles.summaryText, { color: colors.textPrimary }]} selectable>{summary}</Text>
        </View>

        <View style={styles.buttons}>
          <PrimaryButton label={t('warrantyClaim.copy')} icon="copy-outline" onPress={copy} style={styles.fill} />
          <PrimaryButton label={t('warrantyClaim.share')} icon="share-outline" variant="outline" onPress={share} style={styles.fill} />
        </View>
        {!!w.link && (
          <PrimaryButton label={t('warrantyClaim.openReceipt')} icon="open-outline" variant="outline" onPress={() => void openLink(w.link!)} />
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 8 },
  fill: { flex: 1 },
  status: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 14 },
  statusText: { fontSize: 15, fontWeight: '700', ...textStart },
  statusHint: { fontSize: 13, marginTop: 2, ...textStart },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepNumber: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stepNumberText: { fontSize: 14, fontWeight: '700' },
  stepText: { fontSize: 15, lineHeight: 22, ...textStart },
  summary: { borderRadius: 14, padding: 12, gap: 4 },
  summaryLabel: { fontSize: 12, fontWeight: '600', alignSelf: 'flex-start' },
  summaryText: { fontSize: 14, lineHeight: 21, ...textStart },
  buttons: { flexDirection: 'row', gap: 10 },
});
