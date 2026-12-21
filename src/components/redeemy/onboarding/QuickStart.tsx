import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { documentTypeInfo } from '@/constants/documentTypes';
import { useAppTheme } from '@/hooks/useAppTheme';
import { createDocument, updateDocument } from '@/lib/firestoreDocuments';
import { createSubscription, updateSubscription } from '@/lib/firestoreSubscriptions';
import { parseAmountToAgot } from '@/lib/formatCurrency';
import { QUICK_DOCUMENTS, QUICK_SERVICES, quickDocumentDetails, quickSubscriptionDetails } from '@/lib/quickStart';
import { saveItem } from '@/lib/saveItem';
import { textStart } from '@/lib/textStart';
import { useAuthStore } from '@/stores/authStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { CURRENCY_SYMBOLS, useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { showToast } from '@/stores/toastStore';
import { useUIStore } from '@/stores/uiStore';
import type { Document, DocumentType } from '@/types/documentTypes';
import type { Subscription } from '@/types/subscriptionTypes';
import { PrimaryButton } from '../PrimaryButton';
import { StepDatePicker } from '../StepDatePicker';

interface Props {
  /** Leaves onboarding. */
  onDone: () => void;
  /** Shown when the user is not in a family yet. */
  onFamilyCode?: () => void;
}

