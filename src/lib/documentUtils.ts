import type { TFunction } from 'i18next';
import { hasDayPassed, normalizeTimestampOrNow } from './dateUtils';
import type { Document } from '@/types/documentTypes';

/** Stored as the expiry of a document that has none (see Document.noExpiry). */
export const NO_EXPIRY_DATE = new Date(2099, 11, 31);

/** The last day the document is valid, or undefined when it never expires. */
export function getDocumentExpirationDate(doc: Document): Date | undefined {
  return doc.noExpiry ? undefined : normalizeTimestampOrNow(doc.expirationDate);
}

/** True from the day after expirationDate — the document is valid through that whole day. */
export function documentNeedsRenewal(doc: Document): boolean {
  const expirationDate = getDocumentExpirationDate(doc);
  return !!expirationDate && hasDayPassed(expirationDate);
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
