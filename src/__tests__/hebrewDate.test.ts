import {
  daysUntilNextOccurrence,
  daysUntilOccasion,
  formatHebrewDate,
  formatOccasionHebrewDate,
  getNextGregorianOccurrences,
  getNextHebrewOccurrences,
  getNextOccasionDate,
  getNextOccasionDates,
  getOccasionYears,
  nextOccurrenceDate,
  toHebrewDate,
  toHebrewNumerals,
  type OccasionDateFields,
} from '@/lib/hebrewDate';

// Uses the real @hebcal/core. Expected dates are published holiday dates
// (Purim = 14 Adar / Adar II, Passover = 15 Nisan, …), not values from the library.

/** Local date, with a 1-based month. */
const day = (year: number, month: number, date: number, hour = 0) =>
  new Date(year, month - 1, date, hour);
const setToday = (date: Date) => jest.useFakeTimers({ now: date });
const text = (date: Date) => date.toDateString();

/** A Hebrew-calendar occasion as add-occasion.tsx saves it. */
function hebrewOccasion(
  type: OccasionDateFields['type'],
  eventDate: Date,
  afterSunset = false,
): OccasionDateFields {
  const hebrew = toHebrewDate(eventDate, afterSunset);
  return {
    type,
    eventDate,
    afterSunset,
    useHebrewDate: true,
    hebrewDay: hebrew.getDate(),
    hebrewMonth: hebrew.getMonth(),
  };
}

function gregorianOccasion(eventDate: Date, type: OccasionDateFields['type'] = 'birthday'): OccasionDateFields {
  return { type, eventDate, afterSunset: false, useHebrewDate: false };
}

afterEach(() => jest.useRealTimers());

// ---------------------------------------------------------------------------
// toHebrewNumerals
// ---------------------------------------------------------------------------

describe('toHebrewNumerals', () => {
  it.each([
    [1,   'א'],
    [5,   'ה'],
    [9,   'ט'],
    [10,  'י'],
    [14,  'יד'],
    [20,  'כ'],
    [100, 'ק'],
    [400, 'ת'],
    [500, 'תק'],
  ])('converts %i to %s', (num, expected) => {
    expect(toHebrewNumerals(num)).toBe(expected);
  });

  it('converts 15 to טו (avoids writing God\'s name)', () => {
    expect(toHebrewNumerals(15)).toBe('טו');
  });

  it('converts 16 to טז (avoids writing God\'s name)', () => {
    expect(toHebrewNumerals(16)).toBe('טז');
  });

  it('converts 5784 to התשפד', () => {
    expect(toHebrewNumerals(5784)).toBe('התשפד');
  });

  it('converts 5785 to התשפה', () => {
    expect(toHebrewNumerals(5785)).toBe('התשפה');
  });
});

// ---------------------------------------------------------------------------
// Conversion
// ---------------------------------------------------------------------------

describe('toHebrewDate + formatHebrewDate', () => {
  it.each([
    ['Passover 5784', day(2024, 4, 23), 'טו בניסן התשפד'],
    ['Rosh Hashanah 5787', day(2026, 9, 12), 'א בתשרי התשפז'],
    ['Israeli Declaration of Independence', day(1948, 5, 14), 'ה באייר התשח'],
  ])('%s', (_name, date, expected) => {
    expect(formatHebrewDate(toHebrewDate(date, false))).toBe(expected);
  });

  it('moves to the next Hebrew day after sunset (Rabin was murdered on the evening of 4 Nov 1995, 12 Cheshvan)', () => {
    expect(formatHebrewDate(toHebrewDate(day(1995, 11, 4), true))).toBe('יב בחשוון התשנו');
  });

  it('names Adar by the kind of year', () => {
    const label = (date: Date) => formatHebrewDate(toHebrewDate(date, false));
    expect(label(day(2025, 3, 14))).toBe('יד באדר התשפה'); // Purim, regular year
    expect(label(day(2024, 3, 24))).toBe('יד באדר ב׳ התשפד'); // Purim, leap year
    expect(label(day(2024, 2, 23))).toBe('יד באדר א׳ התשפד'); // Purim Katan
  });
});

// ---------------------------------------------------------------------------
// Adar
// ---------------------------------------------------------------------------

