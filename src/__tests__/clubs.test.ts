import { clubsByPerkMonth, findClubForStore, isClub, isPerkMonth, suggestedPerkMonth } from '@/lib/clubs';
import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';

const club = (o: Partial<Subscription> = {}) =>
  ({
    id: 'c', serviceName: 'פוקס', category: 'loyalty', isFree: true, isFreeTrial: false,
    billingCycle: SubscriptionBillingCycle.MONTHLY, status: SubscriptionStatus.ACTIVE,
    createdAt: new Date(2026, 0, 1), updatedAt: new Date(2026, 0, 1), ...o,
  }) as Subscription;

describe('isClub', () => {
  it('is a free or yearly subscription in the club category', () => {
    expect(isClub(club())).toBe(true);
    expect(isClub(club({ isFree: false, billingCycle: SubscriptionBillingCycle.ANNUAL }))).toBe(true);
  });
  it('leaves a monthly paid one, and other categories, as subscriptions', () => {
    expect(isClub(club({ isFree: false }))).toBe(false);
    expect(isClub(club({ category: 'entertainment' }))).toBe(false);
  });
});

describe('the benefit month', () => {
  it('is on during its calendar month only', () => {
    const c = club({ perkType: 'birthday', perkMonth: 3 });
    expect(isPerkMonth(c, new Date(2027, 2, 1))).toBe(true);
    expect(isPerkMonth(c, new Date(2027, 2, 31, 23))).toBe(true);
    expect(isPerkMonth(c, new Date(2027, 3, 1))).toBe(false);
  });
  it('needs a type, a valid month, and a club', () => {
    expect(isPerkMonth(club({ perkMonth: 3 }), new Date(2027, 2, 5))).toBe(false);
    expect(isPerkMonth(club({ perkType: 'birthday', perkMonth: 13 }), new Date(2027, 0, 5))).toBe(false);
    expect(isPerkMonth(club({ perkType: 'birthday', perkMonth: 3, category: 'other' }), new Date(2027, 2, 5))).toBe(false);
  });
  it('groups active clubs by month, by name', () => {
    const groups = clubsByPerkMonth([
      club({ id: 'a', serviceName: 'קסטרו', perkType: 'birthday', perkMonth: 3 }),
      club({ id: 'b', serviceName: 'אייס', perkType: 'birthday', perkMonth: 3 }),
      club({ id: 'c', perkType: 'anniversary', perkMonth: 9 }),
      club({ id: 'd', perkType: 'birthday', perkMonth: 3, status: SubscriptionStatus.CANCELLED }),
      club({ id: 'e' }),
    ]);
    expect([...groups.keys()]).toEqual([3, 9]);
    expect(groups.get(3)!.map((c) => c.id)).toEqual(['b', 'a']);
  });
  it('suggests the month of the latest club with the same benefit', () => {
    const clubs = [
      club({ id: 'a', perkType: 'birthday', perkMonth: 3, updatedAt: new Date(2026, 0, 1) }),
      club({ id: 'b', perkType: 'birthday', perkMonth: 4, updatedAt: new Date(2026, 5, 1) }),
      club({ id: 'c', perkType: 'anniversary', perkMonth: 9, updatedAt: new Date(2026, 6, 1) }),
    ];
    expect(suggestedPerkMonth(clubs, 'birthday')).toBe(4);
    expect(suggestedPerkMonth(clubs, 'birthday', 'b')).toBe(3);
    expect(suggestedPerkMonth(clubs, 'anniversary')).toBe(9);
    expect(suggestedPerkMonth([], 'birthday')).toBeUndefined();
  });
});

describe('findClubForStore', () => {
  const clubs = [club({ id: 'fox', serviceName: 'פוקס' }), club({ id: 'hm', serviceName: 'H&M' }), club({ id: 'super', serviceName: 'סופר-פארם' })];
  it('matches the same name, ignoring case, spaces and punctuation', () => {
    expect(findClubForStore(clubs, ' h&m ')?.id).toBe('hm');
    expect(findClubForStore(clubs, 'סופר פארם')?.id).toBe('super');
  });
  it('matches when one name is the first words of the other', () => {
    expect(findClubForStore(clubs, 'פוקס הום')?.id).toBe('fox');
    expect(findClubForStore([club({ id: 'home', serviceName: 'פוקס הום' })], 'פוקס')?.id).toBe('home');
  });
  it('prefers the exact name', () => {
    const both = [club({ id: 'fox', serviceName: 'פוקס' }), club({ id: 'home', serviceName: 'פוקס הום' })];
    expect(findClubForStore(both, 'פוקס הום')?.id).toBe('home');
  });
  it('matches whole words only, and only active clubs', () => {
    expect(findClubForStore(clubs, 'פוקסי')).toBeUndefined();
    expect(findClubForStore([club({ status: SubscriptionStatus.CANCELLED })], 'פוקס')).toBeUndefined();
    expect(findClubForStore([club({ category: 'entertainment' })], 'פוקס')).toBeUndefined();
    expect(findClubForStore(clubs, '  ')).toBeUndefined();
  });
});
