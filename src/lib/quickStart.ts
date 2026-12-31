import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';
import { documentTypeInfo } from '@/constants/documentTypes';
import { getCategoryForService } from '@/data/subscriptionServices';
import type { CurrencyCode } from '@/stores/settingsStore';
import { CreditStatus, type Credit } from '@/types/creditTypes';
import type { Document, DocumentType } from '@/types/documentTypes';
import type { Occasion } from '@/types/occasionTypes';
import { SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import { atNoon } from './dateUtils';
import { NO_EXPIRY_DATE } from './documentUtils';
import { parseAmountToAgot } from './formatCurrency';
import { formatHebrewDate } from './hebrewDate';
import type { HebrewDateFields } from './hebrewDateInput';
import { occasionDate, type Calendar } from './occasionForm';
import type { ItemDetails } from './saveItem';
import { DEFAULT_REVIEW_MONTHS, subscriptionDetails, type SubscriptionDetails } from './subscriptionForm';

/**
 * Quick add: several items in one go, each with only what its reminder needs.
 * The user ticks what they have (QUICK_SECTIONS), then answers a question or two
 * about each. The first thing a new user does, and open to everyone from the +.
 */

type IconName = ComponentProps<typeof Ionicons>['name'];

/** A provider's name in each language the app speaks. */
export interface QuickProvider {
  he: string;
  en: string;
}

/**
 * Household bills almost everyone in Israel pays: one item each, where the
 * provider is picked from a few. The saved name is the provider's, through the
 * group's `quickAdd.groups.{id}.name` (e.g. "HOT Internet").
 */
export interface QuickGroup {
  id: 'cell' | 'internet' | 'health';
  icon: IconName;
  category: string;
  providers: QuickProvider[];
}

export const QUICK_GROUPS: Record<QuickGroup['id'], QuickGroup> = {
  cell: {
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
  internet: {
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
  health: {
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
};

export type QuickItem =
  | { id: string; kind: 'document'; type: DocumentType }
  | { id: string; kind: 'group'; group: QuickGroup }
  | { id: string; kind: 'service'; name: string }
  | { id: string; kind: 'birthday' }
  | { id: string; kind: 'credit' };

const documentItem = (type: DocumentType): QuickItem => ({ id: type, kind: 'document', type });
const groupItem = (id: QuickGroup['id']): QuickItem => ({ id, kind: 'group', group: QUICK_GROUPS[id] });
const serviceItem = (name: string): QuickItem => ({ id: name, kind: 'service', name });

export interface QuickSection {
  key: 'documents' | 'bills' | 'dates' | 'subscriptions';
  items: QuickItem[];
}

export const QUICK_SECTIONS: QuickSection[] = [
  { key: 'documents', items: [documentItem('id_card'), documentItem('passport'), documentItem('driving_license'), documentItem('vehicle_license')] },
  { key: 'bills', items: [groupItem('cell'), groupItem('internet'), documentItem('car_insurance'), groupItem('health')] },
  { key: 'dates', items: [{ id: 'birthday', kind: 'birthday' }, { id: 'credit', kind: 'credit' }] },
  { key: 'subscriptions', items: ['Netflix', 'Spotify', 'YouTube Premium', 'ChatGPT Plus'].map(serviceItem) },
];

/** In the order they are shown and asked about. */
export const QUICK_ITEMS: QuickItem[] = QUICK_SECTIONS.flatMap((section) => section.items);

export function quickIcon(item: QuickItem): IconName {
  switch (item.kind) {
    case 'document': return documentTypeInfo(item.type).icon;
    case 'group': return item.group.icon;
    case 'service': return 'repeat-outline';
    case 'birthday': return 'gift-outline';
    case 'credit': return 'pricetag-outline';
  }
}

/** The answers about one item. Each kind uses some of them. */
export interface QuickAnswer {
  /** Whose document, which car, whose birthday, or which store. */
  name: string;
  /** A document's owner is typed, not picked from the household. */
  otherName: boolean;
  /** The expiry, or the birthday when it is typed in the Gregorian calendar. */
  date: Date | null;
  /** A credit that never expires. */
  noExpiry: boolean;
  /** Index into the group's providers. */
  provider: number | null;
  /** Per month, or what is left of a credit. */
  price: string;
  calendar: Calendar;
  hebrew: HebrewDateFields;
}

export const EMPTY_ANSWER: QuickAnswer = {
  name: '', otherName: false, date: null, noExpiry: false, provider: null, price: '', calendar: 'gregorian', hebrew: {},
};

export type QuickMissing = 'provider' | 'price' | 'name' | 'date';

function birthdayDate(answer: QuickAnswer) {
  return occasionDate(
    { entry: answer.calendar, marking: answer.calendar, gregorianDate: answer.date, hebrewFields: answer.hebrew, afterSunset: false },
    answer.calendar,
  );
}

/** The first answer the item still needs, or null when it has everything. */
export function quickMissing(item: QuickItem, answer: QuickAnswer): QuickMissing | null {
  const priced = parseAmountToAgot(answer.price) > 0;
  const named = answer.name.trim().length > 0;
  switch (item.kind) {
    // "Someone else" was chosen, and not said who
    case 'document': return answer.otherName && !named ? 'name' : answer.date ? null : 'date';
    case 'group': return answer.provider === null ? 'provider' : priced ? null : 'price';
    case 'service': return priced ? null : 'price';
    case 'birthday': return !named ? 'name' : birthdayDate(answer).eventDate ? null : 'date';
    case 'credit': return !named ? 'name' : !priced ? 'price' : answer.date || answer.noExpiry ? null : 'date';
  }
}

/**
 * Whether it can be saved as it is. A document or a credit without its date can:
 * it is marked as missing it (`dateMissing`) and the app asks again. Anything else
 * would be saved with a made-up answer.
 */
export function canSaveQuick(item: QuickItem, answer: QuickAnswer): boolean {
  const missing = quickMissing(item, answer);
  return missing === null || (missing === 'date' && item.kind !== 'birthday');
}

/** The provider's name as shown, in the app's language. */
export function providerLabel(provider: QuickProvider, language: string): string {
  return language === 'he' ? provider.he : provider.en;
}

export function quickDocumentDetails(type: DocumentType, expires: Date | null, ownerName: string): ItemDetails<Document> {
  return expires
    ? { type, ownerName, expirationDate: atNoon(expires) }
    : { type, ownerName, expirationDate: NO_EXPIRY_DATE, noExpiry: true, dateMissing: true };
}

/** Month to month at the regular price. The billing day is not known: it is asked on the subscription's screen. */
export function quickSubscriptionDetails(
  serviceName: string,
  amountAgorot: number,
  currency: CurrencyCode,
  reminderDays: number,
  category?: string,
): SubscriptionDetails {
  const unused = new Date();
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
      nextCharge: null,
      discountEnd: unused,
      term: 'open',
      termEnd: unused,
      reviewMonths: DEFAULT_REVIEW_MONTHS,
      perk: 'none',
    },
    undefined,
    reminderDays,
  );
}

/** Marked every year by the calendar its date was given in. */
export function quickBirthdayDetails(answer: QuickAnswer): ItemDetails<Occasion> {
  const { eventDate, hebrewDate } = birthdayDate(answer);
  if (!eventDate) throw new Error('A birthday needs its date');
  const useHebrewDate = answer.calendar === 'hebrew';
  return {
    type: 'birthday',
    name: answer.name.trim(),
    eventDate: atNoon(eventDate),
    afterSunset: false,
    useHebrewDate,
    ...(useHebrewDate && hebrewDate
      ? { hebrewDateStr: formatHebrewDate(hebrewDate), hebrewDay: hebrewDate.getDate(), hebrewMonth: hebrewDate.getMonth() }
      : {}),
  };
}

export function quickCreditDetails(answer: QuickAnswer, currency: CurrencyCode, reminderDays: number, category: string): ItemDetails<Credit> {
  return {
    storeName: answer.name.trim(),
    amount: parseAmountToAgot(answer.price),
    currency,
    category,
    expirationDate: answer.noExpiry || !answer.date ? undefined : atNoon(answer.date),
    dateMissing: !answer.noExpiry && !answer.date ? true : undefined,
    reminderDays,
    notes: '',
    status: CreditStatus.ACTIVE,
  };
}

/** What the user already keeps, to be said beside each item: names of owners, providers, or true. */
export function quickExisting(
  item: QuickItem,
  lists: { documents: Document[]; subscriptions: Subscription[] },
): string[] | boolean {
  const active = lists.subscriptions.filter((s) => s.status === SubscriptionStatus.ACTIVE);
  switch (item.kind) {
    case 'document':
      return unique(lists.documents.filter((d) => d.type === item.type).map((d) => d.ownerName));
    case 'group': {
      const { providers, category } = item.group;
      const names = active.filter((s) => s.category === category).map((s) => s.serviceName.trim());
      return unique(names.filter((name) => providers.some((p) => matchesGroup(name, item.group, p))));
    }
    case 'service':
      return active.some((s) => s.serviceName.trim().toLowerCase() === item.name.toLowerCase());
    default:
      return false;
  }
}

/** The name a group saves, in either language: "פרטנר" is a phone line, "פרטנר אינטרנט" the internet. */
function matchesGroup(name: string, group: QuickGroup, provider: QuickProvider): boolean {
  const names = [provider.he, provider.en].map((p) => p.toLowerCase());
  const lower = name.toLowerCase();
  if (group.id === 'cell') return names.includes(lower);
  if (group.id === 'internet') return names.some((p) => lower === `${p} אינטרנט` || lower === `${p} internet`);
  return names.some((p) => lower === `ביטוח משלים ${p}` || lower === `${p} supplementary insurance`);
}

const unique = (names: string[]) => [...new Set(names.map((name) => name.trim()).filter(Boolean))];
