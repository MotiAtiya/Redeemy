import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  I18nManager,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CategorySelector } from '@/components/redeemy/CategorySelector';
import { ChoiceCards } from '@/components/redeemy/ChoiceCards';
import { ChoiceChips } from '@/components/redeemy/ChoiceChips';
import { CurrencyPicker } from '@/components/redeemy/CurrencyPicker';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { ServiceAutocomplete } from '@/components/redeemy/ServiceAutocomplete';
import { StepDatePicker } from '@/components/redeemy/StepDatePicker';
import { StepFormScreen } from '@/components/redeemy/StepFormScreen';
import type { AppColors } from '@/constants/colors';
import { parseAmountToAgot } from '@/constants/currencies';
import { SUBSCRIPTION_CATEGORIES } from '@/constants/subscriptionCategories';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useFormExitConfirmation } from '@/hooks/useFormExitConfirmation';
import { useStepAnimation } from '@/hooks/useStepAnimation';
import { addMonths, startOfDay } from '@/lib/dateUtils';
import { exitScreen } from '@/lib/exitScreen';
import { createSubscription, updateSubscription } from '@/lib/firestoreSubscriptions';
import { formatCurrency } from '@/lib/formatCurrency';
import { formatDate } from '@/lib/formatDate';
import {
  DEFAULT_REVIEW_MONTHS,
  REVIEW_MONTHS,
  answersFromSubscription,
  defaultNextCharge,
  defaultPeriodEnd,
  hasPeriodicReview,
  subscriptionDetails,
  type Billing,
  type Offer,
  type Term,
} from '@/lib/subscriptionForm';
import { textStart } from '@/lib/textStart';
import { useAuthStore } from '@/stores/authStore';
import { CURRENCY_SYMBOLS, useSettingsStore, type CurrencyCode } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { showToast } from '@/stores/toastStore';
import { useUIStore } from '@/stores/uiStore';
import type { Subscription } from '@/types/subscriptionTypes';

type StepId = 'serviceName' | 'category' | 'billing' | 'price' | 'offer' | 'term' | 'summary';

function getSteps(billing: Billing, categoryChosen: boolean): StepId[] {
  return [
    'serviceName',
    ...(categoryChosen ? (['category'] as const) : []),
    'billing',
    ...(billing === 'free' ? [] : (['price', 'offer', 'term'] as const)),
    'summary',
  ];
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

function makeStyles(colors: AppColors, isRTL: boolean) {
  return StyleSheet.create({
    stepScroll: { flex: 1 },
    stepContent: { padding: 24, paddingBottom: 16, flexGrow: 1 },
    stepTitle: {
      fontSize: 26,
      fontWeight: '700',
      color: colors.textPrimary,
      alignSelf: 'flex-start',
      marginBottom: 16,
    },
    stepSub: {
      fontSize: 15,
      color: colors.textSecondary,
      marginTop: -8,
      marginBottom: 20,
      lineHeight: 22,
      ...textStart,
    },
    continueBtn: {
      height: 54,
      borderRadius: 14,
      backgroundColor: colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 4,
    },
    continueBtnDisabled: { backgroundColor: colors.separator },
    continueBtnText: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
    amountInputContainer: {
      height: 64,
      flexDirection: 'row',
      direction: 'ltr',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.separator,
      borderRadius: 12,
      paddingHorizontal: 16,
      backgroundColor: colors.background,
      gap: 6,
    },
    amountSymbol: {
      fontSize: 20,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    amountInput: {
      flex: 1,
      fontSize: 28,
      fontWeight: '500',
      color: colors.textPrimary,
      textAlign: 'left',
    },
    monthlyBreakdown: {
      fontSize: 13,
      color: colors.textSecondary,
      marginTop: 6,
      alignSelf: 'flex-start',
    },
    summaryCard: {
      borderRadius: 16,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.separator,
      overflow: 'hidden',
      direction: 'ltr',
    },
    summaryRow: {
      flexDirection: isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.separator,
      gap: 12,
    },
    summaryRowLast: { borderBottomWidth: 0 },
    summaryLabel: {
      fontSize: 13,
      color: colors.textTertiary,
      fontWeight: '500',
      width: 110,
      textAlign: isRTL ? 'right' : 'left',
    },
    summaryValue: {
      flex: 1,
      fontSize: 15,
      color: colors.textPrimary,
      fontWeight: '500',
      textAlign: 'left',
    },
    summaryAmountValue: {
      fontSize: 22,
      fontWeight: '700',
      color: colors.primary,
    },
    notesLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textTertiary,
      alignSelf: 'flex-start',
      marginTop: 20,
      marginBottom: 4,
    },
    notesInput: {
      borderWidth: 1,
      borderColor: colors.separator,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      fontSize: 15,
      color: colors.textPrimary,
      backgroundColor: colors.background,
      textAlign: isRTL ? 'right' : 'left',
      minHeight: 80,
      textAlignVertical: 'top',
      marginTop: 12,
    },
    categoryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 20,
      padding: 14,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.separator,
    },
    categoryRowContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    categoryRowTitle: {
      fontSize: 15,
      color: colors.textPrimary,
      fontWeight: '500',
    },
    categoryRowLabel: {
      fontSize: 15,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    fieldLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
      alignSelf: 'flex-start',
      marginTop: 20,
      marginBottom: 8,
    },
    firstFieldLabel: { marginTop: 4 },
    review: { marginTop: 4 },
  });
}