describe('Adar occasions', () => {
  const PURIM_5783 = day(2023, 3, 7); // regular year
  const PURIM_5784 = day(2024, 3, 24); // leap year, Adar II
  const PURIM_KATAN_5784 = day(2024, 2, 23); // leap year, Adar I

  it('a birthday in a regular Adar is celebrated in Adar II of a leap year', () => {
    setToday(day(2026, 12, 20));
    const occasion = hebrewOccasion('birthday', PURIM_5783);
    // Purim 5787, 5788
    expect(getNextOccasionDates(occasion, 2).map(text)).toEqual([
      text(day(2027, 3, 23)),
      text(day(2028, 3, 12)),
    ]);
    expect(getOccasionYears(occasion)).toBe(4);
  });

  it('an anniversary in Adar II falls on Purim every year', () => {
    setToday(day(2024, 12, 20));
    expect(getNextOccasionDates(hebrewOccasion('anniversary', PURIM_5784), 3).map(text)).toEqual([
      text(day(2025, 3, 14)),
      text(day(2026, 3, 3)),
      text(day(2027, 3, 23)),
    ]);
  });

  it('a birthday in Adar I stays in Adar I of a leap year', () => {
    setToday(day(2026, 12, 20));
    // Purim Katan 5787 is 30 days before Purim
    expect(text(getNextOccasionDate(hebrewOccasion('birthday', PURIM_KATAN_5784)))).toBe(
      text(day(2027, 2, 21)),
    );
  });

  it('a yahrzeit from a regular Adar keeps the custom of Adar I in a leap year', () => {
    setToday(day(2026, 12, 20));
    expect(text(getNextOccasionDate(hebrewOccasion('yahrzeit', PURIM_5783)))).toBe(
      text(day(2027, 2, 21)),
    );
  });

  it('a yahrzeit from Adar II is in Adar II of a leap year', () => {
    setToday(day(2026, 12, 20));
    expect(text(getNextOccasionDate(hebrewOccasion('yahrzeit', PURIM_5784)))).toBe(
      text(day(2027, 3, 23)),
    );
  });

  it('shows the right Adar although the saved text is wrong', () => {
    const saved = { ...hebrewOccasion('birthday', PURIM_5783), hebrewDateStr: 'יד באדר א׳ התשפג' };
    expect(formatOccasionHebrewDate(saved)).toBe('יד באדר התשפג');
  });
});

// ---------------------------------------------------------------------------
// The 30th of a month that sometimes has 29 days
// ---------------------------------------------------------------------------

describe('occasions on the 30th', () => {
  // 30 Adar I is the day before 1 Adar II (11 Mar 2024, 13 days before Purim).
  const ADAR_I_30 = day(2024, 3, 10);

  it('a yahrzeit on 30 Adar I moves to 30 Shvat in regular years and stays in leap years', () => {
    setToday(day(2024, 6, 1));
    expect(getNextOccasionDates(hebrewOccasion('yahrzeit', ADAR_I_30), 3).map(text)).toEqual([
      text(day(2025, 2, 28)), // the day before 1 Adar 5785 (Purim − 13)
      text(day(2026, 2, 17)), // the day before 1 Adar 5786
      text(day(2027, 3, 9)), // the day before 1 Adar II 5787
    ]);
  });

  it('a birthday on 30 Adar I moves to 1 Nisan in regular years', () => {
    setToday(day(2024, 6, 1));
    const passover5785 = day(2025, 4, 13);
    const firstOfNisan = day(2025, passover5785.getMonth() + 1, passover5785.getDate() - 14);
    expect(text(getNextOccasionDate(hebrewOccasion('birthday', ADAR_I_30)))).toBe(text(firstOfNisan));
  });

  it('asking again gives the same dates (the library changes the date it is given)', () => {
    setToday(day(2024, 6, 1));
    const occasion = hebrewOccasion('yahrzeit', ADAR_I_30);
    const first = getNextOccasionDates(occasion, 5).map(text);
    expect(getNextOccasionDates(occasion, 5).map(text)).toEqual(first);
    expect(formatOccasionHebrewDate(occasion)).toBe('ל באדר א׳ התשפד');
  });
});

// ---------------------------------------------------------------------------
// Today, years and stored data
// ---------------------------------------------------------------------------

describe('an occasion that falls today', () => {
  it.each([0, 8, 23])('Gregorian, at %i:00', (hour) => {
    setToday(day(2026, 12, 20, hour));
    const occasion = gregorianOccasion(day(1990, 12, 20));
    expect(daysUntilOccasion(occasion)).toBe(0);
    expect(getOccasionYears(occasion)).toBe(36);
  });

  it('Hebrew', () => {
    setToday(day(2027, 3, 23, 20)); // Purim 5787
    const occasion = hebrewOccasion('birthday', day(2023, 3, 7));
    expect(daysUntilOccasion(occasion)).toBe(0);
    expect(getOccasionYears(occasion)).toBe(4);
  });

  it('moves to next year on the following day', () => {
    setToday(day(2026, 12, 21));
    const occasion = gregorianOccasion(day(1990, 12, 20));
    expect(daysUntilOccasion(occasion)).toBe(364);
    expect(getOccasionYears(occasion)).toBe(37);
  });

  it('the day of death itself is not a yahrzeit', () => {
    const today = day(2026, 12, 20);
    setToday(today);
    expect(getOccasionYears(gregorianOccasion(today, 'yahrzeit'))).toBe(1);
    expect(getOccasionYears(hebrewOccasion('yahrzeit', today))).toBe(1);
  });
});

