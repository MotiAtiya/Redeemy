import type { TFunction } from 'i18next';
import { hasDayPassed, normalizeTimestamp, normalizeTimestampOrNow } from './dateUtils';
import { DOCUMENT_TYPES } from '@/constants/documentTypes';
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

/** Whose document it is and, for a policy, the company: "מאזדה 3 · הראל". */
export function getDocumentSubtitle(doc: Pick<Document, 'ownerName' | 'insurer'>): string {
  return [doc.ownerName, doc.insurer].filter(Boolean).join(' · ');
}

/** When the contract started or the certificate was issued, if it was given. */
export function getDocumentDate(doc: Pick<Document, 'documentDate'>): Date | undefined {
  return normalizeTimestamp(doc.documentDate);
}

/**
 * Localized document type, e.g. "ביטוח (רכב)". A custom type uses the name the user typed.
 * A type this version doesn't know (from a newer one) reads as "other".
 */
export function getDocumentTypeLabel(
  doc: Pick<Document, 'type' | 'customTypeName' | 'typeDetail'>,
  t: TFunction,
): string {
  const known = doc.type in DOCUMENT_TYPES && doc.type !== 'other';
  const base = known ? t(`documents.types.${doc.type}`) : doc.customTypeName || t('documents.types.other');
  return doc.typeDetail ? `${base} (${doc.typeDetail})` : base;
}