// ---------------------------------------------------------------------------
// Main screen
// ---------------------------------------------------------------------------

export default function AddSubscriptionScreen() {
  const { t } = useTranslation();
  const { subscriptionId } = useLocalSearchParams<{ subscriptionId?: string }>();
  const ready = useSubscriptionsStore((s) => !subscriptionId || s.subscriptions.some((item) => item.id === subscriptionId));
  // The form is pre-filled once, on mount, so an edit must wait for its item.
  if (!ready) return <MissingItem feature="subscriptions" message={t('subscription.notFound')} />;
  return <AddSubscriptionForm />;
}

function toInput(agorot: number | undefined): string {
  return agorot ? (agorot / 100).toFixed(2) : '';
}

function AddSubscriptionForm() {
  const { subscriptionId } = useLocalSearchParams<{ subscriptionId?: string }>();
  const colors = useAppTheme();
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const styles = useMemo(() => makeStyles(colors, isRTL), [colors, isRTL]);

  // The subscription as it was when the form opened
  const [existing] = useState(() =>
    subscriptionId ? useSubscriptionsStore.getState().subscriptions.find((s) => s.id === subscriptionId) : undefined,
  );
  const [saved] = useState(() => (existing ? answersFromSubscription(existing) : undefined));

  // ---------------------------------------------------------------------------
  // Form state
  // ---------------------------------------------------------------------------

  const [serviceName, setServiceName] = useState(existing?.serviceName ?? '');
  const [category, setCategory] = useState(existing?.category ?? 'other');
  const [currency, setCurrency] = useState<CurrencyCode>(
    () => existing?.currency ?? useSettingsStore.getState().currency,
  );
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const [billing, setBilling] = useState<Billing>(saved?.billing ?? 'monthly');
  const [amountInput, setAmountInput] = useState(toInput(saved?.amountAgorot));
  const [offer, setOffer] = useState<Offer>(saved?.offer ?? 'regular');
  const [discountInput, setDiscountInput] = useState(toInput(saved?.discountAgorot));
  const [storedTerm, setTerm] = useState<Term>(saved?.term ?? 'open');
  const [reviewMonths, setReviewMonths] = useState(saved?.reviewMonths ?? DEFAULT_REVIEW_MONTHS);

  // Dates stay undefined until chosen, so the suggestion can follow the other answers
  const [chosenNextCharge, setNextCharge] = useState(saved?.nextCharge);
  const [chosenDiscountEnd, setDiscountEnd] = useState(saved?.discountEnd);
  const [chosenTermEnd, setTermEnd] = useState(saved?.termEnd);

  const isAnnual = billing === 'annual';
  // A yearly subscription has no separate commitment: the year is the commitment
  const term: Term = isAnnual && storedTerm === 'commitment' ? 'open' : storedTerm;
  const nextCharge = chosenNextCharge ?? defaultNextCharge(billing, offer);
  const discountEnd = chosenDiscountEnd ?? (isAnnual ? nextCharge : defaultPeriodEnd());
  const termEnd = chosenTermEnd ?? defaultPeriodEnd();

  const [saving, setSaving] = useState(false);

  // ---------------------------------------------------------------------------
  // Steps
  // ---------------------------------------------------------------------------

  const [currentStepId, setCurrentStepId] = useState<StepId>('serviceName');
  const [categoryChosen, setCategoryChosen] = useState(false);
  const { fadeAnim, slideAnim, animateTransition } = useStepAnimation();
  const summaryScrollRef = useRef<ScrollView>(null);

  const steps = getSteps(billing, categoryChosen);
  const currentStepIndex = steps.indexOf(currentStepId);

  useFormExitConfirmation(!existing && !saving && (serviceName.trim().length > 0 || currentStepIndex > 0));

  function goNext() {
    const next = steps[currentStepIndex + 1];
    if (next) animateTransition('forward', () => setCurrentStepId(next));
  }

  function goBack() {
    const previous = steps[currentStepIndex - 1];
    if (!previous) return exitScreen();
    animateTransition('back', () => {
      setCurrentStepId(previous);
      if (currentStepId === 'category') setCategoryChosen(false);
    });
  }

  function handleTapCategoryRow() {
    animateTransition('forward', () => {
      setCategoryChosen(true);
      setCurrentStepId('category');
    });
  }

  // ---------------------------------------------------------------------------
  // Validation
  // ---------------------------------------------------------------------------

  const amountAgorot = parseAmountToAgot(amountInput);
  const discountAgorot = parseAmountToAgot(discountInput);
  const isFree = billing === 'free';
  const nameValid = serviceName.trim().length > 0;
  const priceValid = isFree || amountAgorot > 0;
  const offerValid = isFree || offer !== 'discount' || discountAgorot > 0;
  const formComplete = nameValid && priceValid && offerValid;

  const canContinue =
    currentStepId === 'serviceName' ? nameValid
    : currentStepId === 'price' ? priceValid
    : currentStepId === 'offer' ? offerValid
    : true;

  // ---------------------------------------------------------------------------
  // Save
  // ---------------------------------------------------------------------------

  async function handleSave() {
    const { currentUser } = useAuthStore.getState();
    if (!currentUser || !formComplete) return;
    if (useUIStore.getState().offlineMode) {
      Alert.alert(t('offline.title'), t('offline.cannotSave'), [{ text: t('common.ok') }]);
      return;
    }
    const store = useSubscriptionsStore.getState();
    const { familyId, subscriptionReminderDays } = useSettingsStore.getState();
    const details = subscriptionDetails(
      {
        serviceName, category, currency, notes, billing, amountAgorot, offer, discountAgorot,
        nextCharge, discountEnd, term, termEnd, reviewMonths,
      },
      existing,
      subscriptionReminderDays,
    );
    setSaving(true);

    const tempId = `temp-${Date.now()}`;
    try {
      if (existing) {
        // Ownership fields are never part of an edit: the item stays its creator's.
        store.updateSubscription(existing.id, details);
        await updateSubscription(existing.id, details);
        showToast(t('toasts.updated.subscription'));
      } else {
        const data: Omit<Subscription, 'id' | 'createdAt' | 'updatedAt'> = {
          userId: currentUser.uid,
          ...details,
          ...(familyId
            ? { familyId, createdBy: currentUser.uid, createdByName: currentUser.displayName ?? currentUser.email?.split('@')[0] ?? 'Member' }
            : {}),
        };
        const now = new Date();
        store.addSubscription({ ...data, id: tempId, createdAt: now, updatedAt: now });
        await createSubscription(data);
        store.removeSubscription(tempId);
        showToast(t('toasts.created.subscription'));
      }
      exitScreen();
    } catch (err) {
      if (existing) store.updateSubscription(existing.id, existing);
      else store.removeSubscription(tempId);
      setSaving(false);
      const message = err instanceof Error ? err.message : String(err);
      Alert.alert(t('addSubscription.error.save'), message || t('addSubscription.error.saveMessage'));
    }
  }

  // ---------------------------------------------------------------------------
  // Step renderers
  // ---------------------------------------------------------------------------

  const symbol = CURRENCY_SYMBOLS[currency];
  const period = isAnnual ? 'annual' : 'monthly';
  const today = startOfDay(new Date());
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

  function renderStep(title: string, sub: string | null, children: ReactNode) {
    return (
      <ScrollView style={styles.stepScroll} contentContainerStyle={styles.stepContent} keyboardShouldPersistTaps="handled">
        <Text style={styles.stepTitle}>{title}</Text>
        {sub && <Text style={styles.stepSub}>{sub}</Text>}
        {children}
      </ScrollView>
    );
  }

  function renderAmountInput(value: string, onChange: (value: string) => void, label: string, autoFocus = false) {
    return (
      <View style={styles.amountInputContainer}>
        <Text style={styles.amountSymbol}>{symbol}</Text>
        <TextInput
          style={styles.amountInput}
          placeholder="0.00"
          placeholderTextColor={colors.textTertiary}
          keyboardType="decimal-pad"
          value={value}
          onChangeText={onChange}
          autoFocus={autoFocus}
          accessibilityLabel={label}
        />
      </View>
    );
  }

  function renderDate(label: string, value: Date, onChange: (date: Date) => void, earliest: Date) {
    return (
      <>
        <Text style={styles.fieldLabel}>{label}</Text>
        <StepDatePicker
          value={value}
          onChange={onChange}
          isActive={false}
          // A date that already passed may stay as it is in an edit
          minimumDate={value < earliest ? value : earliest}
        />
      </>
    );
  }

  function renderServiceNameStep() {
    const categoryObj = SUBSCRIPTION_CATEGORIES.find((c) => c.id === category);
    return (
      <ScrollView style={styles.stepScroll} contentContainerStyle={styles.stepContent} keyboardShouldPersistTaps="handled">
        <Text style={styles.stepTitle}>{t('addSubscription.step.serviceName')}</Text>
        <ServiceAutocomplete
          value={serviceName}
          onChange={setServiceName}
          onSelectSuggestion={(_name, categoryId) => { if (categoryId) setCategory(categoryId); }}
          autoFocus
        />
        <TouchableOpacity style={styles.categoryRow} onPress={handleTapCategoryRow}>
          <Text style={styles.categoryRowTitle}>{t('addCredit.category')}</Text>
          <View style={styles.categoryRowContent}>
            {categoryObj && <Ionicons name={categoryObj.icon} size={18} color={colors.textSecondary} />}
            <Text style={styles.categoryRowLabel}>{t('subscriptions.category.' + category)}</Text>
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.textTertiary} />
          </View>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  function renderCategoryStep() {
    return (
      <ScrollView style={styles.stepScroll} contentContainerStyle={styles.stepContent} keyboardShouldPersistTaps="handled">
        <Text style={styles.stepTitle}>{t('addSubscription.step.category')}</Text>
        <CategorySelector
          categories={SUBSCRIPTION_CATEGORIES}
          selected={category}
          onSelect={setCategory}
          labelFor={(id) => t('subscriptions.category.' + id)}
        />
      </ScrollView>
    );
  }

  function renderBillingStep() {
    return renderStep(t('addSubscription.step.billing'), null, (
      <ChoiceCards<Billing>
        options={(['monthly', 'annual', 'free'] as const).map((value) => ({
          value,
          title: t(`addSubscription.billing.${value}`),
          description: t(`addSubscription.billing.${value}Desc`),
        }))}
        selected={billing}
        onSelect={setBilling}
      />
    ));
  }

  function renderPriceStep() {
    const label = t(`addSubscription.price.${period}`);
    return renderStep(t('addSubscription.step.price'), t('addSubscription.price.sub'), (
      <>
        <Text style={[styles.fieldLabel, styles.firstFieldLabel]}>{label}</Text>
        {renderAmountInput(amountInput, setAmountInput, label, true)}
        <CurrencyPicker value={currency} onChange={setCurrency} />
        {isAnnual && amountAgorot > 0 && (
          <Text style={styles.monthlyBreakdown}>
            {t('addSubscription.price.perMonth', { amount: formatCurrency(Math.round(amountAgorot / 12), symbol) })}
          </Text>
        )}
        {renderDate(t('addSubscription.price.nextCharge'), nextCharge, setNextCharge, today)}
      </>
    ));
  }

  function renderOfferStep() {
    return renderStep(t('addSubscription.step.offer'), null, (
      <ChoiceCards<Offer>
        options={(['regular', 'trial', 'discount'] as const).map((value) => ({
          value,
          title: t(`addSubscription.offer.${value}`),
          description: t(`addSubscription.offer.${value}Desc`),
        }))}
        selected={offer}
        onSelect={setOffer}
        renderDetails={(value) => {
          if (value === 'trial') return renderDate(t('addSubscription.offer.trialEnd'), nextCharge, setNextCharge, tomorrow);
          if (value === 'discount') {
            const label = t(`addSubscription.offer.discountPrice_${period}`);
            return (
              <>
                <Text style={[styles.fieldLabel, styles.firstFieldLabel]}>{label}</Text>
                {renderAmountInput(discountInput, setDiscountInput, label)}
                {renderDate(t('addSubscription.offer.discountEnd'), discountEnd, setDiscountEnd, tomorrow)}
              </>
            );
          }
          return null;
        }}
      />
    ));
  }

  function renderTermStep() {
    const options: Term[] = isAnnual ? ['open', 'fixed'] : ['open', 'commitment', 'fixed'];
    return renderStep(t(`addSubscription.step.term_${period}`), null, (
      <ChoiceCards<Term>
        options={options.map((value) => ({
          value,
          title: t(`addSubscription.term.${period}.${value}`),
          description: t(`addSubscription.term.${period}.${value}Desc`),
        }))}
        selected={term}
        onSelect={setTerm}
        renderDetails={(value) =>
          isAnnual || value === 'open'
            ? null
            : renderDate(t(`addSubscription.term.monthly.${value}End`), termEnd, setTermEnd, tomorrow)
        }
      />
    ));
  }

  function renderSummaryStep() {
    const categoryObj = SUBSCRIPTION_CATEGORIES.find((c) => c.id === category);
    const date = (d: Date) => formatDate(d, dateFormat);
    const rows: [string, string][] = [[t('addSubscription.summary.service'), serviceName.trim()]];
    if (isFree) {
      rows.push([t('addSubscription.summary.price'), t('addSubscription.billing.free')]);
    } else {
      rows.push([t(`addSubscription.price.${period}`), formatCurrency(amountAgorot, symbol)]);
      if (offer === 'trial') rows.push([t('addSubscription.summary.now'), t('addSubscription.summary.trial', { date: date(nextCharge) })]);
      if (offer === 'discount') {
        rows.push([t('addSubscription.summary.now'), t('addSubscription.summary.discount', { price: formatCurrency(discountAgorot, symbol), date: date(discountEnd) })]);
      }
      rows.push([t('addSubscription.price.nextCharge'), date(nextCharge)]);
      const yearEnd = offer === 'trial' ? addMonths(nextCharge, 12) : nextCharge;
      rows.push([t('addSubscription.summary.term'), t(`addSubscription.summary.term_${period}_${term}`, { date: date(isAnnual ? yearEnd : termEnd) })]);
    }

    return (
      <ScrollView ref={summaryScrollRef} style={styles.stepScroll} contentContainerStyle={styles.stepContent} keyboardShouldPersistTaps="handled">
        <Text style={styles.stepTitle}>{t('addSubscription.step.summary')}</Text>
        <View style={styles.summaryCard}>
          {rows.map(([label, value], index) => (
            <View key={label} style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>{label}</Text>
              <Text style={[styles.summaryValue, index === 1 && !isFree && styles.summaryAmountValue]}>{value}</Text>
            </View>
          ))}
          <View style={[styles.summaryRow, styles.summaryRowLast]}>
            <Text style={styles.summaryLabel}>{t('addSubscription.summary.category')}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              {categoryObj && <Ionicons name={categoryObj.icon} size={16} color={colors.textSecondary} />}
              <Text style={styles.summaryValue}>{t('subscriptions.category.' + category)}</Text>
            </View>
          </View>
        </View>

        {hasPeriodicReview(billing, term) && (
          <View style={styles.review}>
            <Text style={styles.fieldLabel}>{t('addSubscription.review.label')}</Text>
            <ChoiceChips
              // Older subscriptions may have another interval; keep it selectable
              options={[...new Set([...REVIEW_MONTHS, reviewMonths])].sort((a, b) => a - b).map((value) => ({
                value,
                label: t('addSubscription.review.option', { count: value }),
              }))}
              selected={reviewMonths}
              onSelect={setReviewMonths}
            />
          </View>
        )}

        <Text style={styles.notesLabel}>{t('addSubscription.summary.notes')}</Text>
        <TextInput
          style={styles.notesInput}
          placeholder={t('addSubscription.notesPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          multiline
          value={notes}
          onChangeText={setNotes}
          returnKeyType="done"
          onFocus={() => {
            const sub = Keyboard.addListener('keyboardDidShow', () => {
              summaryScrollRef.current?.scrollToEnd({ animated: true });
              sub.remove();
            });
          }}
        />
      </ScrollView>
    );
  }

  const renderers: Record<StepId, () => ReactNode> = {
    serviceName: renderServiceNameStep,
    category: renderCategoryStep,
    billing: renderBillingStep,
    price: renderPriceStep,
    offer: renderOfferStep,
    term: renderTermStep,
    summary: renderSummaryStep,
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const isSummary = currentStepId === 'summary';
  const buttonEnabled = isSummary ? formComplete && !saving : canContinue;

  return (
    <StepFormScreen
      title={existing ? t('addSubscription.titleEdit') : t('addSubscription.title')}
      onBack={goBack}
      isFirstStep={currentStepIndex === 0}
      totalSteps={steps.length}
      currentStepIndex={currentStepIndex}
      fadeAnim={fadeAnim}
      slideAnim={slideAnim}
      onSave={existing && formComplete ? handleSave : undefined}
      isSaving={saving}
      footerButton={
        <TouchableOpacity
          style={[styles.continueBtn, !buttonEnabled && !saving && styles.continueBtnDisabled]}
          onPress={isSummary ? handleSave : goNext}
          disabled={!buttonEnabled}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.continueBtnText}>{isSummary ? t('addSubscription.save') : t('addCredit.continue')}</Text>
          )}
        </TouchableOpacity>
      }
    >
      {renderers[currentStepId]()}
    </StepFormScreen>
  );
}
