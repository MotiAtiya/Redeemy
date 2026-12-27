import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';

/**
 * Customer clubs (מועדוני לקוחות) are subscriptions in the 'loyalty' category:
 * free, or with a membership fee that is paid again when the membership ends
 * (stored as an annual subscription). A club may give a benefit in one month of
 * the year, the member's birthday or wedding anniversary month: almost every
 * club counts it by the calendar month, so only the month is stored.
 */

export const CLUB_CATEGORY = 'loyalty';

export type PerkType = NonNullable<Subscription['perkType']>;
export const PERK_TYPES: PerkType[] = ['birthday', 'anniversary'];

/** A monthly paid subscription in the loyalty category stays a subscription: no club charges every month. */
export function isClub(sub: Pick<Subscription, 'category' | 'isFree' | 'billingCycle'>): boolean {
  return sub.category === CLUB_CATEGORY && (sub.isFree || sub.billingCycle === SubscriptionBillingCycle.ANNUAL);
}

/** The month of the club's benefit (1–12), or null when it has none. */
export function perkMonth(sub: Subscription): number | null {
  if (!isClub(sub) || !sub.perkType || !sub.perkMonth) return null;
  return sub.perkMonth >= 1 && sub.perkMonth <= 12 ? sub.perkMonth : null;
}

/** True during the calendar month of the club's benefit. */
export function isPerkMonth(sub: Subscription, now: Date = new Date()): boolean {
  return perkMonth(sub) === now.getMonth() + 1;
}

/** The last day of the current month: until when this month's benefit can be used. */
export function endOfThisMonth(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth() + 1, 0);
}

/** Active clubs with a benefit, by its month. */
export function clubsByPerkMonth(subscriptions: Subscription[]): Map<number, Subscription[]> {
  const byMonth = new Map<number, Subscription[]>();
  for (const sub of subscriptions) {
    const month = sub.status === SubscriptionStatus.ACTIVE ? perkMonth(sub) : null;
    if (month) byMonth.set(month, [...(byMonth.get(month) ?? []), sub]);
  }
  // By name, so the same clubs always make the same reminder
  for (const clubs of byMonth.values()) clubs.sort((a, b) => a.serviceName.localeCompare(b.serviceName, 'he'));
  return byMonth;
}

/**
 * The month to suggest for a new club's benefit: the one the user gave the
 * latest club with the same kind of benefit (a birthday is the same in every club).
 */
export function suggestedPerkMonth(subscriptions: Subscription[], type: PerkType, exceptId?: string): number | undefined {
  return subscriptions
    .filter((s) => s.id !== exceptId && s.perkType === type && perkMonth(s))
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0]?.perkMonth;
}

/** Lower case, no quotes or punctuation, single spaces: "H&M", "ה.מ.", "פוקס-הום" compare by their words. */
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/["'`׳״.,\-–—_/\\()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "פוקס" matches "פוקס הום" and the other way round, by whole words only: "סופר" does not match "סופרלנד". */
function sameStore(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return long.startsWith(`${short} `);
}

/** The active club at a store, for a credit from that store: the same name, or one is the first words of the other. */
export function findClubForStore(subscriptions: Subscription[], storeName: string): Subscription | undefined {
  const store = normalizeName(storeName);
  if (!store) return undefined;
  const clubs = subscriptions.filter((s) => s.status === SubscriptionStatus.ACTIVE && isClub(s));
  return (
    clubs.find((s) => normalizeName(s.serviceName) === store) ??
    clubs.find((s) => sameStore(normalizeName(s.serviceName), store))
  );
}
