import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams } from 'expo-router';
import { AmountInput } from '@/components/redeemy/AmountInput';
import { CategoryRow } from '@/components/redeemy/CategoryRow';
import { CategorySelector } from '@/components/redeemy/CategorySelector';
import { CurrencyPicker } from '@/components/redeemy/CurrencyPicker';
import { ExpiryField } from '@/components/redeemy/ExpiryField';
import { FormStep } from '@/components/redeemy/FormStep';
import { LinkField } from '@/components/redeemy/LinkField';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { NotesField } from '@/components/redeemy/NotesField';
import { PhotoPickerStep } from '@/components/redeemy/PhotoPickerStep';
import { StepFormScreen } from '@/components/redeemy/StepFormScreen';
import { StoreAutocomplete } from '@/components/redeemy/StoreAutocomplete';
import { SummaryStep } from '@/components/redeemy/SummaryStep';
import { CATEGORIES, DEFAULT_CATEGORY_ID } from '@/constants/categories';
import { getCategoryForStore } from '@/data/israeliStores';
import { useExpiryText } from '@/hooks/useExpiryText';
import { itemImages, useFormPhotos } from '@/hooks/useFormPhotos';
import { useItemSave } from '@/hooks/useItemSave';
import { useStepForm } from '@/hooks/useStepForm';
import { initialExpiry, isExpiryAnswered } from '@/lib/expiryAnswer';
import { createCredit, updateCredit } from '@/lib/firestoreCredits';
import { agotToInput, formatCurrency, parseAmountToAgot } from '@/lib/formatCurrency';
import { isLinkValid, linkHost, normalizeLink } from '@/lib/links';
import { saveItem } from '@/lib/saveItem';
import { useCreditsStore } from '@/stores/creditsStore';
import { CURRENCY_SYMBOLS, useSettingsStore } from '@/stores/settingsStore';
import { CreditStatus, type Credit } from '@/types/creditTypes';

type StepId = 'storeName' | 'category' | 'amount' | 'expiryDate' | 'photo' | 'summary';

// The category is guessed from the store, so it is opened from the store step and not asked
const STEPS: StepId[] = ['storeName', 'amount', 'expiryDate', 'photo', 'summary'];
const FALLBACK = '/(tabs)';

export default function AddCreditScreen() {
  const { t } = useTranslation();
  const { creditId } = useLocalSearchParams<{ creditId?: string }>();
  const ready = useCreditsStore((s) => !creditId || s.credits.some((item) => item.id === creditId));
  // The form is filled once, when it opens, so an edit must wait for its item
  if (!ready) return <MissingItem feature="credits" message={t('credit.notFound')} />;
  return <AddCreditForm creditId={creditId} />;
}

