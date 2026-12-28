import i18next, { type i18n as I18n } from 'i18next';
import { calendarDaysUntil } from '@/lib/dateUtils';
import { formatTimeRemaining, formatTimeUntil, measureTimeLeft } from '@/lib/timeLeft';
import en from '@/locales/en.json';
import he from '@/locales/he.json';

const FROM = new Date(2026, 11, 28, 9, 30);
const daysTo = (y: number, m: number, d: number) => calendarDaysUntil(new Date(y, m - 1, d), FROM);

let i18n: I18n;
beforeAll(async () => {
  i18n = i18next.createInstance();
  await i18n.init({ lng: 'he', resources: { he: { translation: he }, en: { translation: en } }, interpolation: { escapeValue: false } });
});
const t = (key: string, params?: Record<string, unknown>) => i18n.t(key, params ?? {});
const tEn = (key: string, params?: Record<string, unknown>) => i18n.getFixedT('en')(key, params ?? {});

describe('measureTimeLeft', () => {
  it.each([
    ['13 days', 13, 'day', 13, 'exact'],
    ['14 days', 14, 'week', 2, 'exact'],
    ['a day short of 2 months', daysTo(2027, 2, 27), 'week', 8, 'exact'],
    ['2 months', daysTo(2027, 2, 28), 'month', 2, 'exact'],
    ['3 months and 20 days', daysTo(2027, 4, 17), 'month', 3, 'exact'],
    ['3 months and 3 weeks', daysTo(2027, 4, 18), 'month', 4, 'almost'],
    ['5 months and 3 weeks', daysTo(2027, 6, 18), 'halfYear', 1, 'almost'],
    ['6 months and 2 weeks', daysTo(2027, 7, 12), 'halfYear', 1, 'exact'],
    ['11 months and 9 days', daysTo(2027, 12, 7), 'month', 11, 'exact'],
    ['11 months and 3 weeks', daysTo(2027, 12, 19), 'year', 1, 'almost'],
    ['a year', daysTo(2027, 12, 28), 'year', 1, 'exact'],
    ['a year and 2 months', daysTo(2028, 3, 27), 'year', 1, 'exact'],
    ['a year and 3 months', daysTo(2028, 3, 28), 'year', 1, 'over'],
    ['a year and 6 months', daysTo(2028, 6, 28), 'year', 1, 'half'],
    ['a year and 9 months', daysTo(2028, 9, 28), 'year', 2, 'almost'],
    ['two days short of 2 years', daysTo(2028, 12, 26), 'year', 2, 'almost'],
    ['2 years and a half', daysTo(2029, 6, 28), 'year', 2, 'half'],
  ])('%s', (_name, days, unit, count, qualifier) => {
    expect(measureTimeLeft(days, FROM)).toEqual({ unit, count, qualifier });
  });

  it('counts calendar months, not 30 days: 31 Jan → 30 Apr (89 days) is 3 months', () => {
    const jan31 = new Date(2027, 0, 31);
    expect(measureTimeLeft(calendarDaysUntil(new Date(2027, 3, 30), jan31), jan31)).toEqual({ unit: 'month', count: 3, qualifier: 'exact' });
  });
});

describe('formatTimeRemaining', () => {
  it.each([
    [1, 'נותר יום אחד'],
    [2, 'נותרו יומיים'],
    [10, 'נותרו 10 ימים'],
    [14, 'נותרו שבועיים'],
    [35, 'נותרו 5 שבועות'],
    [daysTo(2027, 2, 28), 'נותרו חודשיים'],
    [daysTo(2027, 4, 18), 'נותרו כמעט 4 חודשים'],
    [daysTo(2027, 6, 18), 'נותרה כמעט חצי שנה'],
    [daysTo(2027, 6, 28), 'נותרה חצי שנה'],
    [daysTo(2027, 12, 19), 'נותרה כמעט שנה'],
    [daysTo(2027, 12, 28), 'נותרה שנה'],
    [daysTo(2028, 3, 28), 'נותרה יותר משנה'],
    [daysTo(2028, 6, 28), 'נותרה שנה וחצי'],
    [daysTo(2028, 12, 26), 'נותרו כמעט שנתיים'],
    [daysTo(2028, 12, 28), 'נותרו שנתיים'],
    [daysTo(2029, 4, 28), 'נותרו יותר משנתיים'],
    [daysTo(2031, 12, 28), 'נותרו 5 שנים'],
  ])('%i days → %s', (days, expected) => {
    expect(formatTimeRemaining(days, t, { from: FROM })).toBe(expected);
  });

  it('in English', () => {
    expect(formatTimeRemaining(daysTo(2028, 12, 26), tEn, { from: FROM })).toBe('almost 2 years left');
    expect(formatTimeRemaining(1, tEn, { from: FROM })).toBe('1 day left');
  });
});

describe('formatTimeUntil', () => {
  it.each([
    [0, 'היום'],
    [1, 'מחר'],
    [2, 'בעוד יומיים'],
    [7, 'בעוד 7 ימים'],
    [14, 'בעוד שבועיים'],
    [daysTo(2027, 3, 28), 'בעוד 3 חודשים'],
    [daysTo(2028, 11, 20), 'בעוד כמעט שנתיים'],
  ])('%i days → %s', (days, expected) => {
    expect(formatTimeUntil(days, t, { from: FROM })).toBe(expected);
  });

  it('in English, capitalized when it stands alone', () => {
    expect(formatTimeUntil(14, tEn, { from: FROM })).toBe('in 2 weeks');
    expect(formatTimeUntil(1, tEn, { from: FROM, capitalize: true })).toBe('Tomorrow');
    expect(formatTimeUntil(daysTo(2028, 6, 28), tEn, { from: FROM, capitalize: true })).toBe('In a year and a half');
  });
});
