import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { documentTypeInfo } from '@/constants/documentTypes';
import { useAppTheme } from '@/hooks/useAppTheme';
import { createDocument, updateDocument } from '@/lib/firestoreDocuments';
import { createSubscription, updateSubscription } from '@/lib/firestoreSubscriptions';
import { parseAmountToAgot } from '@/lib/formatCurrency';
import {
  QUICK_DOCUMENTS,
  QUICK_GROUPS,
  QUICK_SERVICES,
  providerLabel,
  quickDocumentDetails,
  quickSubscriptionDetails,
  type QuickGroup,
} from '@/lib/quickStart';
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
import { ChoiceChips } from '../ChoiceChips';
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
  const { t, i18n } = useTranslation();
  const currency = useSettingsStore((s) => s.currency);
  const symbol = CURRENCY_SYMBOLS[currency];

  // A picked document waits for its date; a picked service for its price
  const [documents, setDocuments] = useState<Partial<Record<DocumentType, Date | null>>>({});
  const [services, setServices] = useState<Record<string, string>>({});
  // A picked household bill waits for its provider (an index into the group's list) and its price
  const [groups, setGroups] = useState<Partial<Record<QuickGroup['id'], { provider: number | null; price: string }>>>({});
  const [saving, setSaving] = useState(false);

  const readyDocuments = QUICK_DOCUMENTS.filter((type) => documents[type]);
  const readyServices = QUICK_SERVICES.filter((name) => parseAmountToAgot(services[name] ?? '') > 0);
  const readyGroups = QUICK_GROUPS.filter((g) => {
    const picked = groups[g.id];
    return picked != null && picked.provider != null && parseAmountToAgot(picked.price) > 0;
  });
  const count = readyDocuments.length + readyGroups.length + readyServices.length;

  /** The saved name, e.g. "HOT Internet": the group's wording around the provider's name. */
  function groupServiceName(group: QuickGroup): string {
    const provider = group.providers[groups[group.id]!.provider!];
    return t(`quickStart.groups.${group.id}.name`, { provider: providerLabel(provider, i18n.language) });
  }

  function toggleGroup(id: QuickGroup['id']) {
    setGroups((g) => {
      const next = { ...g };
      if (id in next) delete next[id];
      else next[id] = { provider: null, price: '' };
      return next;
    });
  }

  function updateGroup(id: QuickGroup['id'], change: Partial<{ provider: number; price: string }>) {
    setGroups((g) => ({ ...g, [id]: { ...g[id]!, ...change } }));
  }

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
      ...readyGroups.map((group) =>
        saveItem<Subscription>({
          existing: undefined,
          details: quickSubscriptionDetails(
            groupServiceName(group),
            parseAmountToAgot(groups[group.id]!.price),
            currency,
            subscriptionReminderDays,
            new Date(),
            group.category,
          ),
          store: { add: subs.addSubscription, update: subs.updateSubscription, remove: subs.removeSubscription },
          create: createSubscription,
          update: updateSubscription,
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

  /** Filled once the item has what its reminder needs; outlined in green while it is still waiting. */
  function check(on: boolean, picked = on) {
    return (
      <View
        style={[
          styles.check,
          on ? { backgroundColor: colors.primary, borderColor: colors.primary } : { borderColor: picked ? colors.primary : colors.border },
        ]}
      >
        {on && <Ionicons name="checkmark" size={16} color={colors.onPrimary} />}
      </View>
    );
  }

  function priceField(name: string, value: string, onChange: (text: string) => void, autoFocus = false) {
    return (
      <View style={styles.priceRow}>
        <View style={styles.fill}>
          <Text style={[styles.extraLabel, { color: colors.textSecondary }]}>{t('quickStart.perMonth')}</Text>
        </View>
        <View style={[styles.price, { borderColor: colors.border, backgroundColor: colors.background }]}>
          <Text style={[styles.symbol, { color: colors.textSecondary }]}>{symbol}</Text>
          <TextInput
            style={[styles.priceInput, { color: colors.textPrimary }]}
            value={value}
            onChangeText={onChange}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textTertiary}
            accessibilityLabel={t('quickStart.priceOf', { name })}
            autoFocus={autoFocus}
          />
        </View>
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
                  {check(!!documents[type], picked)}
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
          {QUICK_GROUPS.map((group, index) => {
            const picked = groups[group.id];
            const label = t(`quickStart.groups.${group.id}.label`);
            const provider = picked?.provider != null ? providerLabel(group.providers[picked.provider], i18n.language) : null;
            return (
              <View key={group.id} style={index > 0 && { borderTopWidth: 1, borderTopColor: colors.separator }}>
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => toggleGroup(group.id)}
                  accessibilityRole="checkbox"
                  aria-checked={!!picked}
                  accessibilityLabel={provider ? `${label}, ${provider}` : label}
                >
                  <Ionicons name={group.icon} size={20} color={colors.primary} />
                  <View style={[styles.fill, styles.labelRow]}>
                    <Text style={[styles.rowLabel, styles.centered, { color: colors.textPrimary }]}>{label}</Text>
                    {provider && <Text style={[styles.rowDetail, { color: colors.textSecondary }]}>· {provider}</Text>}
                  </View>
                  {check(readyGroups.includes(group), !!picked)}
                </TouchableOpacity>
                {picked && (
                  <View style={[styles.extra, styles.groupExtra]}>
                    <View style={styles.providers}>
                      <Text style={[styles.extraLabel, { color: colors.textSecondary }]}>{t('quickStart.provider')}</Text>
                      <ChoiceChips
                        label={t('quickStart.providerOf', { name: label })}
                        options={group.providers.map((p, i) => ({ value: i, label: providerLabel(p, i18n.language) }))}
                        selected={picked.provider}
                        onSelect={(value) => updateGroup(group.id, { provider: value })}
                        wrap
                      />
                    </View>
                    {priceField(label, picked.price, (text) => updateGroup(group.id, { price: text }))}
                  </View>
                )}
              </View>
            );
          })}
          {QUICK_SERVICES.map((name) => {
            const picked = name in services;
            return (
              <View key={name} style={{ borderTopWidth: 1, borderTopColor: colors.separator }}>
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
                  {check(readyServices.includes(name), picked)}
                </TouchableOpacity>
                {picked && <View style={styles.extra}>{priceField(name, services[name], (text) => setServices((s) => ({ ...s, [name]: text })), true)}</View>}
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
          loadingLabel={t('common.saving')}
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
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  centered: { alignSelf: 'center' },
  rowDetail: { fontSize: 14 },
  groupExtra: { gap: 12 },
  providers: { gap: 6 },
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
