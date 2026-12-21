import { buildHomeEntries } from '@/lib/homeTimeline';
import { quickDocumentDetails, quickSubscriptionDetails, QUICK_SERVICES } from '@/lib/quickStart';
import { getCategoryForService } from '@/data/subscriptionServices';
import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import type { Document } from '@/types/documentTypes';

const TODAY = new Date(2026, 11, 21, 15, 30);

describe('quick start', () => {
  it('stores a document with only its expiry, at noon', () => {
    const details = quickDocumentDetails('passport', new Date(2031, 4, 2, 0, 0), 'Noa');
    expect(details).toEqual({ type: 'passport', ownerName: 'Noa', expirationDate: new Date(2031, 4, 2, 12, 0) });
  });

  it('stores a subscription as month to month at the regular price, with every shared field', () => {
    const details = quickSubscriptionDetails('Netflix', 5490, 'ILS', 3, TODAY);
    expect(details).toMatchObject({
      serviceName: 'Netflix',
      category: 'entertainment',
      currency: 'ILS',
      status: SubscriptionStatus.ACTIVE,
      isFree: false,
      isFreeTrial: false,
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      amountAgorot: 5490,
      billingDayOfMonth: 21,
      hasFixedPeriod: false,
      reminderDays: 3,
    });
    expect(details.trialEndsDate).toBeUndefined();
    expect(details.nextBillingDate).toBeUndefined();
  });

  it('knows the category of every service it offers', () => {
    for (const name of QUICK_SERVICES) expect(getCategoryForService(name)).not.toBeNull();
  });

  it('adds nothing to the home screen for a month-to-month subscription', () => {
    const sub = { id: 's', ...quickSubscriptionDetails('Spotify', 2290, 'ILS', 3, TODAY) } as Subscription;
    const doc = { id: 'd', ...quickDocumentDetails('id_card', new Date(2027, 0, 10), '') } as Document;
    const entries = buildHomeEntries(
      { credits: [], subscriptions: [sub], warranties: [], documents: [doc], occasions: [] },
      TODAY,
    );
    expect(entries.map((e) => e.key)).toEqual(['document:d']);
  });
});
