import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { documentTypeInfo } from '@/constants/documentTypes';
import { useAppTheme } from '@/hooks/useAppTheme';
import { formatCurrency, parseAmountToAgot } from '@/lib/formatCurrency';
import { formatDate } from '@/lib/formatDate';
import { formatHebrewDate } from '@/lib/hebrewDate';
import { resolveHebrewDate } from '@/lib/hebrewDateInput';
import type { Calendar } from '@/lib/occasionForm';
import { canSaveQuick, providerLabel, quickIcon, quickMissing, type QuickAnswer, type QuickItem } from '@/lib/quickStart';
import { isolate, textStart } from '@/lib/textStart';
import { CURRENCY_SYMBOLS, useSettingsStore } from '@/stores/settingsStore';
import { ChoiceChips } from '../ChoiceChips';
import { FormField } from '../FormField';
import { FormSwitch } from '../FormSwitch';
import { HebrewDatePicker } from '../HebrewDatePicker';
import { PrimaryButton } from '../PrimaryButton';
import { StepDatePicker } from '../StepDatePicker';
import { StoreAutocomplete } from '../StoreAutocomplete';
import { StepLayout } from './StepLayout';
import { TextButton } from './TextButton';
import { useQuickNames } from './useQuickNames';

type InnerView = Parameters<View['measureLayout']>[0];

const SETTLE_MS = 60;
const SOMEONE_ELSE = '\u0000';

interface Props {
  items: QuickItem[];
  answers: Record<string, QuickAnswer>;
  onAnswer: (id: string, change: Partial<QuickAnswer>) => void;
  open: string | null;
  onOpen: (id: string | null) => void;
  /** Names to choose a document's owner from. Null: a new user's own papers, not asked. */
  household: string[] | null;
  onBack: () => void;
  onSave: () => void;
  saving: boolean;
}