/** "What do you already have?": the first items in a few taps, each with only what its reminder needs. */
export function QuickStart({ onDone, onFamilyCode }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const currency = useSettingsStore((s) => s.currency);
  const symbol = CURRENCY_SYMBOLS[currency];

  // A picked document waits for its date; a picked service for its price
  const [documents, setDocuments] = useState<Partial<Record<DocumentType, Date | null>>>({});
  const [services, setServices] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const readyDocuments = QUICK_DOCUMENTS.filter((type) => documents[type]);
  const readyServices = QUICK_SERVICES.filter((name) => parseAmountToAgot(services[name] ?? '') > 0);
  const count = readyDocuments.length + readyServices.length;

  function toggleDocument(type: DocumentType) {
    setDocuments((d) => {
      const next = { ...d };
      if (type in next) delete next[type];
      else next[type] = null;
      return next;
    });
  }

  function toggleService(name: string) {
    setServices((s) => {
      const next = { ...s };
      if (name in next) delete next[name];
      else next[name] = '';
      return next;
    });
  }

  async function save() {
    if (useUIStore.getState().offlineMode) {
      Alert.alert(t('offline.title'), t('offline.cannotSave'));
      return;
    }
    setSaving(true);
    const owner = useAuthStore.getState().currentUser?.displayName?.split(' ')[0] ?? '';
    const { subscriptionReminderDays } = useSettingsStore.getState();
    const docs = useDocumentsStore.getState();
    const subs = useSubscriptionsStore.getState();

    const results = await Promise.allSettled([
      ...readyDocuments.map((type) =>
        saveItem<Document>({
          existing: undefined,
          details: quickDocumentDetails(type, documents[type]!, owner),
          store: { add: docs.addDocument, update: docs.updateDocument, remove: docs.removeDocument },
          create: createDocument,
          update: updateDocument,
        }),
      ),
      ...readyServices.map((name) =>
        saveItem<Subscription>({
          existing: undefined,
          details: quickSubscriptionDetails(name, parseAmountToAgot(services[name]), currency, subscriptionReminderDays),
          store: { add: subs.addSubscription, update: subs.updateSubscription, remove: subs.removeSubscription },
          create: createSubscription,
          update: updateSubscription,
        }),
      ),
    ]);
    setSaving(false);

    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0) {
      results.forEach((r) => r.status === 'rejected' && console.error('Quick start save failed:', r.reason));
      Alert.alert(t('common.error'), t('quickStart.failed', { count: failed }));
      return;
    }
    showToast(t('quickStart.saved', { count }));
    onDone();
  }

  function check(on: boolean) {
    return (
      <View style={[styles.check, on ? { backgroundColor: colors.primary, borderColor: colors.primary } : { borderColor: colors.border }]}>
        {on && <Ionicons name="checkmark" size={16} color={colors.onPrimary} />}
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">{t('quickStart.title')}</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{t('quickStart.subtitle')}</Text>

        <Text style={[styles.section, { color: colors.textSecondary }]} accessibilityRole="header">{t('quickStart.documents')}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
          {QUICK_DOCUMENTS.map((type, index) => {
            const picked = type in documents;
            const label = t(`documents.types.${type}`);
            return (
              <View key={type} style={index > 0 && { borderTopWidth: 1, borderTopColor: colors.separator }}>
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => toggleDocument(type)}
                  accessibilityRole="checkbox"
                  aria-checked={picked}
                  accessibilityLabel={label}
                >
                  <Ionicons name={documentTypeInfo(type).icon} size={20} color={colors.primary} />
                  <View style={styles.fill}>
                    <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>{label}</Text>
                  </View>
                  {check(!!documents[type])}
                </TouchableOpacity>
                {picked && (
                  <View style={styles.extra}>
                    <Text style={[styles.extraLabel, { color: colors.textSecondary }]}>{t('quickStart.expires')}</Text>
                    <StepDatePicker
                      value={documents[type] ?? null}
                      onChange={(date) => setDocuments((d) => ({ ...d, [type]: date }))}
                      label={t('quickStart.expiresOf', { name: label })}
                    />
                  </View>
                )}
              </View>
            );
          })}
        </View>

        <Text style={[styles.section, { color: colors.textSecondary }]} accessibilityRole="header">{t('quickStart.subscriptions')}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
          {QUICK_SERVICES.map((name, index) => {
            const picked = name in services;
            return (
              <View key={name} style={index > 0 && { borderTopWidth: 1, borderTopColor: colors.separator }}>
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => toggleService(name)}
                  accessibilityRole="checkbox"
                  aria-checked={picked}
                  accessibilityLabel={name}
                >
                  <Ionicons name="repeat-outline" size={20} color={colors.primary} />
                  <View style={styles.fill}>
                    <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>{name}</Text>
                  </View>
                  {check(readyServices.includes(name))}
                </TouchableOpacity>
                {picked && (
                  <View style={[styles.extra, styles.priceRow]}>
                    <View style={styles.fill}>
                      <Text style={[styles.extraLabel, { color: colors.textSecondary }]}>{t('quickStart.perMonth')}</Text>
                    </View>
                    <View style={[styles.price, { borderColor: colors.border, backgroundColor: colors.background }]}>
                      <Text style={[styles.symbol, { color: colors.textSecondary }]}>{symbol}</Text>
                      <TextInput
                        style={[styles.priceInput, { color: colors.textPrimary }]}
                        value={services[name]}
                        onChangeText={(text) => setServices((s) => ({ ...s, [name]: text }))}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={colors.textTertiary}
                        accessibilityLabel={t('quickStart.priceOf', { name })}
                        autoFocus
                      />
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </View>
        <Text style={[styles.note, { color: colors.textTertiary }]}>{t('quickStart.later')}</Text>
      </ScrollView>

      <View style={styles.actions}>
        <PrimaryButton
          label={count > 0 ? t('quickStart.add', { count }) : t('quickStart.nothing')}
          onPress={count > 0 ? save : onDone}
          variant={count > 0 ? 'primary' : 'outline'}
          loading={saving}
        />
        {onFamilyCode && (
          <TouchableOpacity style={styles.link} onPress={onFamilyCode} accessibilityRole="button">
            <Text style={[styles.linkLabel, { color: colors.textSecondary }]}>{t('onboarding.haveFamilyCode')}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 56, paddingBottom: 24 },
  title: { fontSize: 26, fontWeight: '800', ...textStart },
  subtitle: { fontSize: 15, lineHeight: 22, marginTop: 6, ...textStart },
  section: { fontSize: 13, fontWeight: '700', marginTop: 22, marginBottom: 8, alignSelf: 'flex-start' },
  card: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 52 },
  rowLabel: { fontSize: 16, alignSelf: 'flex-start' },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  extra: { paddingHorizontal: 14, paddingBottom: 12, gap: 6 },
  extraLabel: { fontSize: 13, alignSelf: 'flex-start' },
  priceRow: { flexDirection: 'row', alignItems: 'center' },
  price: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, minHeight: 44, width: 120, gap: 4 },
  symbol: { fontSize: 16 },
  // minWidth 0: a browser's text field is wider than the box otherwise
  priceInput: { flex: 1, minWidth: 0, width: '100%', fontSize: 16, paddingVertical: 8, textAlign: 'center' },
  note: { fontSize: 13, textAlign: 'center', marginTop: 16 },
  actions: { paddingHorizontal: 20, paddingBottom: 16, paddingTop: 8, gap: 4 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkLabel: { fontSize: 14 },
});
