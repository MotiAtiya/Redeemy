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

/** A provider's name in each language the app speaks. */
export interface QuickProvider {
  he: string;
  en: string;
}

/**
 * Household bills almost everyone in Israel pays: one row each, where the
 * provider is picked from a few. The saved name is the provider's, through the
 * group's `quickStart.groups.{id}.name` (e.g. "HOT Internet").
 */
export interface QuickGroup {
  id: 'cell' | 'internet' | 'tv' | 'health';
  icon: 'phone-portrait-outline' | 'wifi-outline' | 'tv-outline' | 'medkit-outline';
  category: string;
  providers: QuickProvider[];
}

export const QUICK_GROUPS: QuickGroup[] = [
  {
    id: 'cell',
    icon: 'phone-portrait-outline',
    category: 'communication',
    providers: [
      { he: 'פרטנר', en: 'Partner' },
      { he: 'סלקום', en: 'Cellcom' },
      { he: 'פלאפון', en: 'Pelephone' },
      { he: 'הוט מובייל', en: 'HOT Mobile' },
      { he: 'גולן טלקום', en: 'Golan Telecom' },
      { he: '012 מובייל', en: '012 Mobile' },
      { he: 'רמי לוי', en: 'Rami Levi' },
    ],
  },
  {
    id: 'internet',
    icon: 'wifi-outline',
    category: 'communication',
    providers: [
      { he: 'בזק', en: 'Bezeq' },
      { he: 'הוט', en: 'HOT' },
      { he: 'פרטנר', en: 'Partner' },
      { he: 'סלקום', en: 'Cellcom' },
    ],
  },
  {
    id: 'tv',
    icon: 'tv-outline',
    category: 'entertainment',
    providers: [
      { he: 'yes', en: 'yes' },
      { he: 'HOT', en: 'HOT' },
      { he: 'פרטנר TV', en: 'Partner TV' },
      { he: 'סלקום TV', en: 'Cellcom TV' },
    ],
  },
  {
    id: 'health',
    icon: 'medkit-outline',
    category: 'health',
    providers: [
      { he: 'כללית', en: 'Clalit' },
      { he: 'מכבי', en: 'Maccabi' },
      { he: 'מאוחדת', en: 'Meuhedet' },
      { he: 'לאומית', en: 'Leumit' },
    ],
  },
];

/** The provider's name as shown, in the app's language. */
export function providerLabel(provider: QuickProvider, language: string): string {
  return language === 'he' ? provider.he : provider.en;
}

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
  category?: string,
): SubscriptionDetails {
  const day = startOfDay(today);
  return subscriptionDetails(
    {
      kind: 'subscription',
      serviceName,
      category: category ?? getCategoryForService(serviceName) ?? 'other',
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
      perk: 'none',
    },
    undefined,
    reminderDays,
  );
}
