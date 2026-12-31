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
import { StoreAutocomplete } from '@/components/redeemy/StoreAutocomplete';
import { SummaryStep } from '@/components/redeemy/SummaryStep';
import { SUBSCRIPTION_CATEGORIES } from '@/constants/subscriptionCategories';
import { getCategoryForService } from '@/data/subscriptionServices';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useItemSave } from '@/hooks/useItemSave';
import { useStepForm } from '@/hooks/useStepForm';
import { CLUB_CATEGORY, PERK_TYPES, suggestedPerkMonth } from '@/lib/clubs';
import { addMonths, hasDayPassed, startOfDay } from '@/lib/dateUtils';
import { createSubscription, updateSubscription } from '@/lib/firestoreSubscriptions';
import { agotToInput, formatCurrency, parseAmountToAgot } from '@/lib/formatCurrency';
import { isBillingDayUnknown } from '@/lib/subscriptionUtils';
import { formatDate } from '@/lib/formatDate';
import { isLinkValid, normalizeLink } from '@/lib/links';
import { saveItem } from '@/lib/saveItem';
import {
  DEFAULT_CLUB_REVIEW_MONTHS,
  DEFAULT_REVIEW_MONTHS,
  NO_REVIEW,
  REVIEW_MONTHS,
  answersFromSubscription,
  defaultNextCharge,
  defaultPeriodEnd,
  hasPeriodicReview,
  subscriptionDetails,
  type Billing,
  type Kind,
  type Offer,
  type Perk,
  type Term,
} from '@/lib/subscriptionForm';
import { textStart } from '@/lib/textStart';
import { CURRENCY_SYMBOLS, useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';

type StepId = 'kind' | 'serviceName' | 'category' | 'billing' | 'price' | 'offer' | 'term' | 'perk' | 'summary';

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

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

  const [kind, setKind] = useState<Kind>(saved?.kind ?? 'subscription');
  const [serviceName, setServiceName] = useState(existing?.serviceName ?? '');
  const [chosenCategory, setCategory] = useState(existing?.category);
  const [currency, setCurrency] = useState(() =>
    // Prices from before currencies existed are in shekels, whatever the setting is now
    existing && !existing.isFree ? existing.currency ?? 'ILS' : useSettingsStore.getState().currency,
  );
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [link, setLink] = useState(existing?.link ?? '');

  const [chosenBilling, setBilling] = useState<Billing>(saved?.billing ?? 'monthly');
  const [amountInput, setAmountInput] = useState(agotToInput(saved?.amountAgorot));
  const [chosenOffer, setOffer] = useState<Offer>(saved?.offer ?? 'regular');
  const [discountInput, setDiscountInput] = useState(agotToInput(saved?.discountAgorot));
  const [chosenTerm, setTerm] = useState<Term>(saved?.term ?? 'open');
  // Undefined until chosen: a new club and a new service start from different defaults
  const [chosenReview, setReviewMonths] = useState(saved?.reviewMonths);
  const [perk, setPerk] = useState<Perk>(saved?.perk ?? 'none');
  const [perkMonth, setPerkMonth] = useState(saved?.perkMonth);

  // Dates stay undefined until chosen, so the suggestion can follow the other answers
  const [chosenNextCharge, setNextCharge] = useState(saved?.nextCharge);
  const [chosenDiscountEnd, setDiscountEnd] = useState(saved?.discountEnd);
  const [chosenTermEnd, setTermEnd] = useState(saved?.termEnd);

  const isClub = kind === 'club';
  // A club is free or paid until a date, at its regular price
  const billing: Billing = isClub && chosenBilling === 'monthly' ? 'free' : chosenBilling;
  const offer: Offer = isClub ? 'regular' : chosenOffer;
  const reviewMonths = chosenReview ?? (isClub ? DEFAULT_CLUB_REVIEW_MONTHS : DEFAULT_REVIEW_MONTHS);
  const isFree = billing === 'free';
  const isAnnual = billing === 'annual';
  const period = isAnnual ? 'annual' : 'monthly';
  // A yearly subscription has no separate commitment: the year is the commitment
  const term: Term = isAnnual && chosenTerm === 'commitment' ? 'open' : chosenTerm;
  const nextCharge = chosenNextCharge ?? defaultNextCharge(billing, offer);
  // Quick add doesn't ask for the billing day, and an edit must not make one up
  const dayUnknown = !!existing && isBillingDayUnknown(existing) && !chosenNextCharge && billing === 'monthly' && offer !== 'trial';
  const discountEnd = chosenDiscountEnd ?? (isAnnual ? nextCharge : defaultPeriodEnd());
  const termEnd = chosenTermEnd ?? defaultPeriodEnd();

  // The club category belongs to clubs; an older paid monthly one may keep it
  const guessed = getCategoryForService(serviceName);
  const category = isClub
    ? CLUB_CATEGORY
    : chosenCategory ?? (guessed && guessed !== CLUB_CATEGORY ? guessed : DEFAULT_CATEGORY);
  const categories = SUBSCRIPTION_CATEGORIES.filter((c) => c.id !== CLUB_CATEGORY || category === CLUB_CATEGORY);
  const categoryIcon = SUBSCRIPTION_CATEGORIES.find((c) => c.id === category)?.icon;
  const symbol = CURRENCY_SYMBOLS[currency];
  const amountAgorot = parseAmountToAgot(amountInput);
  const discountAgorot = parseAmountToAgot(discountInput);

  const { saving, save } = useItemSave('subscription', !!existing, FALLBACK);
  const form = useStepForm<StepId>({
    steps: isClub
      ? ['kind', 'serviceName', 'billing', ...(isFree ? [] : (['price', 'term'] as const)), 'perk', 'summary']
      : ['kind', 'serviceName', 'billing', ...(isFree ? [] : (['price', 'offer', 'term'] as const)), 'summary'],
    isEditing: !!existing,
    values: [
      kind, serviceName, chosenCategory, currency, notes, link, chosenBilling, amountInput, chosenOffer, discountInput,
      chosenTerm, chosenReview, chosenNextCharge, chosenDiscountEnd, chosenTermEnd, perk, perkMonth,
    ],
    saving,
    fallback: FALLBACK,
  });

  const hasName = serviceName.trim().length > 0;
  const hasPrice = isFree || amountAgorot > 0;
  const hasOffer = isFree || offer !== 'discount' || discountAgorot > 0;
  const hasPerk = !isClub || perk === 'none' || !!perkMonth;
  const answered: Record<StepId, boolean> = {
    kind: true,
    serviceName: hasName,
    category: true,
    billing: true,
    price: hasPrice,
    offer: hasOffer,
    term: true,
    perk: hasPerk,
    summary: hasName && hasPrice && hasOffer && hasPerk && isLinkValid(link),
  };

  function choosePerk(value: Perk) {
    setPerk(value);
    // A birthday is in the same month in every club
    if (value !== 'none' && !perkMonth) {
      setPerkMonth(suggestedPerkMonth(useSubscriptionsStore.getState().subscriptions, value, existing?.id));
    }
  }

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
              kind, serviceName, category, currency, notes, billing, amountAgorot, offer, discountAgorot,
              nextCharge: dayUnknown ? null : nextCharge, discountEnd, term, termEnd, reviewMonths, perk, perkMonth,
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

  function renderDate(label: string, value: Date | null, onChange: (date: Date) => void, earliest: Date) {
    return (
      <>
        <FieldLabel>{label}</FieldLabel>
        {/* A date that already passed may stay as it is in an edit */}
        <StepDatePicker value={value} onChange={onChange} label={label} minimumDate={value && value < earliest ? value : earliest} />
      </>
    );
  }

  function renderPriceStep() {
    const label = t(isClub ? 'addClub.price.fee' : `addSubscription.price.${period}`);
    return (
      <FormStep
        title={t(isClub ? 'addClub.step.price' : 'addSubscription.step.price')}
        subtitle={t(isClub ? 'addClub.price.sub' : 'addSubscription.price.sub')}
      >
        <FieldLabel first>{label}</FieldLabel>
        <AmountInput value={amountInput} onChange={setAmountInput} symbol={symbol} label={label} autoFocus />
        {isAnnual && !isClub && amountAgorot > 0 && (
          <Text style={[styles.perMonth, { color: colors.textSecondary }]}>
            {t('addSubscription.price.perMonth', { amount: formatCurrency(Math.round(amountAgorot / 12), symbol) })}
          </Text>
        )}
        <CurrencyPicker value={currency} onChange={setCurrency} />
        {renderDate(t(isClub ? 'addClub.price.validUntil' : 'addSubscription.price.nextCharge'), dayUnknown ? null : nextCharge, setNextCharge, today)}
      </FormStep>
    );
  }

  function renderPerkMonth() {
    const label = t('addClub.perk.month');
    return (
      <>
        <FieldLabel first>{label}</FieldLabel>
        <ChoiceChips
          label={label}
          options={MONTHS.map((value) => ({ value, label: t(`home.month.${value - 1}`) }))}
          selected={perkMonth ?? null}
          onSelect={setPerkMonth}
          wrap
        />
      </>
    );
  }

  function renderClubSummary() {
    const date = (d: Date) => formatDate(d, dateFormat);
    return (
      <SummaryStep
        title={t('addSubscription.step.summary')}
        rows={[
          { label: t('addSubscription.summary.kind'), value: t('addSubscription.kind.club'), onEdit: () => form.openStep('kind') },
          { label: t('addClub.summary.name'), value: serviceName.trim(), onEdit: () => form.openStep('serviceName') },
          {
            label: t('addClub.price.fee'),
            value: isFree ? t('addClub.billing.free') : hasPrice ? t('addClub.summary.fee', { price: formatCurrency(amountAgorot, symbol), date: date(nextCharge) }) : '',
            emphasis: !isFree,
            onEdit: () => form.openStep(isFree ? 'billing' : 'price'),
          },
          ...(isFree
            ? []
            : [{ label: t('addClub.summary.term'), value: t(`addClub.term.${term === 'fixed' ? 'fixed' : 'open'}`), onEdit: () => form.openStep('term') }]),
          {
            label: t('addClub.summary.perk'),
            value: perk === 'none' || !perkMonth
              ? t('addClub.perk.none')
              : t(`addClub.summary.perk_${perk}`, { month: t(`home.month.${perkMonth - 1}`) }),
            onEdit: () => form.openStep('perk'),
          },
        ]}
        link={{ label: t('addClub.link'), value: link, onChange: setLink }}
        notes={{ placeholder: t('addClub.notesPlaceholder'), value: notes, onChange: setNotes }}
      >
        {isFree && renderReviewChoice()}
      </SummaryStep>
    );
  }

  function renderReviewChoice() {
    const label = t(isClub ? 'addClub.review.label' : 'addSubscription.review.label');
    return (
      <>
        <FieldLabel>{label}</FieldLabel>
        <ChoiceChips
          label={label}
          // Older subscriptions may have another interval; keep it selectable
          options={[...new Set([...REVIEW_MONTHS, reviewMonths])].sort((a, b) => a - b).map((value) => ({
            value,
            label: value === NO_REVIEW ? t('addSubscription.review.none') : t('subscription.detail.reviewReminderValue', { count: value }),
          }))}
          selected={reviewMonths}
          onSelect={setReviewMonths}
          wrap
        />
      </>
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
          { label: t('addSubscription.summary.kind'), value: t('addSubscription.kind.subscription'), onEdit: () => form.openStep('kind') },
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
                { label: t('addSubscription.price.nextCharge'), value: dayUnknown ? t('common.unknown') : date(nextCharge), onEdit: () => form.openStep('price') },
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
        {hasPeriodicReview(billing, term) && renderReviewChoice()}
      </SummaryStep>
    );
  }

  function renderStep() {
    switch (form.step) {
      case 'kind':
        return (
          <FormStep title={t('addSubscription.step.kind')}>
            <ChoiceCards<Kind>
              label={t('addSubscription.step.kind')}
              options={(['subscription', 'club'] as const).map((value) => ({
                value,
                title: t(`addSubscription.kind.${value}`),
                description: t(`addSubscription.kind.${value}Desc`),
              }))}
              selected={kind}
              onSelect={setKind}
            />
          </FormStep>
        );
      case 'serviceName':
        if (isClub) {
          return (
            <FormStep title={t('addClub.step.name')}>
              <StoreAutocomplete value={serviceName} onChange={setServiceName} autoFocus />
            </FormStep>
          );
        }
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
              categories={categories}
              selected={category}
              onSelect={setCategory}
              labelFor={(id) => t(`subscriptions.category.${id}`)}
            />
          </FormStep>
        );
      case 'billing':
        if (isClub) {
          return (
            <FormStep title={t('addClub.step.billing')}>
              <ChoiceCards<Billing>
                label={t('addClub.step.billing')}
                options={(['free', 'annual'] as const).map((value) => ({
                  value,
                  title: t(`addClub.billing.${value}`),
                  description: t(`addClub.billing.${value}Desc`),
                }))}
                selected={billing}
                onSelect={setBilling}
              />
            </FormStep>
          );
        }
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
        if (isClub) {
          return (
            <FormStep title={t('addClub.step.term')}>
              <ChoiceCards<Term>
                label={t('addClub.step.term')}
                options={(['open', 'fixed'] as const).map((value) => ({
                  value,
                  title: t(`addClub.term.${value}`),
                  description: t(`addClub.term.${value}Desc`),
                }))}
                selected={term}
                onSelect={setTerm}
              />
            </FormStep>
          );
        }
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
      case 'perk':
        return (
          <FormStep title={t('addClub.step.perk')} subtitle={t('addClub.perk.sub')}>
            <ChoiceCards<Perk>
              label={t('addClub.step.perk')}
              options={(['none', ...PERK_TYPES] as const).map((value) => ({
                value,
                title: t(`addClub.perk.${value}`),
                description: t(`addClub.perk.${value}Desc`),
              }))}
              selected={perk}
              onSelect={choosePerk}
              renderDetails={(value) => (value === 'none' ? null : renderPerkMonth())}
            />
          </FormStep>
        );
      case 'summary':
        return isClub ? renderClubSummary() : renderSummary();
    }
  }

  return (
    <StepFormScreen
      title={t(isClub ? (existing ? 'addClub.titleEdit' : 'addClub.title') : existing ? 'addSubscription.titleEdit' : 'addSubscription.title')}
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
