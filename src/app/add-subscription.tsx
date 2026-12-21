import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams } from 'expo-router';
import { AmountInput } from '@/components/redeemy/AmountInput';
import { CategoryRow } from '@/components/redeemy/CategoryRow';
import { CategorySelector } from '@/components/redeemy/CategorySelector';
import { ChoiceCards } from '@/components/redeemy/ChoiceCards';
import { ChoiceChips } from '@/components/redeemy/ChoiceChips';
import { CurrencyPicker } from '@/components/redeemy/CurrencyPicker';
import { FieldLabel, FormStep } from '@/components/redeemy/FormStep';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { ServiceAutocomplete } from '@/components/redeemy/ServiceAutocomplete';
import { StepDatePicker } from '@/components/redeemy/StepDatePicker';
import { StepFormScreen } from '@/components/redeemy/StepFormScreen';
import { SummaryStep } from '@/components/redeemy/SummaryStep';
import { SUBSCRIPTION_CATEGORIES } from '@/constants/subscriptionCategories';
import { getCategoryForService } from '@/data/subscriptionServices';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useItemSave } from '@/hooks/useItemSave';
import { useStepForm } from '@/hooks/useStepForm';
import { addMonths, hasDayPassed, startOfDay } from '@/lib/dateUtils';
import { createSubscription, updateSubscription } from '@/lib/firestoreSubscriptions';
import { agotToInput, formatCurrency, parseAmountToAgot } from '@/lib/formatCurrency';
import { formatDate } from '@/lib/formatDate';
import { isLinkValid, normalizeLink } from '@/lib/links';
import { saveItem } from '@/lib/saveItem';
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
import { CURRENCY_SYMBOLS, useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';

type StepId = 'serviceName' | 'category' | 'billing' | 'price' | 'offer' | 'term' | 'summary';

const FALLBACK = '/(tabs)/subscriptions';
const DEFAULT_CATEGORY = 'other';

export default function AddSubscriptionScreen() {
  const { t } = useTranslation();
  const { subscriptionId } = useLocalSearchParams<{ subscriptionId?: string }>();
  const ready = useSubscriptionsStore((s) => !subscriptionId || s.subscriptions.some((item) => item.id === subscriptionId));
  // The form is filled once, when it opens, so an edit must wait for its item
  if (!ready) return <MissingItem feature="subscriptions" message={t('subscription.notFound')} />;
  return <AddSubscriptionForm subscriptionId={subscriptionId} />;
}

/** The stored answers. Bringing back an ended subscription starts from new dates where the old ones are over. */
function storedAnswers(subscription: Subscription) {
  const answers = answersFromSubscription(subscription);
  if (subscription.status === SubscriptionStatus.ACTIVE) return answers;
  const ifAhead = (date?: Date) => (date && !hasDayPassed(date) ? date : undefined);
  return { ...answers, nextCharge: ifAhead(answers.nextCharge), discountEnd: ifAhead(answers.discountEnd), termEnd: ifAhead(answers.termEnd) };
}

function AddSubscriptionForm({ subscriptionId }: { subscriptionId?: string }) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const [existing] = useState(() => useSubscriptionsStore.getState().subscriptions.find((s) => s.id === subscriptionId));
  const [saved] = useState(() => existing && storedAnswers(existing));

  const [serviceName, setServiceName] = useState(existing?.serviceName ?? '');
  const [chosenCategory, setCategory] = useState(existing?.category);
  const [currency, setCurrency] = useState(() =>
    // Prices from before currencies existed are in shekels, whatever the setting is now
    existing && !existing.isFree ? existing.currency ?? 'ILS' : useSettingsStore.getState().currency,
  );
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [link, setLink] = useState(existing?.link ?? '');

  const [billing, setBilling] = useState<Billing>(saved?.billing ?? 'monthly');
  const [amountInput, setAmountInput] = useState(agotToInput(saved?.amountAgorot));
  const [offer, setOffer] = useState<Offer>(saved?.offer ?? 'regular');
  const [discountInput, setDiscountInput] = useState(agotToInput(saved?.discountAgorot));
  const [chosenTerm, setTerm] = useState<Term>(saved?.term ?? 'open');
  const [reviewMonths, setReviewMonths] = useState(saved?.reviewMonths ?? DEFAULT_REVIEW_MONTHS);

  // Dates stay undefined until chosen, so the suggestion can follow the other answers
  const [chosenNextCharge, setNextCharge] = useState(saved?.nextCharge);
  const [chosenDiscountEnd, setDiscountEnd] = useState(saved?.discountEnd);
  const [chosenTermEnd, setTermEnd] = useState(saved?.termEnd);

  const isFree = billing === 'free';
  const isAnnual = billing === 'annual';
  const period = isAnnual ? 'annual' : 'monthly';
  // A yearly subscription has no separate commitment: the year is the commitment
  const term: Term = isAnnual && chosenTerm === 'commitment' ? 'open' : chosenTerm;
  const nextCharge = chosenNextCharge ?? defaultNextCharge(billing, offer);
  const discountEnd = chosenDiscountEnd ?? (isAnnual ? nextCharge : defaultPeriodEnd());
  const termEnd = chosenTermEnd ?? defaultPeriodEnd();

  const category = chosenCategory ?? getCategoryForService(serviceName) ?? DEFAULT_CATEGORY;
  const categoryIcon = SUBSCRIPTION_CATEGORIES.find((c) => c.id === category)?.icon;
  const symbol = CURRENCY_SYMBOLS[currency];
  const amountAgorot = parseAmountToAgot(amountInput);
  const discountAgorot = parseAmountToAgot(discountInput);

  const { saving, save } = useItemSave('subscription', !!existing, FALLBACK);
  const form = useStepForm<StepId>({
    steps: ['serviceName', 'billing', ...(isFree ? [] : (['price', 'offer', 'term'] as const)), 'summary'],
    isEditing: !!existing,
    values: [
      serviceName, chosenCategory, currency, notes, link, billing, amountInput, offer, discountInput,
      chosenTerm, reviewMonths, chosenNextCharge, chosenDiscountEnd, chosenTermEnd,
    ],
    saving,
    fallback: FALLBACK,
  });

  const hasName = serviceName.trim().length > 0;
  const hasPrice = isFree || amountAgorot > 0;
  const hasOffer = isFree || offer !== 'discount' || discountAgorot > 0;
  const answered: Record<StepId, boolean> = {
    serviceName: hasName,
    category: true,
    billing: true,
    price: hasPrice,
    offer: hasOffer,
    term: true,
    summary: hasName && hasPrice && hasOffer && isLinkValid(link),
  };

  function changeName(name: string) {
    setServiceName(name);
    if (chosenCategory === DEFAULT_CATEGORY) setCategory(undefined); // Let the new name decide
  }

  function handleSave() {
    const store = useSubscriptionsStore.getState();
    void save(() =>
      saveItem<Subscription>({
        existing,
        details: {
          ...subscriptionDetails(
            {
              serviceName, category, currency, notes, billing, amountAgorot, offer, discountAgorot,
              nextCharge, discountEnd, term, termEnd, reviewMonths,
            },
            existing,
            useSettingsStore.getState().subscriptionReminderDays,
          ),
          link: normalizeLink(link) ?? undefined,
        },
        store: { add: store.addSubscription, update: store.updateSubscription, remove: store.removeSubscription },
        create: createSubscription,
        update: updateSubscription,
      }),
    );
  }

  const today = startOfDay(new Date());
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

  function renderDate(label: string, value: Date, onChange: (date: Date) => void, earliest: Date) {
    return (
      <>
        <FieldLabel>{label}</FieldLabel>
        {/* A date that already passed may stay as it is in an edit */}
        <StepDatePicker value={value} onChange={onChange} label={label} minimumDate={value < earliest ? value : earliest} />
      </>
    );
  }

  function renderPriceStep() {
    const label = t(`addSubscription.price.${period}`);
    return (
      <FormStep title={t('addSubscription.step.price')} subtitle={t('addSubscription.price.sub')}>
        <FieldLabel first>{label}</FieldLabel>
        <AmountInput value={amountInput} onChange={setAmountInput} symbol={symbol} label={label} autoFocus />
        {isAnnual && amountAgorot > 0 && (
          <Text style={[styles.perMonth, { color: colors.textSecondary }]}>
            {t('addSubscription.price.perMonth', { amount: formatCurrency(Math.round(amountAgorot / 12), symbol) })}
          </Text>
        )}
        <CurrencyPicker value={currency} onChange={setCurrency} />
        {renderDate(t('addSubscription.price.nextCharge'), nextCharge, setNextCharge, today)}
      </FormStep>
    );
  }

  function renderOfferDetails(value: Offer) {
    if (value === 'trial') return renderDate(t('addSubscription.offer.trialEnd'), nextCharge, setNextCharge, tomorrow);
    if (value === 'regular') return null;
    const label = t(`addSubscription.offer.discountPrice_${period}`);
    return (
      <>
        <FieldLabel first>{label}</FieldLabel>
        <AmountInput value={discountInput} onChange={setDiscountInput} symbol={symbol} label={label} />
        {renderDate(t('addSubscription.offer.discountEnd'), discountEnd, setDiscountEnd, tomorrow)}
      </>
    );
  }

  function renderSummary() {
    const date = (d: Date) => formatDate(d, dateFormat);
    const now = !hasOffer
      ? ''
      : offer === 'trial'
        ? t('addSubscription.summary.trial', { date: date(nextCharge) })
        : t('addSubscription.summary.discount', { price: formatCurrency(discountAgorot, symbol), date: date(discountEnd) });
    const yearEnd = offer === 'trial' ? addMonths(nextCharge, 12) : nextCharge;
    return (
      <SummaryStep
        title={t('addSubscription.step.summary')}
        rows={[
          { label: t('addSubscription.summary.service'), value: serviceName.trim(), onEdit: () => form.openStep('serviceName') },
          {
            label: t('addSubscription.summary.category'),
            value: t(`subscriptions.category.${category}`),
            icon: categoryIcon,
            onEdit: () => form.openStep('category'),
          },
          { label: t('addSubscription.summary.billing'), value: t(`addSubscription.billing.${billing}`), onEdit: () => form.openStep('billing') },
          ...(isFree
            ? []
            : [
                {
                  label: t(`addSubscription.price.${period}`),
                  value: hasPrice ? formatCurrency(amountAgorot, symbol) : '',
                  emphasis: true,
                  onEdit: () => form.openStep('price'),
                },
                {
                  label: t('addSubscription.summary.now'),
                  value: offer === 'regular' ? t('addSubscription.offer.regular') : now,
                  onEdit: () => form.openStep('offer'),
                },
                { label: t('addSubscription.price.nextCharge'), value: date(nextCharge), onEdit: () => form.openStep('price') },
                {
                  label: t('addSubscription.summary.term'),
                  value: t(`addSubscription.summary.term_${period}_${term}`, { date: date(isAnnual ? yearEnd : termEnd) }),
                  onEdit: () => form.openStep('term'),
                },
              ]),
        ]}
        link={{ label: t('addSubscription.link'), value: link, onChange: setLink }}
        notes={{ placeholder: t('addSubscription.notesPlaceholder'), value: notes, onChange: setNotes }}
      >
        {hasPeriodicReview(billing, term) && (
          <>
            <FieldLabel>{t('addSubscription.review.label')}</FieldLabel>
            <ChoiceChips
              label={t('addSubscription.review.label')}
              // Older subscriptions may have another interval; keep it selectable
              options={[...new Set([...REVIEW_MONTHS, reviewMonths])].sort((a, b) => a - b).map((value) => ({
                value,
                label: t('addSubscription.review.option', { count: value }),
              }))}
              selected={reviewMonths}
              onSelect={setReviewMonths}
            />
          </>
        )}
      </SummaryStep>
    );
  }

  function renderStep() {
    switch (form.step) {
      case 'serviceName':
        return (
          <FormStep title={t('addSubscription.step.serviceName')}>
            <ServiceAutocomplete value={serviceName} onChange={changeName} autoFocus />
            <CategoryRow icon={categoryIcon} label={t(`subscriptions.category.${category}`)} onPress={() => form.openStep('category')} />
          </FormStep>
        );
      case 'category':
        return (
          <FormStep title={t('addSubscription.step.category')}>
            <CategorySelector
              categories={SUBSCRIPTION_CATEGORIES}
              selected={category}
              onSelect={setCategory}
              labelFor={(id) => t(`subscriptions.category.${id}`)}
            />
          </FormStep>
        );
      case 'billing':
        return (
          <FormStep title={t('addSubscription.step.billing')}>
            <ChoiceCards<Billing>
              label={t('addSubscription.step.billing')}
              options={(['monthly', 'annual', 'free'] as const).map((value) => ({
                value,
                title: t(`addSubscription.billing.${value}`),
                description: t(`addSubscription.billing.${value}Desc`),
              }))}
              selected={billing}
              onSelect={setBilling}
            />
          </FormStep>
        );
      case 'price':
        return renderPriceStep();
      case 'offer':
        return (
          <FormStep title={t('addSubscription.step.offer')}>
            <ChoiceCards<Offer>
              label={t('addSubscription.step.offer')}
              options={(['regular', 'trial', 'discount'] as const).map((value) => ({
                value,
                title: t(`addSubscription.offer.${value}`),
                description: t(`addSubscription.offer.${value}Desc`),
              }))}
              selected={offer}
              onSelect={setOffer}
              renderDetails={renderOfferDetails}
            />
          </FormStep>
        );
      case 'term':
        return (
          <FormStep title={t(`addSubscription.step.term_${period}`)}>
            <ChoiceCards<Term>
              label={t(`addSubscription.step.term_${period}`)}
              options={(isAnnual ? (['open', 'fixed'] as const) : (['open', 'commitment', 'fixed'] as const)).map((value) => ({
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
          </FormStep>
        );
      case 'summary':
        return renderSummary();
    }
  }

  return (
    <StepFormScreen
      title={t(existing ? 'addSubscription.titleEdit' : 'addSubscription.title')}
      form={form}
      canContinue={answered[form.step]}
      saveLabel={t('common.save')}
      onSave={handleSave}
      saving={saving}
    >
      {renderStep()}
    </StepFormScreen>
  );
}

const styles = StyleSheet.create({ perMonth: { fontSize: 13, marginTop: 6, ...textStart } });
