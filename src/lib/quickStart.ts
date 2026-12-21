import { getCategoryForService } from '@/data/subscriptionServices';
import type { CurrencyCode } from '@/stores/settingsStore';
import type { Document, DocumentType } from '@/types/documentTypes';
import { atNoon, startOfDay } from './dateUtils';
import type { ItemDetails } from './saveItem';
import { DEFAULT_REVIEW_MONTHS, subscriptionDetails, type SubscriptionDetails } from './subscriptionForm';

/**
 * The first-run "what do you already have?" step: common documents with only
 * their expiry, and popular subscriptions with only their monthly price. The
 * rest can be filled in later on each item.
 */

export const QUICK_DOCUMENTS: DocumentType[] = ['id_card', 'passport', 'driving_license', 'vehicle_license'];

export const QUICK_SERVICES = [
  'Netflix', 'Spotify', 'YouTube Premium', 'Disney+', 'ChatGPT Plus', 'Apple iCloud+', 'Amazon Prime',
] as const;

export function quickDocumentDetails(type: DocumentType, expires: Date, ownerName: string): ItemDetails<Document> {
  return { type, ownerName, expirationDate: atNoon(expires) };
}

/** Month to month at the regular price. The day it was added stands in for the billing day (display only). */
export function quickSubscriptionDetails(
  serviceName: string,
  amountAgorot: number,
  currency: CurrencyCode,
  reminderDays: number,
  today: Date = new Date(),
): SubscriptionDetails {
  const day = startOfDay(today);
  return subscriptionDetails(
    {
      serviceName,
      category: getCategoryForService(serviceName) ?? 'other',
      currency,
      notes: '',
      billing: 'monthly',
      amountAgorot,
      offer: 'regular',
      discountAgorot: 0,
      nextCharge: day,
      discountEnd: day,
      term: 'open',
      termEnd: day,
      reviewMonths: DEFAULT_REVIEW_MONTHS,
    },
    undefined,
    reminderDays,
  );
}
