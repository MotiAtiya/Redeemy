import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams } from 'expo-router';
import { ChoiceCards } from '@/components/redeemy/ChoiceCards';
import { ExpiryField } from '@/components/redeemy/ExpiryField';
import { FormField } from '@/components/redeemy/FormField';
import { FieldLabel, FormStep } from '@/components/redeemy/FormStep';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { PhotoPickerStep } from '@/components/redeemy/PhotoPickerStep';
import { StepFormScreen } from '@/components/redeemy/StepFormScreen';
import { SummaryStep } from '@/components/redeemy/SummaryStep';
import { DOCUMENT_TYPE_OPTIONS } from '@/constants/documentTypeIcons';
import { useExpiryText } from '@/hooks/useExpiryText';
import { itemImages, useFormPhotos } from '@/hooks/useFormPhotos';
import { useItemSave } from '@/hooks/useItemSave';
import { useStepForm } from '@/hooks/useStepForm';
import { NO_EXPIRY_DATE, getDocumentExpirationDate } from '@/lib/documentUtils';
import { initialExpiry, isExpiryAnswered } from '@/lib/expiryAnswer';
import { createDocument, updateDocument } from '@/lib/firestoreDocuments';
import { saveItem } from '@/lib/saveItem';
import { useDocumentsStore } from '@/stores/documentsStore';
import type { Document, DocumentType } from '@/types/documentTypes';

type StepId = 'type' | 'customType' | 'owner' | 'expiration' | 'photo' | 'summary';

const FALLBACK = '/(tabs)/documents';

export default function AddDocumentScreen() {
  const { t } = useTranslation();
  const { documentId } = useLocalSearchParams<{ documentId?: string }>();
  const ready = useDocumentsStore((s) => !documentId || s.documents.some((item) => item.id === documentId));
  // The form is filled once, when it opens, so an edit must wait for its item
  if (!ready) return <MissingItem feature="documents" message={t('document.notFound')} />;
  return <AddDocumentForm documentId={documentId} />;
}

