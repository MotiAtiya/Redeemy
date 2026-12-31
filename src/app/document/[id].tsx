import { VaultGate } from '@/components/redeemy/vault/VaultGate';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DetailCard, DetailRow } from '@/components/redeemy/DetailRow';
import { DetailScreen } from '@/components/redeemy/DetailScreen';
import { DocumentRenewalPrompt } from '@/components/redeemy/DocumentRenewalPrompt';
import { FileList } from '@/components/redeemy/FileList';
import { HeroCard } from '@/components/redeemy/HeroCard';
import { LinkRow } from '@/components/redeemy/LinkRow';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { NotesRow } from '@/components/redeemy/NotesRow';
import { documentTypeInfo } from '@/constants/documentTypes';
import { documentNeedsRenewal, getDocumentDate, getDocumentExpirationDate, getDocumentTypeLabel } from '@/lib/documentUtils';
import { exitScreen } from '@/lib/exitScreen';
import { expiryBadge } from '@/lib/expiryBadge';
import { deleteDocument } from '@/lib/firestoreDocuments';
import { formatDate } from '@/lib/formatDate';
import { openFile } from '@/lib/openFile';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useSettingsStore } from '@/stores/settingsStore';

export default function GatedDocumentDetailScreen() {
  return (
    <VaultGate>
      <DocumentDetailScreen />
    </VaultGate>
  );
}

function DocumentDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const document = useDocumentsStore((s) => s.documents.find((d) => d.id === id));

  if (!document) return <MissingItem feature="documents" message={t('document.notFound')} />;
  const typeLabel = getDocumentTypeLabel(document, t);
  const expirationDate = getDocumentExpirationDate(document);
  const documentDate = getDocumentDate(document);
  const { date: dateKind, renewalUrl } = documentTypeInfo(document.type);
  const files = document.files ?? [];

  return (
    <DetailScreen
      feature="documents"
      kind="document"
      item={document}
      images={document.images}
      photoCaption={{
        title: `${typeLabel} · ${document.ownerName}`,
        detail: expirationDate ? t('photoViewer.validUntil', { date: formatDate(expirationDate, dateFormat) }) : t('badge.noExpiry'),
        code: document.notes?.trim() || undefined,
        fileName: [typeLabel, document.ownerName].filter(Boolean).join(' - '),
      }}
      onEdit={() => router.push(`/add-document?documentId=${document.id}`)}
      deletion={{
        message: t('document.delete.message', { name: typeLabel }),
        removeFromStore: () => useDocumentsStore.getState().removeDocument(document.id),
        deleteFromServer: () => deleteDocument(document.id),
      }}
    >
      <HeroCard main={typeLabel} detail={document.ownerName} badge={expiryBadge(expirationDate, t)} />
      {documentNeedsRenewal(document) && (
        <DocumentRenewalPrompt document={document} onResolved={() => exitScreen('/(tabs)/vault?show=documents')} />
      )}
      <FileList files={files.map((file) => ({ type: 'existing', file }))} onOpen={(index) => void openFile(files[index].url)} />
      <DetailCard>
        {!!document.insurer && <DetailRow icon="shield-checkmark-outline" label={t('addDocument.insurer.label')} value={document.insurer} />}
        {documentDate && (
          <DetailRow
            icon="calendar-clear-outline"
            label={t(`addDocument.date.${dateKind ?? 'issued'}.summary`)}
            value={formatDate(documentDate, dateFormat)}
          />
        )}
        {/* Without an expiry the badge above already says so */}
        {expirationDate && (
          <DetailRow
            icon="calendar-outline"
            label={t(dateKind === 'start' ? 'addDocument.summary.contractEnd' : 'document.detail.expiration')}
            value={formatDate(expirationDate, dateFormat)}
          />
        )}
        {!!document.notes && <NotesRow label={t('document.detail.notes')} notes={document.notes} />}
        {!!document.link && <LinkRow label={t('document.detail.link')} url={document.link} />}
        {renewalUrl && <LinkRow label={t('document.detail.renewal')} url={renewalUrl} />}
      </DetailCard>
    </DetailScreen>
  );
}
