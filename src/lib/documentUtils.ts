import type { TFunction } from 'i18next';
import { hasDayPassed, normalizeTimestampOrNow } from './dateUtils';
import type { Document } from '@/types/documentTypes';

/**
 * Returns the document's expirationDate as a Date (it may arrive as a
 * Firestore Timestamp during initial load).
 */
export function getDocumentExpirationDate(doc: Document): Date {
  return normalizeTimestampOrNow(doc.expirationDate);
}

/** True from the day after expirationDate — the document is valid through that whole day. */
export function documentNeedsRenewal(doc: Document): boolean {
  return hasDayPassed(getDocumentExpirationDate(doc));
}

/** Localized document type, e.g. "ביטוח (רכב)". A custom type uses the name the user typed. */
export function getDocumentTypeLabel(
  doc: Pick<Document, 'type' | 'customTypeName' | 'typeDetail'>,
  t: TFunction,
): string {
  const base = doc.type === 'other' && doc.customTypeName
    ? doc.customTypeName
    : t(`documents.types.${doc.type}`);
  return doc.typeDetail ? `${base} (${doc.typeDetail})` : base;
}
