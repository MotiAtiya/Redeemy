import { months } from '@hebcal/core';
import { formatHebrewDate } from '@/lib/hebrewDate';
import {
  asksSunset,
  markingOf,
  newOccasionDateAnswers,
  occasionDate,
  occasionDateAnswers,
  switchEntry,
  type Calendar,
  type OccasionDateAnswers,
} from '@/lib/occasionForm';
import { occasionReminderTimes } from '@/lib/reminders/occasionReminderTimes';
import type { Occasion } from '@/types/occasionTypes';

const day = (date?: Date | null) => date?.toDateString();
const hebrew = (answers: OccasionDateAnswers, marking: Calendar) => {
  const { hebrewDate } = occasionDate(answers, marking);
  return hebrewDate ? formatHebrewDate(hebrewDate) : undefined;
};

// Purim 5745: 14 Adar began on the evening of 6 March 1985, and its day was 7 March
const PURIM = new Date(1985, 2, 7);
const EVE_OF_PURIM = new Date(1985, 2, 6);
const PURIM_FIELDS = { day: 14, month: 'adar' as const, year: 5745 };

const typedGregorian = (gregorianDate: Date, afterSunset = false): OccasionDateAnswers =>
  ({ entry: 'gregorian', marking: null, gregorianDate, hebrewFields: {}, afterSunset });
const typedHebrew = (afterSunset = false): OccasionDateAnswers =>
  ({ entry: 'hebrew', marking: null, gregorianDate: null, hebrewFields: PURIM_FIELDS, afterSunset });

beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 20, 12) }));
afterEach(() => jest.useRealTimers());

describe('the evening question', () => {
  it('is asked only when the date crosses from one calendar to the other', () => {
    expect(asksSunset('gregorian', 'gregorian')).toBe(false);
    expect(asksSunset('hebrew', 'hebrew')).toBe(false);
    expect(asksSunset('gregorian', 'hebrew')).toBe(true);
    expect(asksSunset('hebrew', 'gregorian')).toBe(true);
  });

  it('moves the Hebrew date of a Gregorian day to the next one', () => {
    expect(hebrew(typedGregorian(EVE_OF_PURIM), 'hebrew')).toBe('י״ג באדר תשמ״ה');
    expect(hebrew(typedGregorian(EVE_OF_PURIM, true), 'hebrew')).toBe('י״ד באדר תשמ״ה');
    expect(occasionDate(typedGregorian(EVE_OF_PURIM, true), 'hebrew')).toMatchObject({ afterSunset: true });
  });

  it('moves the Gregorian day of a Hebrew date to the one before', () => {
    expect(day(occasionDate(typedHebrew(), 'gregorian').eventDate)).toBe(day(PURIM));
    const evening = occasionDate(typedHebrew(true), 'gregorian');
    expect(day(evening.eventDate)).toBe(day(EVE_OF_PURIM));
    expect(evening.afterSunset).toBe(true);
    expect(hebrew(typedHebrew(true), 'gregorian')).toBe('י״ד באדר תשמ״ה');
  });

  it('changes nothing when the date stays in its calendar', () => {
    expect(occasionDate(typedGregorian(EVE_OF_PURIM, true), 'gregorian')).toMatchObject({ afterSunset: false });
    expect(day(occasionDate(typedGregorian(EVE_OF_PURIM, true), 'gregorian').eventDate)).toBe(day(EVE_OF_PURIM));
    const sameCalendar = occasionDate(typedHebrew(true), 'hebrew');
    expect(day(sameCalendar.eventDate)).toBe(day(PURIM));
    expect(sameCalendar.afterSunset).toBe(false);
  });
});

describe('the calendar it is marked by', () => {
  it('follows the calendar it was typed in, and a yahrzeit is Hebrew', () => {
    expect(markingOf(typedGregorian(PURIM), 'birthday')).toBe('gregorian');
    expect(markingOf(typedHebrew(), 'birthday')).toBe('hebrew');
    expect(markingOf(typedGregorian(PURIM), 'yahrzeit')).toBe('hebrew');
    expect(markingOf({ ...typedGregorian(PURIM), marking: 'gregorian' }, 'yahrzeit')).toBe('gregorian');
  });

  it('a new yahrzeit is typed in Hebrew', () => {
    expect(newOccasionDateAnswers('yahrzeit').entry).toBe('hebrew');
    expect(newOccasionDateAnswers('birthday').entry).toBe('gregorian');
  });

  it('is empty until the date is complete', () => {
    expect(occasionDate({ ...typedHebrew(), hebrewFields: { day: 14 } }, 'hebrew').eventDate).toBeNull();
    expect(occasionDate({ ...typedHebrew(), hebrewFields: { day: 14, month: 'adar', year: 5746 } }, 'hebrew').eventDate).toBeNull();
  });
});