/** One card per ticked item, one of them open: only what its reminder needs. */
export function QuickFill({ items, answers, onAnswer, open, onOpen, household, onBack, onSave, saving }: Props) {
  const colors = useAppTheme();
  const { t, i18n } = useTranslation();
  const { itemName } = useQuickNames();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const symbol = CURRENCY_SYMBOLS[useSettingsStore((s) => s.currency)];
  const scroll = useRef<ScrollView>(null);
  const cards = useRef<Record<string, View | null>>({});

  const isComplete = (item: QuickItem) => quickMissing(item, answers[item.id]) === null;
  const done = items.filter(isComplete).length;
  const savable = items.filter((item) => canSaveQuick(item, answers[item.id])).length;
  // The next one that still needs something, after the open card
  const next = items.slice(items.findIndex((item) => item.id === open) + 1).find((item) => !isComplete(item));

  // The open card comes into view, also when the ones above it closed
  useEffect(() => {
    if (!open) return;
    // Measured once the cards above have settled: browsers don't report a card that only moved
    const timer = setTimeout(() => {
      // React Native's types leave getInnerViewRef out
      const content = (scroll.current as unknown as { getInnerViewRef?: () => InnerView | null } | null)?.getInnerViewRef?.();
      if (!content) return;
      cards.current[open]?.measureLayout(
        content,
        (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }),
      );
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [open]);

  const label = (text: string) => <Text style={[styles.label, { color: colors.textSecondary }]}>{text}</Text>;

  function priceRow(item: QuickItem, question: string) {
    return (
      <View style={styles.priceRow}>
        <View style={styles.fill}>{label(question)}</View>
        <View style={[styles.price, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Text style={[styles.symbol, { color: colors.textSecondary }]}>{symbol}</Text>
          <TextInput
            style={[styles.priceInput, { color: colors.textPrimary }]}
            value={answers[item.id].price}
            onChangeText={(price) => onAnswer(item.id, { price })}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textTertiary}
            accessibilityLabel={`${itemName(item)}: ${question}`}
          />
        </View>
      </View>
    );
  }

  function dateField(item: QuickItem, question: string, limits: { minimumDate?: Date; maximumDate?: Date } = {}) {
    return (
      <View>
        {label(question)}
        <StepDatePicker
          value={answers[item.id].date}
          onChange={(date) => onAnswer(item.id, { date })}
          onClear={() => onAnswer(item.id, { date: null })}
          label={`${itemName(item)}: ${question}`}
          {...limits}
        />
      </View>
    );
  }

  function documentBody(item: Extract<QuickItem, { kind: 'document' }>) {
    const answer = answers[item.id];
    if (documentTypeInfo(item.type).owner === 'vehicle') {
      return (
        <View>
          {label(t('quickAdd.fill.car'))}
          <FormField
            value={answer.name}
            onChangeText={(name) => onAnswer(item.id, { name })}
            label={t('quickAdd.fill.car')}
            placeholder={t('quickAdd.fill.carPlaceholder')}
          />
        </View>
      );
    }
    if (!household) return null;
    return (
      <View style={styles.group}>
        <View>
          {label(t('quickAdd.fill.whose'))}
          <ChoiceChips
            label={`${itemName(item)}: ${t('quickAdd.fill.whose')}`}
            options={[...household.map((name) => ({ value: name, label: name })), { value: SOMEONE_ELSE, label: t('quickAdd.fill.someoneElse') }]}
            selected={answer.otherName ? SOMEONE_ELSE : answer.name || null}
            onSelect={(value) => onAnswer(item.id, value === SOMEONE_ELSE ? { name: '', otherName: true } : { name: value, otherName: false })}
            wrap
          />
        </View>
        {answer.otherName && (
          <FormField
            value={answer.name}
            onChangeText={(name) => onAnswer(item.id, { name })}
            label={t('quickAdd.fill.whose')}
            placeholder={t('quickAdd.fill.otherPlaceholder')}
            autoFocus
            autoCapitalize="words"
          />
        )}
      </View>
    );
  }

  function body(item: QuickItem) {
    const answer = answers[item.id];
    switch (item.kind) {
      case 'document':
        return <>{documentBody(item)}{dateField(item, t('quickAdd.fill.validUntil'))}</>;
      case 'group':
        return (
          <>
            <View>
              {label(t('quickAdd.fill.provider'))}
              <ChoiceChips
                label={`${itemName(item)}: ${t('quickAdd.fill.provider')}`}
                options={item.group.providers.map((p, value) => ({ value, label: providerLabel(p, i18n.language) }))}
                selected={answer.provider}
                onSelect={(provider) => onAnswer(item.id, { provider })}
                wrap
              />
            </View>
            {priceRow(item, t('quickAdd.fill.perMonth'))}
          </>
        );
      case 'service':
        return priceRow(item, t('quickAdd.fill.perMonth'));
      case 'birthday':
        return (
          <>
            <View>
              {label(t('quickAdd.fill.whose'))}
              <FormField
                value={answer.name}
                onChangeText={(name) => onAnswer(item.id, { name })}
                label={`${itemName(item)}: ${t('quickAdd.fill.whose')}`}
                placeholder={t('quickAdd.fill.birthdayPlaceholder')}
                autoCapitalize="words"
              />
            </View>
            <View>
              {label(t('quickAdd.fill.calendar'))}
              <ChoiceChips<Calendar>
                label={t('quickAdd.fill.calendar')}
                options={[
                  { value: 'gregorian', label: t('quickAdd.fill.gregorian') },
                  { value: 'hebrew', label: t('quickAdd.fill.hebrew') },
                ]}
                selected={answer.calendar}
                onSelect={(calendar) => onAnswer(item.id, { calendar })}
              />
            </View>
            {answer.calendar === 'hebrew' ? (
              <View>
                {label(t('quickAdd.fill.birthDate'))}
                <HebrewDatePicker value={answer.hebrew} onChange={(hebrew) => onAnswer(item.id, { hebrew })} />
              </View>
            ) : dateField(item, t('quickAdd.fill.birthDate'), { maximumDate: new Date() })}
          </>
        );
      case 'credit':
        return (
          <>
            <View style={styles.above}>
              {label(t('quickAdd.fill.store'))}
              <StoreAutocomplete value={answer.name} onChange={(name) => onAnswer(item.id, { name })} placeholder={t('quickAdd.fill.storePlaceholder')} />
            </View>
            {priceRow(item, t('quickAdd.fill.left'))}
            {/* A credit that is over has nothing left to use, as in its form */}
            {!answer.noExpiry && dateField(item, t('quickAdd.fill.validUntil'), { minimumDate: new Date() })}
            <FormSwitch label={t('badge.noExpiry')} value={answer.noExpiry} onChange={(noExpiry) => onAnswer(item.id, { noExpiry })} />
          </>
        );
    }
  }

  /** What was answered so far, under the name of a closed card. */
  function summary(item: QuickItem): string {
    const answer = answers[item.id];
    const agorot = parseAmountToAgot(answer.price);
    const price = agorot > 0 ? formatCurrency(agorot, symbol) : '';
    const until = answer.date ? t('quickAdd.fill.until', { date: formatDate(answer.date, dateFormat) }) : '';
    const parts = (() => {
      switch (item.kind) {
        case 'document': return [answer.name.trim(), until];
        case 'group': return [answer.provider === null ? '' : providerLabel(item.group.providers[answer.provider], i18n.language), price && t('quickAdd.fill.monthly', { price })];
        case 'service': return [price && t('quickAdd.fill.monthly', { price })];
        case 'birthday': {
          const hebrew = answer.calendar === 'hebrew' ? resolveHebrewDate(answer.hebrew).date : undefined;
          return [answer.name.trim(), answer.calendar === 'hebrew' ? hebrew && formatHebrewDate(hebrew) : answer.date && formatDate(answer.date, dateFormat)];
        }
        case 'credit': return [answer.name.trim() && isolate(answer.name.trim()), price, answer.noExpiry ? t('badge.noExpiry') : until];
      }
    })();
    return parts.filter(Boolean).join(', ');
  }

  return (
    <StepLayout
      onBack={onBack}
      headerEnd={items.length > 1 ? (
        <Text style={[styles.progress, { color: colors.textSecondary }]}>
          {t('quickAdd.fill.progress', { done, total: items.length })}
        </Text>
      ) : undefined}
      title={t('quickAdd.fill.title')}
      subtitle={t('quickAdd.fill.subtitle')}
      scrollRef={scroll}
      footer={
        <>
          {next ? (
            <PrimaryButton label={t('quickAdd.fill.next', { name: isolate(itemName(next)) })} onPress={() => onOpen(next.id)} disabled={saving} />
          ) : (
            <PrimaryButton
              label={savable > 0 ? t('quickAdd.fill.save', { count: savable }) : t('common.save')}
              onPress={onSave}
              disabled={savable === 0}
              loading={saving}
              loadingLabel={t('common.saving')}
            />
          )}
          {next && savable > 0 && (
            <TextButton label={saving ? t('common.saving') : t('quickAdd.fill.stop')} onPress={onSave} disabled={saving} />
          )}
        </>
      }
    >
      <View style={styles.cards}>
        {items.map((item) => {
          const isOpen = item.id === open;
          const text = summary(item);
          const complete = isComplete(item);
          return (
            <View
              key={item.id}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: isOpen ? colors.primary : colors.separator }]}
              ref={(card) => { cards.current[item.id] = card; }}
            >
              <TouchableOpacity
                style={styles.head}
                onPress={() => onOpen(isOpen ? null : item.id)}
                accessibilityRole="button"
                aria-expanded={isOpen}
                accessibilityLabel={text && !isOpen ? `${itemName(item)}, ${text}` : itemName(item)}
              >
                <Ionicons name={quickIcon(item)} size={22} color={colors.primary} />
                <View style={styles.fill}>
                  <Text style={[styles.name, { color: colors.textPrimary }]}>{itemName(item)}</Text>
                  {!isOpen && !!text && <Text style={[styles.summary, { color: colors.textSecondary }]}>{text}</Text>}
                </View>
                {!isOpen && (complete ? (
                  <View style={[styles.check, { backgroundColor: colors.primary }]}>
                    <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
                  </View>
                ) : <Ionicons name="chevron-down" size={18} color={colors.iconInactive} />)}
              </TouchableOpacity>
              {isOpen && <View style={styles.body}>{body(item)}</View>}
            </View>
          );
        })}
      </View>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  progress: { fontSize: 14, fontWeight: '600' },
  cards: { gap: 8, marginTop: 14 },
  card: { borderRadius: 16, borderWidth: 1 },
  head: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 8 },
  name: { fontSize: 16, lineHeight: 22, fontWeight: '600', ...textStart },
  summary: { fontSize: 13, lineHeight: 18, ...textStart },
  check: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 14, paddingBottom: 14, gap: 12 },
  group: { gap: 8 },
  // The store suggestions open over what is under them
  above: { zIndex: 1 },
  label: { fontSize: 14, marginBottom: 6, alignSelf: 'flex-start' },
  priceRow: { flexDirection: 'row', alignItems: 'center' },
  price: {
    flexDirection: 'row', direction: 'ltr', alignItems: 'center', gap: 6, width: 124, height: 46,
    borderWidth: 1, borderRadius: 12, paddingHorizontal: 12,
  },
  symbol: { fontSize: 16 },
  // minWidth 0: a browser's text field is wider than the box otherwise
  priceInput: { flex: 1, minWidth: 0, width: '100%', height: '100%', fontSize: 16, fontWeight: '600', textAlign: 'left' },
});
