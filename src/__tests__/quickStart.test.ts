import { buildHomeEntries } from '@/lib/homeTimeline';
import { providerLabel, quickDocumentDetails, quickSubscriptionDetails, QUICK_GROUPS, QUICK_SERVICES } from '@/lib/quickStart';
import { SUBSCRIPTION_CATEGORIES } from '@/constants/subscriptionCategories';
import he from '@/locales/he.json';
import en from '@/locales/en.json';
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

  it('offers the Israeli household bills, each with a known category and its own wording', () => {
    expect(QUICK_GROUPS.map((g) => g.id)).toEqual(['cell', 'internet', 'tv', 'health']);
    const categories = SUBSCRIPTION_CATEGORIES.map((c) => c.id);
    for (const group of QUICK_GROUPS) {
      expect(categories).toContain(group.category);
      expect(group.providers.length).toBeGreaterThan(1);
      for (const locale of [he, en]) {
        const words = locale.quickStart.groups[group.id];
        expect(words.label).toBeTruthy();
        expect(words.name).toContain('{{provider}}');
      }
    }
  });

  it('names a provider in the app language', () => {
    const bezeq = QUICK_GROUPS.find((g) => g.id === 'internet')!.providers[0];
    expect(providerLabel(bezeq, 'he')).toBe('בזק');
    expect(providerLabel(bezeq, 'en')).toBe('Bezeq');
  });

  it('keeps the category it is given, even for a name the service list does not know', () => {
    const details = quickSubscriptionDetails('ביטוח משלים מכבי', 4500, 'ILS', 3, TODAY, 'health');
    expect(details).toMatchObject({ serviceName: 'ביטוח משלים מכבי', category: 'health', amountAgorot: 4500 });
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
