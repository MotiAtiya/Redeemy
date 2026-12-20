import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DetailCard, DetailRow } from '@/components/redeemy/DetailRow';
import { DetailScreen } from '@/components/redeemy/DetailScreen';
import { DocumentRenewalPrompt } from '@/components/redeemy/DocumentRenewalPrompt';
import { HeroCard } from '@/components/redeemy/HeroCard';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { NotesRow } from '@/components/redeemy/NotesRow';
import { documentNeedsRenewal, getDocumentExpirationDate, getDocumentTypeLabel } from '@/lib/documentUtils';
import { exitScreen } from '@/lib/exitScreen';
import { expiryBadge } from '@/lib/expiryBadge';
import { deleteDocument } from '@/lib/firestoreDocuments';
import { formatDate } from '@/lib/formatDate';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useSettingsStore } from '@/stores/settingsStore';

export default function DocumentDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const document = useDocumentsStore((s) => s.documents.find((d) => d.id === id));

  if (!document) return <MissingItem feature="documents" message={t('document.notFound')} />;
  const typeLabel = getDocumentTypeLabel(document, t);
  const expirationDate = getDocumentExpirationDate(document);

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
        <DocumentRenewalPrompt document={document} onResolved={() => exitScreen('/(tabs)/documents')} />
      )}
      <DetailCard>
        {/* Without an expiry the badge above already says so */}
        {expirationDate && (
          <DetailRow icon="calendar-outline" label={t('document.detail.expiration')} value={formatDate(expirationDate, dateFormat)} />
        )}
        {!!document.notes && <NotesRow label={t('document.detail.notes')} notes={document.notes} />}
      </DetailCard>
    </DetailScreen>
  );
}
