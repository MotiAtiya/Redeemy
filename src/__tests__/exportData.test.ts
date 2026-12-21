import { buildExportCsv, buildExportRows, exportFileName } from '@/lib/exportData';
import i18n, { initI18n } from '@/lib/i18n';
import type { HomeLists } from '@/lib/homeTimeline';
import { CreditStatus, type Credit } from '@/types/creditTypes';
import type { Document } from '@/types/documentTypes';
import type { Occasion } from '@/types/occasionTypes';
import { SubscriptionBillingCycle, SubscriptionStatus, type Subscription } from '@/types/subscriptionTypes';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'he' }] }));
jest.mock('@/lib/rtl', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
const lists = (o: Partial<HomeLists>): HomeLists =>
  ({ credits: [], subscriptions: [], warranties: [], documents: [], occasions: [], ...o });

beforeAll(() => initI18n('he'));

describe('export', () => {
  it('has one row per item of every kind and status', () => {
    const rows = buildExportRows(lists({
      credits: [
        { id: 'c1', storeName: 'Zara', amount: 12550, currency: 'ILS', category: 'fashion', status: CreditStatus.REDEEMED, expirationDate: day(2026, 7, 1), images: [{ url: 'https://img/1' }] } as Credit,
      ],
      subscriptions: [
        { id: 's1', serviceName: 'Spotify', billingCycle: SubscriptionBillingCycle.ANNUAL, amountAgorot: 19900, isFree: false, isFreeTrial: false, status: SubscriptionStatus.ACTIVE, nextBillingDate: day(2027, 1, 5) } as Subscription,
      ],
      warranties: [{ id: 'w1', storeName: 'KSP', status: WarrantyStatus.ACTIVE, noExpiry: true, notes: '' } as Warranty],
      documents: [{ id: 'd1', type: 'passport', ownerName: 'Noa', expirationDate: day(2030, 3, 9), files: [{ url: 'https://pdf/1' }] } as Document],
      occasions: [{ id: 'o1', type: 'birthday', name: 'Noa', eventDate: day(1990, 6, 20), afterSunset: false, useHebrewDate: false } as Occasion],
    }), i18n.t, 'he');

    expect(rows).toEqual([
      expect.objectContaining({ name: 'Zara', date: '2026-07-01', amount: '125.50', currency: 'ILS', status: 'נוצל', files: 'https://img/1' }),
      expect.objectContaining({ name: 'Spotify', details: 'שנתי', date: '2027-01-05', amount: '199.00' }),
      expect.objectContaining({ name: 'KSP', date: '' }),
      expect.objectContaining({ details: 'Noa', date: '2030-03-09', files: 'https://pdf/1' }),
      expect.objectContaining({ date: '1990-06-20' }),
    ]);
  });

  it('writes a CSV that Excel reads as Hebrew, with quotes and line breaks kept inside a cell', () => {
    const csv = buildExportCsv(lists({
      credits: [{ id: 'c', storeName: 'Say "hi", ok', amount: 100, category: 'food', status: CreditStatus.ACTIVE, notes: 'line 1\nline 2' } as Credit],
    }), i18n.t, 'he');
    expect(csv.startsWith('\uFEFF"סוג","שם"')).toBe(true);
    expect(csv).toContain('"Say ""hi"", ok"');
    expect(csv).toContain('"line 1\nline 2"');
    expect(csv.split('\r\n')).toHaveLength(3);
  });

  it('names the file by the day', () => {
    expect(exportFileName(day(2026, 12, 21))).toBe('redeemy-2026-12-21.csv');
  });
});
