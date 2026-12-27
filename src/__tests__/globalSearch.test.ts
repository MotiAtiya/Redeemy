import { searchEverything, SEARCH_LIMIT } from '@/lib/globalSearch';
import type { HomeLists } from '@/lib/homeTimeline';
import i18n, { initI18n } from '@/lib/i18n';
import { CreditStatus, type Credit } from '@/types/creditTypes';
import type { Document } from '@/types/documentTypes';
import type { Occasion } from '@/types/occasionTypes';
import { SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'he' }] }));
jest.mock('@/lib/rtl', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeAll(() => initI18n('he'));
const t = i18n.t.bind(i18n);

const lists = (o: Partial<HomeLists> = {}): HomeLists => ({ credits: [], subscriptions: [], warranties: [], documents: [], occasions: [], ...o });
const credit = (id: string, o: Partial<Credit> = {}) => ({ id, storeName: id, category: 'fashion', status: CreditStatus.ACTIVE, ...o }) as Credit;
const sub = (id: string, o: Partial<Subscription> = {}) => ({ id, serviceName: id, category: 'streaming', status: SubscriptionStatus.ACTIVE, ...o }) as Subscription;
const warranty = (id: string, o: Partial<Warranty> = {}) =>
  ({ id, storeName: id, productType: 'laptop', status: WarrantyStatus.ACTIVE, noExpiry: true, ...o }) as Warranty;
const doc = (id: string, o: Partial<Document> = {}) => ({ id, type: 'passport', ownerName: id, ...o }) as Document;
const occasion = (id: string, o: Partial<Occasion> = {}) => ({ id, name: id, type: 'birthday', ...o }) as Occasion;

describe('searchEverything', () => {
  it('finds nothing without a query', () => {
    expect(searchEverything(lists({ credits: [credit('Zara')] }), '  ', t, 'he')).toEqual([]);
  });

  it('looks in all five lists, by the fields each list searches', () => {
    const hits = searchEverything(lists({
      credits: [credit('Zara'), credit('Fox', { notes: 'זארה לשעבר' })],
      subscriptions: [sub('Zara Plus')],
      warranties: [warranty('KSP', { brand: 'Zara' })],
      documents: [doc('Noa', { notes: 'zara' })],
      occasions: [occasion('Zara')],
    }), 'zara', t, 'he');
    expect(hits.map((h) => `${h.feature}:${h.id}`)).toEqual([
      'credits:Zara', 'subscriptions:Zara Plus', 'occasions:Zara', 'warranties:KSP', 'documents:Noa',
    ]);
    expect(hits[0].href).toBe('/credit/Zara');
    expect(hits[3].href).toBe('/warranty/KSP');
  });

  it('finds a document by its Hebrew type and names it with its owner', () => {
    const [hit] = searchEverything(lists({ documents: [doc('Noa')] }), 'דרכון', t, 'he');
    expect(hit.title).toBe(`${t('documents.types.passport')} · Noa`);
  });

  it('lists used and ended items after the rest', () => {
    const hits = searchEverything(lists({
      credits: [credit('Shop A', { status: CreditStatus.REDEEMED })],
      subscriptions: [sub('Shop B')],
    }), 'shop', t, 'he');
    expect(hits.map((h) => [h.id, h.past])).toEqual([['Shop B', false], ['Shop A', true]]);
  });

  it('names a category it does not know "other"', () => {
    const hits = searchEverything(lists({ credits: [credit('Shop', { category: 'gone' })], subscriptions: [sub('Shop+', { category: 'gaming' })] }), 'shop', t, 'he');
    expect(hits.map((h) => h.subtitle)).toEqual([t('category.other'), t('subscriptions.category.other')]);
  });

  it('stops at a limit', () => {
    const many = Array.from({ length: SEARCH_LIMIT + 5 }, (_, i) => credit(`Shop ${i}`));
    expect(searchEverything(lists({ credits: many }), 'shop', t, 'he')).toHaveLength(SEARCH_LIMIT);
  });
});