function AddDocumentForm({ documentId }: { documentId?: string }) {
  const { t } = useTranslation();
  const expiryText = useExpiryText();
  const [existing] = useState(() => useDocumentsStore.getState().documents.find((d) => d.id === documentId));
  // An expired document stays in the list, so its date may stay as it is in an edit
  const [storedDate] = useState(() => existing && getDocumentExpirationDate(existing));

  const [type, setType] = useState<DocumentType>(existing?.type ?? 'id_card');
  const [customTypeName, setCustomTypeName] = useState(existing?.customTypeName ?? '');
  const [ownerName, setOwnerName] = useState(existing?.ownerName ?? '');
  const [typeDetail, setTypeDetail] = useState(existing?.typeDetail ?? '');
  const [expiry, setExpiry] = useState(() =>
    initialExpiry(existing && { date: storedDate, noExpiry: !!existing.noExpiry }, { keepPast: true }),
  );
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const photos = useFormPhotos(itemImages(existing));
  const isOther = type === 'other';

  const { saving, save } = useItemSave('document', !!existing, FALLBACK);
  const form = useStepForm<StepId>({
    steps: ['type', ...(isOther ? (['customType'] as const) : []), 'owner', 'expiration', 'photo', 'summary'],
    isEditing: !!existing,
    values: [type, customTypeName, ownerName, typeDetail, expiry, notes, photos.items],
    saving,
    fallback: FALLBACK,
  });

  const hasTypeName = !isOther || customTypeName.trim().length > 0;
  const hasOwner = ownerName.trim().length > 0;
  const hasExpiry = isExpiryAnswered(expiry, storedDate);
  const answered: Record<StepId, boolean> = {
    type: true,
    customType: hasTypeName,
    owner: hasOwner,
    expiration: hasExpiry,
    photo: true,
    summary: hasTypeName && hasOwner && hasExpiry,
  };

  function handleSave() {
    const store = useDocumentsStore.getState();
    void save(() =>
      saveItem<Document>({
        existing,
        details: {
          type,
          customTypeName: isOther ? customTypeName.trim() : undefined,
          typeDetail: typeDetail.trim() || undefined,
          ownerName: ownerName.trim(),
          expirationDate: expiry.noExpiry || !expiry.date ? NO_EXPIRY_DATE : expiry.date,
          noExpiry: expiry.noExpiry || undefined,
          notes: notes.trim() || undefined,
        },
        photos: { folder: 'documents', before: photos.before, items: photos.items },
        store: { add: store.addDocument, update: store.updateDocument, remove: store.removeDocument },
        create: createDocument,
        update: updateDocument,
      }),
    );
  }

  const detailLabel = t('common.optional', { label: t('addDocument.typeDetail.label') });

  function renderStep() {
    switch (form.step) {
      case 'type':
        return (
          <FormStep title={t('addDocument.step.type')}>
            <ChoiceCards
              label={t('addDocument.step.type')}
              options={DOCUMENT_TYPE_OPTIONS.map((option) => ({
                value: option.type,
                title: t(`documents.types.${option.type}`),
                icon: option.icon,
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
              onSubmitEditing={hasTypeName ? form.goNext : undefined}
            />
          </FormStep>
        );
      case 'owner':
        return (
          <FormStep title={t('addDocument.step.owner')}>
            <FormField
              value={ownerName}
              onChangeText={setOwnerName}
              label={t('addDocument.step.owner')}
              placeholder={t('addDocument.ownerPlaceholder')}
              autoFocus
              returnKeyType="next"
              onSubmitEditing={hasOwner ? form.goNext : undefined}
            />
            <FieldLabel>{detailLabel}</FieldLabel>
            <FormField
              value={typeDetail}
              onChangeText={setTypeDetail}
              label={detailLabel}
              placeholder={t(`addDocument.typeDetail.placeholder.${type}`)}
              autoCapitalize="sentences"
              returnKeyType="done"
            />
          </FormStep>
        );
      case 'expiration':
        return (
          <FormStep title={t('addDocument.step.expiration')}>
            <ExpiryField value={expiry} onChange={setExpiry} label={t('addDocument.step.expiration')} quickMonths={[12, 60, 120]} />
          </FormStep>
        );
      case 'photo':
        return <PhotoPickerStep title={t('addDocument.step.photo')} photos={photos} />;
      case 'summary':
        return (
          <SummaryStep
            title={t('addDocument.step.summary')}
            photos={photos.items}
            rows={[
              {
                label: t('addDocument.summary.type'),
                value: t(`documents.types.${type}`),
                icon: DOCUMENT_TYPE_OPTIONS.find((option) => option.type === type)?.icon,
                onEdit: () => form.openStep('type'),
              },
              isOther
                ? { label: t('addDocument.customTypePlaceholder'), value: customTypeName.trim(), onEdit: () => form.openStep('customType') }
                : null,
              {
                label: t('addDocument.summary.owner'),
                value: hasOwner && typeDetail.trim() ? `${ownerName.trim()} (${typeDetail.trim()})` : ownerName.trim(),
                onEdit: () => form.openStep('owner'),
              },
              {
                label: t('addDocument.summary.expiration'),
                value: expiryText(expiry, storedDate),
                onEdit: () => form.openStep('expiration'),
              },
              { label: t('common.photos'), value: String(photos.items.length || t('common.none')), onEdit: () => form.openStep('photo') },
            ]}
            notes={{ placeholder: t('addDocument.notesPlaceholder'), value: notes, onChange: setNotes }}
          />
        );
    }
  }

  return (
    <StepFormScreen
      title={t(existing ? 'addDocument.titleEdit' : 'addDocument.title')}
      form={form}
      canContinue={answered[form.step]}
      continueLabel={form.step === 'photo' && photos.items.length === 0 ? t('common.continueWithoutPhoto') : undefined}
      saveLabel={t('common.save')}
      onSave={handleSave}
      saving={saving}
      overlay={photos.cropOverlay}
    >
      {renderStep()}
    </StepFormScreen>
  );
}
