import { useTranslation } from 'react-i18next';
import { getDocumentTypeLabel } from '@/lib/documentUtils';
import { isolate } from '@/lib/textStart';
import type { Document } from '@/types/documentTypes';
import type { UndatedItem } from './MissingDateSheet';

/** "הדרכון", "רישיון הרכב": the paper with its article, for a sentence. Its plain name when there is no wording for it. */
export function useTheDocument() {
  const { t } = useTranslation();
  return (doc: Document) => t(`documents.the.${doc.type}`, { defaultValue: getDocumentTypeLabel(doc, t) });
}

/** "עד מתי הדרכון בתוקף?" */
export function useDateQuestion() {
  const { t } = useTranslation();
  const theDocument = useTheDocument();
  return (target: UndatedItem): string =>
    t('quickAdd.dateSheet.question', {
      name: target.kind === 'document'
        ? theDocument(target.item)
        : t('quickAdd.dateSheet.credit', { name: isolate(target.item.storeName) }),
    });
}
