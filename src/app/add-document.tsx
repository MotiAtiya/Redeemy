import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams } from 'expo-router';
import { ChoiceCards } from '@/components/redeemy/ChoiceCards';
import { ExpiryField } from '@/components/redeemy/ExpiryField';
import { FilePickerSection } from '@/components/redeemy/FilePickerSection';
import { FormField } from '@/components/redeemy/FormField';
import { FieldLabel, FormStep } from '@/components/redeemy/FormStep';
import { InsurerAutocomplete } from '@/components/redeemy/InsurerAutocomplete';
import { LinkField } from '@/components/redeemy/LinkField';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { PhotoPickerStep } from '@/components/redeemy/PhotoPickerStep';
import { StepDatePicker } from '@/components/redeemy/StepDatePicker';
import { StepFormScreen } from '@/components/redeemy/StepFormScreen';
import { SummaryStep } from '@/components/redeemy/SummaryStep';
import { VaultGate } from '@/components/redeemy/vault/VaultGate';
import {
  DOCUMENT_CATEGORIES,
  documentTypeInfo,
  documentTypesIn,
  type DocumentCategory,
} from '@/constants/documentTypes';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useExpiryText } from '@/hooks/useExpiryText';
import { useFormFiles } from '@/hooks/useFormFiles';
import { itemImages, useFormPhotos } from '@/hooks/useFormPhotos';
import { useItemSave } from '@/hooks/useItemSave';
import { useStepForm } from '@/hooks/useStepForm';
import { NO_EXPIRY_DATE, getDocumentDate, getDocumentExpirationDate } from '@/lib/documentUtils';
import { initialExpiry, isExpiryAnswered } from '@/lib/expiryAnswer';
import { createDocument, updateDocument } from '@/lib/firestoreDocuments';
import { formatDate } from '@/lib/formatDate';
import { isLinkValid, linkSummary, normalizeLink } from '@/lib/links';
import { canPickPdf } from '@/lib/pickPdf';
import { saveItem } from '@/lib/saveItem';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import type { Document, DocumentType } from '@/types/documentTypes';

type StepId = 'category' | 'type' | 'customType' | 'owner' | 'date' | 'expiration' | 'photo' | 'summary';

const FALLBACK = '/(tabs)/vault?show=documents';

export default function AddDocumentScreen() {
  const { t } = useTranslation();
  const { documentId, step } = useLocalSearchParams<{ documentId?: string; step?: string }>();
  const ready = useDocumentsStore((s) => !documentId || s.documents.some((item) => item.id === documentId));
  // The form is filled once, when it opens, so an edit must wait for its item
  if (!ready) return <MissingItem feature="documents" message={t('document.notFound')} />;
  const form = <AddDocumentForm documentId={documentId} startAt={step === 'photo' ? 'photo' : undefined} />;
  // An existing document is behind the vault's lock here too: home suggests adding a photo to one
  return documentId ? <VaultGate once>{form}</VaultGate> : form;
}

