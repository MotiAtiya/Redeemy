import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams } from 'expo-router';
import { AutocompleteInput, type AutocompleteItem } from '@/components/redeemy/AutocompleteInput';
import { ExpiryField } from '@/components/redeemy/ExpiryField';
import { FieldLabel, FormStep } from '@/components/redeemy/FormStep';
import { FormField } from '@/components/redeemy/FormField';
import { LinkField } from '@/components/redeemy/LinkField';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { PhotoPickerStep } from '@/components/redeemy/PhotoPickerStep';
import { StepFormScreen } from '@/components/redeemy/StepFormScreen';
import { StoreAutocomplete } from '@/components/redeemy/StoreAutocomplete';
import { SummaryStep } from '@/components/redeemy/SummaryStep';
import { WARRANTY_BRANDS } from '@/data/warrantyBrands';
import { WARRANTY_PRODUCT_TYPES, getWarrantyProductLabel } from '@/data/warrantyProductTypes';
import { WARRANTY_STORES } from '@/data/warrantyStores';
import { useExpiryText } from '@/hooks/useExpiryText';
import { itemImages, useFormPhotos } from '@/hooks/useFormPhotos';
import { useItemSave } from '@/hooks/useItemSave';
import { useStepForm } from '@/hooks/useStepForm';
import { initialExpiry, isExpiryAnswered } from '@/lib/expiryAnswer';
import { createWarranty, updateWarranty } from '@/lib/firestoreWarranties';
import { isLinkValid, linkSummary, normalizeLink } from '@/lib/links';
import { saveItem } from '@/lib/saveItem';
import { useSettingsStore } from '@/stores/settingsStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';

type StepId = 'storeName' | 'productType' | 'productDetails' | 'expiryDate' | 'photo' | 'summary';

const STEPS: StepId[] = ['storeName', 'productType', 'productDetails', 'expiryDate', 'photo', 'summary'];
const FALLBACK = '/(tabs)/vault?show=warranties';
const MAX_SUGGESTIONS = 30;

export default function AddWarrantyScreen() {
  const { t } = useTranslation();
  const { warrantyId } = useLocalSearchParams<{ warrantyId?: string }>();
  const ready = useWarrantiesStore((s) => !warrantyId || s.warranties.some((item) => item.id === warrantyId));
  // The form is filled once, when it opens, so an edit must wait for its item
  if (!ready) return <MissingItem feature="warranties" message={t('warranty.notFound')} />;
  return <AddWarrantyForm warrantyId={warrantyId} />;
}

