import { months } from '@hebcal/core';
import { toHebrewDate } from '@/lib/hebrewDate';
import {
  hebrewDateFields,
  hebrewMonthLabel,
  hebrewMonthOptions,
  hebrewYearLabel,
  hebrewYearOptions,
  resolveHebrewDate,
} from '@/lib/hebrewDateInput';

const text = (date?: Date) => date?.toDateString();

beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 20, 12) }));
afterEach(() => jest.useRealTimers());

describe('resolveHebrewDate', () => {
  // Purim: 14 Adar 5745 = 7 March 1985; 14 Adar II 5746 = 25 March 1986
  it('turns a Hebrew date into its Gregorian day', () => {
    expect(text(resolveHebrewDate({ day: 14, month: 'adar', year: 5745 }).date?.greg())).toBe(text(new Date(1985, 2, 7)));
    expect(text(resolveHebrewDate({ day: 14, month: months.ADAR_II, year: 5746 }).date?.greg())).toBe(text(new Date(1986, 2, 25)));
    // Israel's independence: 5 Iyar 5708 = 14 May 1948
    expect(text(resolveHebrewDate({ day: 5, month: months.IYYAR, year: 5708 }).date?.greg())).toBe(text(new Date(1948, 4, 14)));
  });

  it('is empty until all three fields are chosen', () => {
    expect(resolveHebrewDate({})).toEqual({});
    expect(resolveHebrewDate({ day: 14, year: 5745 })).toEqual({});
  });

  it('reports a date that does not exist instead of changing it', () => {
    expect(resolveHebrewDate({ day: 14, month: 'adar', year: 5746 })).toEqual({ problem: 'chooseAdar' });
    expect(resolveHebrewDate({ day: 14, month: months.ADAR_II, year: 5745 })).toEqual({ problem: 'singleAdar' });
    expect(resolveHebrewDate({ day: 14, month: months.ADAR_I, year: 5745 })).toEqual({ problem: 'singleAdar' });
    expect(resolveHebrewDate({ day: 30, month: months.CHESHVAN, year: 5745 })).toEqual({ problem: 'shortMonth' });
    expect(resolveHebrewDate({ day: 30, month: months.TEVET, year: 5745 })).toEqual({ problem: 'shortMonth' });
  });

  it('accepts dates up to the one that begins this evening', () => {
    const today = hebrewDateFields(toHebrewDate(new Date(), false));
    expect(resolveHebrewDate({ ...today, day: today.day! + 1 }).date).toBeDefined();
    expect(resolveHebrewDate({ ...today, day: today.day! + 2 })).toEqual({ problem: 'future' });
  });
});

it('every day of a regular and a leap year survives a round trip through the fields', () => {
  for (let i = 0; i < 800; i++) {
    const day = new Date(1984, 8, 1 + i);
    expect(text(resolveHebrewDate(hebrewDateFields(toHebrewDate(day, false))).date?.greg())).toBe(text(day));
  }
});

it('offers the months of the chosen year, and every Adar before a year is chosen', () => {
  const adars = (year?: number) => hebrewMonthOptions(year).map(hebrewMonthLabel).filter((name) => name.startsWith('אדר'));
  expect(adars(5745)).toEqual(['אדר']);
  expect(adars(5746)).toEqual(['אדר א׳', 'אדר ב׳']);
  expect(adars()).toEqual(['אדר', 'אדר א׳', 'אדר ב׳']);
  expect(hebrewMonthOptions(5745)).toHaveLength(12);
  expect(hebrewMonthOptions(5746)).toHaveLength(13);
});

it('lists the years from the current one back', () => {
  expect(hebrewYearOptions()[0]).toBe(5787);
  expect(hebrewYearLabel(5745)).toBe('תשמ״ה');
});
