import { CreditStatus, type Credit } from '@/types/creditTypes';
import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import { addMonths, addYears, normalizeTimestamp } from './dateUtils';
import { sumByCurrency } from './formatCurrency';
import { getRegularAmountAgorot } from './subscriptionUtils';

type Totals = Partial<Record<string, number>>;

export interface Savings {
  /** Credits used this year, at what was left on them. */
  credits: Totals;
  /** Charges that did not happen this year because a subscription was cancelled or not renewed. */
  subscriptions: Totals;
  total: Totals;
}

function startOfYear(now: Date): Date {
  return new Date(now.getFullYear(), 0, 1);
}

/**
 * How many charges a subscription would have made this year after it ended,
 * up to today. Counted from the day it ended: a monthly one charges once a month
 * from then, an annual one on its renewal date.
 */
export function chargesSkipped(sub: Subscription, now: Date = new Date()): number {
  const ended = normalizeTimestamp(sub.status === SubscriptionStatus.CANCELLED ? sub.cancelledAt : sub.expiredAt);
  if (!ended || ended > now) return 0;
  const yearStart = startOfYear(now);
  let count = 0;

  if (sub.billingCycle === SubscriptionBillingCycle.ANNUAL) {
    let renewal = normalizeTimestamp(sub.nextBillingDate);
    if (!renewal) return 0;
    while (renewal <= ended) renewal = addYears(renewal, 1);
    for (; renewal <= now; renewal = addYears(renewal, 1)) {
      if (renewal >= yearStart) count++;
    }
    return count;
  }

  for (let m = 1; ; m++) {
    const charge = addMonths(ended, m);
    if (charge > now) break;
    if (charge >= yearStart) count++;
  }
  return count;
}

/** What the user kept this calendar year, per currency. */
export function computeSavings(credits: Credit[], subscriptions: Subscription[], now: Date = new Date()): Savings {
  const yearStart = startOfYear(now);

  const usedCredits = credits.filter((c) => {
    const at = normalizeTimestamp(c.redeemedAt);
    return c.status === CreditStatus.REDEEMED && !!at && at >= yearStart && at <= now;
  });

  const skipped = subscriptions
    .filter((s) => !s.isFree && (s.status === SubscriptionStatus.CANCELLED || s.status === SubscriptionStatus.EXPIRED))
    .map((s) => ({ currency: s.currency, amount: getRegularAmountAgorot(s) * chargesSkipped(s, now) }))
    .filter((s) => s.amount > 0);

  const creditTotals = sumByCurrency(usedCredits.map((c) => ({ currency: c.currency, amount: c.amount })));
  const subscriptionTotals = sumByCurrency(skipped);
  const total = sumByCurrency([
    ...Object.entries(creditTotals).map(([currency, amount]) => ({ currency, amount: amount ?? 0 })),
    ...Object.entries(subscriptionTotals).map(([currency, amount]) => ({ currency, amount: amount ?? 0 })),
  ]);
  return { credits: creditTotals, subscriptions: subscriptionTotals, total };
}