function AddCreditForm({ creditId }: { creditId?: string }) {
  const { t } = useTranslation();
  const expiryText = useExpiryText();
  const [existing] = useState(() => useCreditsStore.getState().credits.find((c) => c.id === creditId));

  const [storeName, setStoreName] = useState(existing?.storeName ?? '');
  const [chosenCategory, setCategory] = useState(existing?.category);
  const [amountInput, setAmountInput] = useState(agotToInput(existing?.amount));
  // Credits from before currencies existed are in shekels, whatever the setting is now
  const [currency, setCurrency] = useState(() => (existing ? existing.currency ?? 'ILS' : useSettingsStore.getState().currency));
  const [expiry, setExpiry] = useState(() => initialExpiry(existing && { date: existing.expirationDate, noExpiry: !existing.expirationDate }));
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [link, setLink] = useState(existing?.link ?? '');
  const photos = useFormPhotos(itemImages(existing));

  function changeStore(name: string) {
    setStoreName(name);
    if (chosenCategory === DEFAULT_CATEGORY_ID) setCategory(undefined); // Let the new name decide
  }

  const category = chosenCategory ?? guessCategory(storeName);
  const categoryIcon = CATEGORIES.find((c) => c.id === category)?.icon;
  const amount = parseAmountToAgot(amountInput);
  const symbol = CURRENCY_SYMBOLS[currency];

  const { saving, save } = useItemSave('credit', !!existing, FALLBACK);
  const form = useStepForm<StepId>({
    steps: STEPS,
    isEditing: !!existing,
    values: [storeName, chosenCategory, amountInput, currency, expiry, notes, link, photos.items],
    saving,
    fallback: FALLBACK,
  });

  const answered: Record<StepId, boolean> = {
    storeName: storeName.trim().length > 0,
    category: true,
    amount: amount > 0,
    expiryDate: isExpiryAnswered(expiry),
    photo: isLinkValid(link),
    summary: storeName.trim().length > 0 && amount > 0 && isExpiryAnswered(expiry) && isLinkValid(link),
  };

  function handleSave() {
    const store = useCreditsStore.getState();
    void save(() =>
      saveItem<Credit>({
        existing,
        details: {
          storeName: storeName.trim(),
          amount,
          currency,
          category,
          expirationDate: expiry.noExpiry ? undefined : expiry.date ?? undefined,
          reminderDays: useSettingsStore.getState().creditReminderDays,
          notes: notes.trim(),
          link: normalizeLink(link) ?? undefined,
          // Saving a redeemed or expired credit brings it back
          status: CreditStatus.ACTIVE,
          redeemedAt: undefined,
          expiredAt: undefined,
        },
        photos: { folder: 'credits', before: photos.before, items: photos.items },
        store: { add: store.addCredit, update: store.updateCredit, remove: store.removeCredit },
        create: createCredit,
        update: updateCredit,
      }),
    );
  }

  function renderStep() {
    switch (form.step) {
      case 'storeName':
        return (
          <FormStep title={t('addCredit.step.storeName')}>
            <StoreAutocomplete value={storeName} onChange={changeStore} autoFocus />
            <CategoryRow icon={categoryIcon} label={t(`category.${category}`)} onPress={() => form.openStep('category')} />
          </FormStep>
        );
      case 'category':
        return (
          <FormStep title={t('addCredit.step.category')}>
            <CategorySelector categories={CATEGORIES} selected={category} onSelect={setCategory} labelFor={(id) => t(`category.${id}`)} />
          </FormStep>
        );
      case 'amount':
        return (
          <FormStep title={t('addCredit.step.amount')}>
            <AmountInput value={amountInput} onChange={setAmountInput} symbol={symbol} label={t('addCredit.step.amount')} autoFocus />
            <CurrencyPicker value={currency} onChange={setCurrency} />
          </FormStep>
        );
      case 'expiryDate':
        return (
          <FormStep title={t('addCredit.step.expiryDate')}>
            <ExpiryField value={expiry} onChange={setExpiry} label={t('addCredit.step.expiryDate')} quickMonths={[3, 6, 12, 24, 60]} />
          </FormStep>
        );
      case 'photo':
        return (
          <PhotoPickerStep title={t('addCredit.step.photo')} photos={photos}>
            <NotesField label={t('addCredit.codeOrNote')} placeholder={t('addCredit.notesPlaceholder')} value={notes} onChange={setNotes} />
            <LinkField label={t('addCredit.link')} value={link} onChange={setLink} />
          </PhotoPickerStep>
        );
      case 'summary':
        return (
          <SummaryStep
            title={t('addCredit.step.summary')}
            photos={photos.items}
            rows={[
              { label: t('addCredit.summary.store'), value: storeName.trim(), onEdit: () => form.openStep('storeName') },
              {
                label: t('addCredit.summary.amount'),
                value: answered.amount ? formatCurrency(amount, symbol) : '',
                emphasis: true,
                onEdit: () => form.openStep('amount'),
              },
              { label: t('common.category'), value: t(`category.${category}`), icon: categoryIcon, onEdit: () => form.openStep('category') },
              { label: t('addCredit.summary.expiry'), value: expiryText(expiry), onEdit: () => form.openStep('expiryDate') },
              { label: t('common.photos'), value: String(photos.items.length || t('common.none')), onEdit: () => form.openStep('photo') },
              { label: t('addCredit.codeOrNote'), value: notes.trim() || t('common.none'), onEdit: () => form.openStep('photo') },
              { label: t('common.link'), value: linkSummary(link, t('common.none')), onEdit: () => form.openStep('photo') },
            ]}
          />
        );
    }
  }

  const photoStepEmpty = photos.items.length === 0 && !notes.trim() && !link.trim();
  return (
    <StepFormScreen
      title={t(existing ? 'addCredit.titleEdit' : 'addCredit.title')}
      form={form}
      canContinue={answered[form.step]}
      continueLabel={form.step === 'photo' && photoStepEmpty ? t('common.continueWithoutPhoto') : undefined}
      saveLabel={t('common.save')}
      onSave={handleSave}
      saving={saving}
      overlay={photos.cropOverlay}
    >
      {renderStep()}
    </StepFormScreen>
  );
}

/** What this user chose for the store last time, or the usual category of a known store. */
function guessCategory(storeName: string): string {
  const name = storeName.trim().toLowerCase();
  if (!name) return DEFAULT_CATEGORY_ID;
  const [latest] = useCreditsStore
    .getState()
    .credits.filter((c) => c.storeName.trim().toLowerCase() === name)
    .sort((a, b) => new Date(b.createdAt as Date).getTime() - new Date(a.createdAt as Date).getTime());
  return latest?.category ?? getCategoryForStore(name) ?? DEFAULT_CATEGORY_ID;
}

/** A link in the summary: the site's name, or what the user typed when it isn't an address (shown in red). */
function linkSummary(link: string, none: string): string {
  if (!link.trim()) return none;
  const url = normalizeLink(link);
  return url ? linkHost(url) : '';
}
