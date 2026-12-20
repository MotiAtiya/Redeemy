import { useTranslation } from 'react-i18next';
import { DOCUMENT_TYPE_ICONS } from '@/constants/documentTypeIcons';
import { getDocumentExpirationDate, getDocumentTypeLabel } from '@/lib/documentUtils';
import { expiryBadge } from '@/lib/expiryBadge';
import type { Document } from '@/types/documentTypes';
import { ItemCard } from './ItemCard';

interface Props {
  document: Document;
  onPress: () => void;
}

export function DocumentCard({ document, onPress }: Props) {
  const { t } = useTranslation();
  return (
    <ItemCard
      item={document}
      icon={DOCUMENT_TYPE_ICONS[document.type]}
      photoUrl={document.images?.[0]?.thumbnailUrl ?? document.thumbnailUrl}
      title={getDocumentTypeLabel(document, t)}
      subtitle={document.ownerName}
      badge={expiryBadge(getDocumentExpirationDate(document), t)}
      onPress={onPress}
    />
  );
}