describe('getOccasionYears', () => {
  it('counts Hebrew years for an occasion that crosses 1 January', () => {
    setToday(day(2026, 12, 20));
    // 8th day of Hanukkah 5751 (25 Kislev = 12 Dec 1990) is 2 Tevet 5751.
    // Born 2 Jan 1991 = 16 Tevet 5751; 16 Tevet 5787 is still in December 2026.
    const occasion = hebrewOccasion('birthday', day(1991, 1, 2));
    expect(text(getNextOccasionDate(occasion))).toBe(text(day(2026, 12, 26)));
    expect(getOccasionYears(occasion)).toBe(36); // the Gregorian years differ by 35
  });

  it('always equals the number of Hebrew birthdays since the event', () => {
    setToday(day(2026, 12, 20));
    for (let i = 0; i < 400; i++) {
      const occasion = hebrewOccasion('birthday', day(1990, 1, 1 + i));
      const next = getNextOccasionDate(occasion);
      const averageYears = (next.getTime() - (occasion.eventDate as Date).getTime()) / 86_400_000 / 365.2468;
      expect(getOccasionYears(occasion)).toBe(Math.round(averageYears));
    }
  });
});

describe('stored data', () => {
  it('a date picked in Israel gives the same Hebrew date on a device in any time zone', () => {
    setToday(day(2026, 12, 20));
    const occasion: OccasionDateFields = {
      type: 'birthday',
      eventDate: new Date('2023-03-07T00:00:00+02:00'), // 6 March in America
      afterSunset: false,
      useHebrewDate: true,
      hebrewDay: 14,
      hebrewMonth: 12,
    };
    expect(formatOccasionHebrewDate(occasion)).toBe('יד באדר התשפג');
    expect(text(getNextOccasionDate(occasion))).toBe(text(day(2027, 3, 23)));
  });

  it('keeps the right year for 1 Tishrei when the moment falls on 29 Elul locally', () => {
    const occasion: OccasionDateFields = {
      type: 'birthday',
      eventDate: day(2023, 9, 15, 23), // Rosh Hashanah 5784 was 16 Sep 2023
      afterSunset: false,
      useHebrewDate: true,
      hebrewDay: 1,
      hebrewMonth: 7,
    };
    expect(formatOccasionHebrewDate(occasion)).toBe('א בתשרי התשפד');
  });

  it('works out the Hebrew date of a record without stored components', () => {
    const occasion = { ...hebrewOccasion('birthday', day(2025, 3, 14)), hebrewDay: undefined, hebrewMonth: undefined };
    expect(formatOccasionHebrewDate(occasion)).toBe('יד באדר התשפה');
  });
});

// ---------------------------------------------------------------------------
// Gregorian occasions and the older helpers
// ---------------------------------------------------------------------------

describe('getNextOccasionDates — Gregorian', () => {
  it('returns the same day in consecutive years', () => {
    setToday(day(2026, 12, 20));
    expect(getNextOccasionDates(gregorianOccasion(day(1990, 6, 15)), 3).map(text)).toEqual([
      text(day(2027, 6, 15)),
      text(day(2028, 6, 15)),
      text(day(2029, 6, 15)),
    ]);
  });

  it('returns 5 dates by default, also when today is one of them', () => {
    setToday(day(2026, 12, 20));
    expect(getNextOccasionDates(gregorianOccasion(day(1990, 12, 20)))).toHaveLength(5);
  });
});

describe('older helpers', () => {
  it('include today', () => {
    setToday(day(2026, 12, 20, 10)); // 10 Tevet 5787
    expect(daysUntilNextOccurrence(day(1990, 12, 20), false)).toBe(0);
    expect(daysUntilNextOccurrence(day(1990, 12, 27), true, 10, 10)).toBe(0);
    expect(text(getNextHebrewOccurrences(10, 10, 5)[0])).toBe(text(day(2026, 12, 20)));
    expect(text(getNextGregorianOccurrences(11, 20, 5)[0])).toBe(text(day(2026, 12, 20)));
  });

  it('return the requested number of dates in increasing order', () => {
    setToday(day(2026, 12, 20));
    for (const dates of [getNextHebrewOccurrences(14, 1, 5), getNextGregorianOccurrences(5, 15, 5)]) {
      expect(dates).toHaveLength(5);
      expect([...dates].sort((a, b) => a.getTime() - b.getTime())).toEqual(dates);
    }
  });

  it('nextOccurrenceDate applies the Adar rules of a birthday', () => {
    setToday(day(2026, 12, 20));
    expect(text(nextOccurrenceDate(day(2023, 3, 7), true, 14, 12))).toBe(text(day(2027, 3, 23)));
  });
});
