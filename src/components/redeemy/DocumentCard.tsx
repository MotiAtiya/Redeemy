import { useTranslation } from 'react-i18next';
import { documentTypeInfo } from '@/constants/documentTypes';
import { getDocumentExpirationDate, getDocumentSubtitle, getDocumentTypeLabel } from '@/lib/documentUtils';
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
      icon={documentTypeInfo(document.type).icon}
      photoUrl={document.images?.[0]?.thumbnailUrl ?? document.thumbnailUrl ?? document.files?.find((f) => f.thumbnailUrl)?.thumbnailUrl}
      title={getDocumentTypeLabel(document, t)}
      subtitle={getDocumentSubtitle(document)}
      badge={expiryBadge(getDocumentExpirationDate(document), t, document.dateMissing)}
      onPress={onPress}
    />
  );
}