describe('switching the calendar the date is typed in', () => {
  it('keeps the Hebrew date it is marked by', () => {
    const answers = { ...typedGregorian(EVE_OF_PURIM, true), marking: 'hebrew' as const };
    const switched = switchEntry(answers, 'birthday', 'hebrew');
    expect(switched.hebrewFields).toEqual(PURIM_FIELDS);
    expect(hebrew(switched, 'hebrew')).toBe('י״ד באדר תשמ״ה');
    expect(hebrew(switchEntry(switched, 'birthday', 'gregorian'), 'hebrew')).toBe('י״ד באדר תשמ״ה');
  });

  it('keeps the Gregorian day it is marked by', () => {
    const answers = { ...typedHebrew(true), marking: 'gregorian' as const };
    const switched = switchEntry(answers, 'birthday', 'gregorian');
    expect(day(occasionDate(switched, 'gregorian').eventDate)).toBe(day(EVE_OF_PURIM));
    expect(day(occasionDate(switchEntry(switched, 'birthday', 'hebrew'), 'gregorian').eventDate)).toBe(day(EVE_OF_PURIM));
  });

  it('keeps an incomplete date as it is', () => {
    const answers = { ...typedHebrew(), hebrewFields: { day: 3 } };
    expect(switchEntry(answers, 'birthday', 'gregorian')).toMatchObject({ entry: 'gregorian', gregorianDate: null });
  });
});

describe('editing a saved occasion', () => {
  const saved = (answers: OccasionDateAnswers, type: Occasion['type'] = 'birthday'): Occasion => {
    const marking = markingOf(answers, type);
    const { eventDate, afterSunset, hebrewDate } = occasionDate(answers, marking);
    const useHebrewDate = marking === 'hebrew';
    return {
      id: 'o1', userId: 'u1', type, name: 'נועה', eventDate: eventDate!, afterSunset, useHebrewDate,
      hebrewDay: useHebrewDate ? hebrewDate?.getDate() : undefined,
      hebrewMonth: useHebrewDate ? hebrewDate?.getMonth() : undefined,
      createdAt: new Date(), updatedAt: new Date(),
    };
  };

  it.each<[string, OccasionDateAnswers]>([
    ['typed and marked in Gregorian', typedGregorian(PURIM)],
    ['typed and marked in Hebrew', typedHebrew()],
    ['typed in Gregorian, marked in Hebrew, in the evening', { ...typedGregorian(EVE_OF_PURIM, true), marking: 'hebrew' }],
    ['typed in Gregorian, marked in Hebrew', { ...typedGregorian(PURIM), marking: 'hebrew' }],
    ['typed in Hebrew, marked in Gregorian, in the evening', { ...typedHebrew(true), marking: 'gregorian' }],
  ])('opens %s so that saving again changes nothing', (_, answers) => {
    const occasion = saved(answers);
    const reopened = occasionDateAnswers(occasion);
    const again = occasionDate(reopened, markingOf(reopened, 'birthday'));
    expect(day(again.eventDate)).toBe(day(occasion.eventDate as Date));
    expect(again.afterSunset).toBe(occasion.afterSunset);
    expect(markingOf(reopened, 'birthday') === 'hebrew').toBe(occasion.useHebrewDate);
    expect(again.hebrewDate?.getDate()).toBe(14);
  });

  it('opens a Hebrew one in the Hebrew calendar', () => {
    expect(occasionDateAnswers(saved(typedHebrew()))).toMatchObject({ entry: 'hebrew', marking: 'hebrew', hebrewFields: PURIM_FIELDS });
    expect(occasionDateAnswers(saved({ ...typedGregorian(PURIM), marking: 'hebrew' })).entry).toBe('hebrew');
    // The evening is known only from the other calendar, so it opens there
    expect(occasionDateAnswers(saved({ ...typedGregorian(EVE_OF_PURIM, true), marking: 'hebrew' })).entry).toBe('gregorian');
  });

  it('opens Adar II of a leap year as it is', () => {
    const answers: OccasionDateAnswers = { ...typedHebrew(), hebrewFields: { day: 14, month: months.ADAR_II, year: 5746 } };
    expect(occasionDateAnswers(saved(answers)).hebrewFields).toEqual({ day: 14, month: months.ADAR_II, year: 5746 });
  });
});

describe('occasionReminderTimes', () => {
  const settings = { occasionEarlyReminderDays: 7, occasionOnDayAlert: true };
  const birthday = { type: 'birthday' as const, useHebrewDate: false };
  const yahrzeit = { type: 'yahrzeit' as const, useHebrewDate: true };

  it('follows the settings', () => {
    expect(occasionReminderTimes(birthday, settings)).toEqual([{ kind: 'before', days: 7 }, { kind: 'day' }]);
    expect(occasionReminderTimes(birthday, { occasionEarlyReminderDays: 0, occasionOnDayAlert: false })).toEqual([]);
  });

  it('reminds of a Hebrew yahrzeit the evening before, when the candle is lit', () => {
    expect(occasionReminderTimes(yahrzeit, settings)).toEqual([{ kind: 'before', days: 7 }, { kind: 'eve' }, { kind: 'day' }]);
    expect(occasionReminderTimes(yahrzeit, { occasionEarlyReminderDays: 1, occasionOnDayAlert: false })).toEqual([{ kind: 'eve' }]);
    expect(occasionReminderTimes({ ...yahrzeit, useHebrewDate: false }, { occasionEarlyReminderDays: 1, occasionOnDayAlert: false }))
      .toEqual([{ kind: 'before', days: 1 }]);
  });

  it('follows what the user chose for a shared list', () => {
    expect(occasionReminderTimes(birthday, settings, 'none')).toEqual([]);
    expect(occasionReminderTimes(birthday, { occasionEarlyReminderDays: 7, occasionOnDayAlert: false }, 'day')).toEqual([{ kind: 'day' }]);
  });
});
