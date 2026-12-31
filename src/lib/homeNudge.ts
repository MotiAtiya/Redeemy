import { CreditStatus, type Credit } from '@/types/creditTypes';
import type { Document, DocumentType } from '@/types/documentTypes';
import { calendarDaysUntil, normalizeTimestamp } from './dateUtils';

/**
 * The one thing home suggests completing: an item added without its date first
 * (nothing can remind of it), then a photo of an identity paper. Only the user's
 * own items, and never again after "not now".
 */
export type HomeNudge =
  | { kind: 'date'; key: string; item: { kind: 'document'; item: Document } | { kind: 'credit'; item: Credit } }
  | { kind: 'photo'; key: string; document: Document };

/** The papers people are asked to show when they don't have them along. */
const PHOTO_TYPES: DocumentType[] = ['id_card', 'passport', 'driving_license', 'vehicle_license'];
/** Someone who has kept a document for longer without a photo wants it so. */
const PHOTO_DAYS = 30;

export const dateKey = (id: string) => `date:${id}`;
export const photoKey = (id: string) => `photo:${id}`;
export const billingDayKey = (id: string) => `billing-day:${id}`;

export function hasAttachment(doc: Document): boolean {
  return !!(doc.images?.length || doc.imageUrl || doc.files?.length);
}

export function pickHomeNudge(
  lists: { documents: Document[]; credits: Credit[] },
  userId: string | undefined,
  dismissed: string[],
  now: Date = new Date(),
): HomeNudge | null {
  if (!userId) return null;
  const isMine = (item: { id: string; userId: string }) => item.userId === userId && !item.id.startsWith('temp-');
  const documents = lists.documents.filter(isMine);

  const undatedDocument = documents.find((d) => d.dateMissing && !dismissed.includes(dateKey(d.id)));
  if (undatedDocument) return { kind: 'date', key: dateKey(undatedDocument.id), item: { kind: 'document', item: undatedDocument } };
  const undatedCredit = lists.credits.find(
    (c) => isMine(c) && c.dateMissing && c.status === CreditStatus.ACTIVE && !dismissed.includes(dateKey(c.id)),
  );
  if (undatedCredit) return { kind: 'date', key: dateKey(undatedCredit.id), item: { kind: 'credit', item: undatedCredit } };

  const unpictured = documents.find((d) => {
    const added = normalizeTimestamp(d.createdAt);
    return PHOTO_TYPES.includes(d.type)
      && !d.dateMissing
      && !hasAttachment(d)
      && !!added && calendarDaysUntil(now, added) <= PHOTO_DAYS
      && !dismissed.includes(photoKey(d.id));
  });
  return unpictured ? { kind: 'photo', key: photoKey(unpictured.id), document: unpictured } : null;
}