function AddWarrantyForm({ warrantyId }: { warrantyId?: string }) {
  const { t, i18n } = useTranslation();
  const expiryText = useExpiryText();
  const [existing] = useState(() => useWarrantiesStore.getState().warranties.find((w) => w.id === warrantyId));

  const [storeName, setStoreName] = useState(existing?.storeName ?? '');
  // The id of a known product, or whatever the user typed
  const [productType, setProductType] = useState(existing?.productType ?? existing?.productName ?? '');
  const [brand, setBrand] = useState(existing?.brand ?? '');
  const [model, setModel] = useState(existing?.model ?? '');
  const [expiry, setExpiry] = useState(() =>
    initialExpiry(existing && { date: existing.expirationDate, noExpiry: existing.noExpiry || !existing.expirationDate }),
  );
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [link, setLink] = useState(existing?.link ?? '');
  const photos = useFormPhotos(itemImages(existing));

  const productName = getWarrantyProductLabel(productType, i18n.language) || productType;

  const { saving, save } = useItemSave('warranty', !!existing, FALLBACK);
  const form = useStepForm<StepId>({
    steps: STEPS,
    isEditing: !!existing,
    values: [storeName, productType, brand, model, expiry, notes, link, photos.items],
    saving,
    fallback: FALLBACK,
  });

  const hasStore = storeName.trim().length > 0;
  const hasProduct = productType.trim().length > 0;
  const answered: Record<StepId, boolean> = {
    storeName: hasStore,
    productType: hasProduct,
    productDetails: true,
    expiryDate: isExpiryAnswered(expiry),
    photo: isLinkValid(link),
    summary: hasStore && hasProduct && isExpiryAnswered(expiry) && isLinkValid(link),
  };

  function handleSave() {
    const store = useWarrantiesStore.getState();
    void save(() =>
      saveItem<Warranty>({
        existing,
        details: {
          storeName: storeName.trim(),
          productType: productType.trim(),
          brand: brand.trim() || undefined,
          model: model.trim() || undefined,
          expirationDate: expiry.noExpiry ? undefined : expiry.date ?? undefined,
          noExpiry: expiry.noExpiry,
          reminderDays: useSettingsStore.getState().warrantyReminderDays,
          notes: notes.trim(),
          link: normalizeLink(link) ?? undefined,
          // A used warranty stays in the history (restoring is its own action);
          // saving an expired one brings it back, with the new date
          ...(existing?.status === WarrantyStatus.CLOSED
            ? { status: WarrantyStatus.CLOSED, closedAt: existing.closedAt }
            : { status: WarrantyStatus.ACTIVE, closedAt: undefined }),
        },
        photos: { folder: 'warranties', before: photos.before, items: photos.items },
        store: { add: store.addWarranty, update: store.updateWarranty, remove: store.removeWarranty },
        create: createWarranty,
        update: updateWarranty,
      }),
    );
  }

  function renderStep() {
    switch (form.step) {
      case 'storeName':
        return (
          <FormStep title={t('addWarranty.step.storeName')}>
            <StoreAutocomplete value={storeName} onChange={setStoreName} storeList={WARRANTY_STORES} placeholder={t('addWarranty.storePlaceholder')} autoFocus />
          </FormStep>
        );
      case 'productType':
        return (
          <FormStep title={t('addWarranty.step.productType')}>
            <AutocompleteInput
              value={productName}
              suggestions={suggestProducts(productName)}
              onChangeText={setProductType}
              onSelect={(item) => setProductType(item.value)}
              label={t('addWarranty.step.productType')}
              placeholder={t('addWarranty.productType.placeholder')}
              autoFocus
            />
          </FormStep>
        );
      case 'productDetails': {
        const brandLabel = t('common.optional', { label: t('addWarranty.brand.label') });
        const modelLabel = t('common.optional', { label: t('addWarranty.model.label') });
        return (
          <FormStep title={t('addWarranty.step.productDetails')}>
            <FieldLabel first>{brandLabel}</FieldLabel>
            <AutocompleteInput
              value={brand}
              suggestions={suggestBrands(brand)}
              onChangeText={setBrand}
              onSelect={(item) => setBrand(item.value)}
              label={brandLabel}
              placeholder={t('addWarranty.brand.placeholder')}
              autoCapitalize="words"
            />
            <FieldLabel>{modelLabel}</FieldLabel>
            <FormField
              value={model}
              onChangeText={setModel}
              label={modelLabel}
              placeholder={t('addWarranty.model.placeholder')}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </FormStep>
        );
      }
      case 'expiryDate':
        return (
          <FormStep title={t('addWarranty.step.expiryDate')}>
            <ExpiryField value={expiry} onChange={setExpiry} label={t('addWarranty.step.expiryDate')} quickMonths={[12, 24, 36]} />
          </FormStep>
        );
      case 'photo':
        return (
          <PhotoPickerStep title={t('addWarranty.step.photo')} photos={photos}>
            <LinkField label={t('addWarranty.link')} value={link} onChange={setLink} />
          </PhotoPickerStep>
        );
      case 'summary':
        return (
          <SummaryStep
            title={t('addWarranty.step.summary')}
            photos={photos.items}
            rows={[
              { label: t('addWarranty.summary.store'), value: storeName.trim(), onEdit: () => form.openStep('storeName') },
              { label: t('addWarranty.summary.product'), value: productName.trim(), onEdit: () => form.openStep('productType') },
              {
                label: t('addWarranty.step.productDetails'),
                value: [brand.trim(), model.trim()].filter(Boolean).join(' · ') || t('common.none'),
                onEdit: () => form.openStep('productDetails'),
              },
              { label: t('addWarranty.summary.expiry'), value: expiryText(expiry), onEdit: () => form.openStep('expiryDate') },
              { label: t('common.photos'), value: String(photos.items.length || t('common.none')), onEdit: () => form.openStep('photo') },
              { label: t('common.link'), value: linkSummary(link, t('common.none')), onEdit: () => form.openStep('photo') },
            ]}
            notes={{ placeholder: t('addWarranty.notesPlaceholder'), value: notes, onChange: setNotes }}
          />
        );
    }
  }

  return (
    <StepFormScreen
      title={t(existing ? 'addWarranty.titleEdit' : 'addWarranty.title')}
      form={form}
      canContinue={answered[form.step]}
      continueLabel={form.step === 'photo' && photos.items.length === 0 && !link.trim() ? t('common.continueWithoutPhoto') : undefined}
      saveLabel={t('common.save')}
      onSave={handleSave}
      saving={saving}
      overlay={photos.cropOverlay}
    >
      {renderStep()}
    </StepFormScreen>
  );
}

/** Names that start with the text come first, then by the alphabet. */
function byRelevance(query: string, locale: 'he' | 'en') {
  return (a: string, b: string) => {
    const [aStarts, bStarts] = [a, b].map((name) => name.toLowerCase().startsWith(query));
    return aStarts === bStarts ? a.localeCompare(b, locale) : aStarts ? -1 : 1;
  };
}

/** Finds a product by its name in either language, and suggests it in the language of the query. */
function suggestProducts(text: string): AutocompleteItem[] {
  const query = text.trim().toLowerCase();
  if (!query) return [];
  const locale = /[a-z]/.test(query) ? 'en' : 'he';
  const compare = byRelevance(query, locale);
  return WARRANTY_PRODUCT_TYPES
    .filter((p) => p.heLabel.toLowerCase().includes(query) || p.enLabel.toLowerCase().includes(query))
    .map((p) => ({ value: p.id, label: locale === 'en' ? p.enLabel : p.heLabel }))
    .sort((a, b) => compare(a.label, b.label))
    .slice(0, MAX_SUGGESTIONS);
}

function suggestBrands(text: string): AutocompleteItem[] {
  const query = text.trim().toLowerCase();
  if (!query) return [];
  return WARRANTY_BRANDS
    .filter((brand) => brand.toLowerCase().includes(query))
    .sort(byRelevance(query, 'he'))
    .slice(0, MAX_SUGGESTIONS)
    .map((brand) => ({ label: brand, value: brand }));
}