function AddDocumentForm({ documentId, startAt }: { documentId?: string; startAt?: StepId }) {
  const { t } = useTranslation();
  const colors = useAppTheme();
  const expiryText = useExpiryText();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const [existing] = useState(() => useDocumentsStore.getState().documents.find((d) => d.id === documentId));
  // An expired document stays in the list, so its date may stay as it is in an edit
  const [storedDate] = useState(() => existing && getDocumentExpirationDate(existing));

  const [type, setType] = useState<DocumentType>(existing?.type ?? 'id_card');
  const [category, setCategory] = useState<DocumentCategory>(() => documentTypeInfo(type).category);
  const [customTypeName, setCustomTypeName] = useState(existing?.customTypeName ?? '');
  const [ownerName, setOwnerName] = useState(existing?.ownerName ?? '');
  const [typeDetail, setTypeDetail] = useState(existing?.typeDetail ?? '');
  const [insurer, setInsurer] = useState(existing?.insurer ?? '');
  const [documentDate, setDocumentDate] = useState<Date | null>(() => (existing && getDocumentDate(existing)) ?? null);
  const [expiry, setExpiry] = useState(() =>
    initialExpiry(existing && { date: storedDate, noExpiry: !!existing.noExpiry && !existing.dateMissing }, { keepPast: true }),
  );
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [link, setLink] = useState(existing?.link ?? '');
  const photos = useFormPhotos(itemImages(existing));
  const files = useFormFiles(existing?.files ?? []);

  const info = documentTypeInfo(type);
  const ownerKind = info.owner ?? 'person';
  // An old type stays offered to the item that has it
  const typesInCategory = documentTypesIn(category, existing?.type);
  const isOther = type === 'other';
  const asksExpiry = info.expiry === 'ask';
  const dateKind = info.date;
  const expiryKind = dateKind === 'start' ? 'contract' : 'document';

  function chooseCategory(next: DocumentCategory) {
    setCategory(next);
    if (documentTypeInfo(type).category !== next) setType(documentTypesIn(next)[0]);
  }

  const { saving, save } = useItemSave('document', !!existing, FALLBACK);
  const form = useStepForm<StepId>({
    steps: [
      'category',
      ...(typesInCategory.length > 1 ? (['type'] as const) : []),
      ...(isOther ? (['customType'] as const) : []),
      'owner',
      ...(dateKind ? (['date'] as const) : []),
      ...(asksExpiry ? (['expiration'] as const) : []),
      'photo',
      'summary',
    ],
    isEditing: !!existing,
    values: [type, customTypeName, ownerName, typeDetail, insurer, documentDate, expiry, notes, link, photos.items, files.items],
    saving,
    fallback: FALLBACK,
    startAt,
  });

  // Changing the type from the summary goes through the category, then on to what it needs
  const flow = {
    ...form,
    goNext() {
      const next = isOther ? 'customType' : typesInCategory.length > 1 ? 'type' : null;
      if (form.step === 'category' && form.isVisit && next) form.continueTo(next);
      else form.goNext();
    },
  };

  const hasTypeName = !isOther || customTypeName.trim().length > 0;
  const hasOwner = ownerName.trim().length > 0;
  // Added without its date: it may stay so in an edit of something else
  const stillMissing = asksExpiry && !!existing?.dateMissing && !expiry.date && !expiry.noExpiry;
  const hasExpiry = !asksExpiry || stillMissing || isExpiryAnswered(expiry, storedDate);
  const answered: Record<StepId, boolean> = {
    category: true,
    type: true,
    customType: hasTypeName,
    owner: hasOwner,
    date: true,
    expiration: hasExpiry,
    photo: isLinkValid(link),
    summary: hasTypeName && hasOwner && hasExpiry && isLinkValid(link),
  };

  function handleSave() {
    const store = useDocumentsStore.getState();
    const noExpiry = !asksExpiry || expiry.noExpiry || !expiry.date;
    void save(() =>
      saveItem<Document>({
        existing,
        details: {
          type,
          customTypeName: isOther ? customTypeName.trim() : undefined,
          typeDetail: typeDetail.trim() || undefined,
          insurer: (info.insurer && insurer.trim()) || undefined,
          ownerName: ownerName.trim(),
          documentDate: (dateKind && documentDate) || undefined,
          expirationDate: noExpiry ? NO_EXPIRY_DATE : expiry.date!,
          noExpiry: noExpiry || undefined,
          dateMissing: stillMissing || undefined,
          notes: notes.trim() || undefined,
          link: normalizeLink(link) ?? undefined,
        },
        photos: { folder: 'documents', before: photos.before, items: photos.items },
        files: { before: files.before, items: files.items },
        store: { add: store.addDocument, update: store.updateDocument, remove: store.removeDocument },
        create: createDocument,
        update: updateDocument,
      }),
    );
  }

  const detailLabel = t('common.optional', { label: t('addDocument.typeDetail.label') });
  const insurerLabel = t('common.optional', { label: t('addDocument.insurer.label') });
  const typeTitle = isOther ? customTypeName.trim() || t('documents.types.other') : t(`documents.types.${type}`);
  const attachmentCount = photos.items.length + files.items.length;

  function renderStep() {
    switch (form.step) {
      case 'category':
        return (
          <FormStep title={t('addDocument.step.category')}>
            <ChoiceCards
              label={t('addDocument.step.category')}
              options={DOCUMENT_CATEGORIES.map((option) => ({
                value: option.category,
                title: t(`documents.categories.${option.category}`),
                description: t(`documents.categoryExamples.${option.category}`),
                icon: option.icon,
              }))}
              selected={category}
              onSelect={chooseCategory}
            />
          </FormStep>
        );
      case 'type':
        return (
          <FormStep title={t('addDocument.step.type')} subtitle={t(`documents.categories.${category}`)}>
            <ChoiceCards
              label={t('addDocument.step.type')}
              options={typesInCategory.map((option) => ({
                value: option,
                title: t(`documents.typeChoices.${option}`, { defaultValue: t(`documents.types.${option}`) }),
                icon: documentTypeInfo(option).icon,
              }))}
              selected={type}
              onSelect={setType}
            />
          </FormStep>
        );
      case 'customType':
        return (
          <FormStep title={t('addDocument.step.customType')}>
            <FormField
              value={customTypeName}
              onChangeText={setCustomTypeName}
              label={t('addDocument.step.customType')}
              placeholder={t('addDocument.customTypePlaceholder')}
              autoFocus
              autoCapitalize="sentences"
              returnKeyType="next"
              onSubmitEditing={hasTypeName ? flow.goNext : undefined}
            />
          </FormStep>
        );
      case 'owner':
        return (
          <FormStep title={t(`addDocument.owner.${ownerKind}.title`)}>
            <FormField
              value={ownerName}
              onChangeText={setOwnerName}
              label={t(`addDocument.owner.${ownerKind}.title`)}
              placeholder={t(`addDocument.owner.${ownerKind}.placeholder`)}
              autoFocus
              autoCapitalize={ownerKind === 'person' ? 'words' : 'sentences'}
              returnKeyType="next"
              onSubmitEditing={hasOwner ? flow.goNext : undefined}
            />
            {info.insurer && (
              <>
                <FieldLabel>{insurerLabel}</FieldLabel>
                <InsurerAutocomplete
                  type={type}
                  value={insurer}
                  onChange={setInsurer}
                  label={insurerLabel}
                  placeholder={t('addDocument.insurer.placeholder')}
                />
              </>
            )}
            <FieldLabel>{detailLabel}</FieldLabel>
            <FormField
              value={typeDetail}
              onChangeText={setTypeDetail}
              label={detailLabel}
              placeholder={t(`addDocument.typeDetail.placeholder.${type}`, { defaultValue: t('addDocument.typeDetail.placeholder.other') })}
              autoCapitalize="sentences"
              returnKeyType="done"
            />
          </FormStep>
        );
      case 'date':
        return (
          <FormStep title={t(`addDocument.date.${dateKind}.title`)} subtitle={t('addDocument.date.optional')}>
            <StepDatePicker
              value={documentDate}
              onChange={setDocumentDate}
              label={t(`addDocument.date.${dateKind}.title`)}
              maximumDate={dateKind === 'issued' ? new Date() : undefined}
            />
            {documentDate && (
              <TouchableOpacity style={styles.clear} onPress={() => setDocumentDate(null)} accessibilityRole="button">
                <Text style={[styles.clearText, { color: colors.primary }]}>{t('addDocument.date.clear')}</Text>
              </TouchableOpacity>
            )}
          </FormStep>
        );
      case 'expiration':
        return (
          <FormStep title={t(`addDocument.expiration.${expiryKind}`)}>
            <ExpiryField
              value={expiry}
              onChange={setExpiry}
              label={t(`addDocument.expiration.${expiryKind}`)}
              quickMonths={info.quickMonths ?? []}
            />
          </FormStep>
        );
      case 'photo':
        return (
          <PhotoPickerStep title={t(canPickPdf || files.items.length > 0 ? 'addDocument.step.files' : 'addDocument.step.photo')} photos={photos} files={files}>
            <FilePickerSection files={files} />
            <LinkField label={t('addDocument.link')} value={link} onChange={setLink} />
          </PhotoPickerStep>
        );
      case 'summary':
        return (
          <SummaryStep
            title={t('addDocument.step.summary')}
            photos={photos.items}
            rows={[
              {
                label: t('addDocument.summary.type'),
                value: typeTitle,
                icon: info.icon,
                onEdit: () => form.openStep('category'),
              },
              {
                label: t(`addDocument.owner.${ownerKind}.summary`),
                value: hasOwner && typeDetail.trim() ? `${ownerName.trim()} (${typeDetail.trim()})` : ownerName.trim(),
                onEdit: () => form.openStep('owner'),
              },
              info.insurer
                ? {
                    label: t('addDocument.insurer.label'),
                    value: insurer.trim() || t('common.none'),
                    onEdit: () => form.openStep('owner'),
                  }
                : null,
              dateKind
                ? {
                    label: t(`addDocument.date.${dateKind}.summary`),
                    value: documentDate ? formatDate(documentDate, dateFormat) : t('common.none'),
                    onEdit: () => form.openStep('date'),
                  }
                : null,
              asksExpiry
                ? {
                    label: t(`addDocument.summary.${expiryKind === 'contract' ? 'contractEnd' : 'expiration'}`),
                    value: stillMissing ? t('badge.dateMissing') : expiryText(expiry, storedDate),
                    onEdit: () => form.openStep('expiration'),
                  }
                : null,
              {
                label: t(canPickPdf || files.items.length > 0 ? 'addDocument.summary.attachments' : 'common.photos'),
                value: String(attachmentCount || t('common.none')),
                onEdit: () => form.openStep('photo'),
              },
              { label: t('common.link'), value: linkSummary(link, t('common.none')), onEdit: () => form.openStep('photo') },
            ]}
            notes={{ placeholder: t('addDocument.notesPlaceholder'), value: notes, onChange: setNotes }}
          />
        );
    }
  }

  return (
    <StepFormScreen
      title={t(existing ? 'addDocument.titleEdit' : 'addDocument.title')}
      form={flow}
      canContinue={answered[form.step]}
      continueLabel={
        form.step === 'photo' && attachmentCount === 0 && !link.trim()
          ? t(canPickPdf ? 'addDocument.continueWithoutFile' : 'common.continueWithoutPhoto')
          : form.step === 'date' && !documentDate
            ? t('addDocument.date.skip')
            : undefined
      }
      saveLabel={t('common.save')}
      onSave={handleSave}
      saving={saving}
      overlay={photos.cropOverlay}
    >
      {renderStep()}
    </StepFormScreen>
  );
}

const styles = StyleSheet.create({
  clear: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 8 },
  clearText: { fontSize: 15, fontWeight: '600' },
});
