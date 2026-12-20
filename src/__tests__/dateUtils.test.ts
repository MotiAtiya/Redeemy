import {
  addMonths,
  addYears,
  calendarDaysUntil,
  hasDayPassed,
  normalizeTimestamp,
  normalizeTimestampOrNow,
  splitDaysLeft,
} from '@/lib/dateUtils';

// ---------------------------------------------------------------------------
// normalizeTimestamp
// ---------------------------------------------------------------------------

describe('normalizeTimestamp', () => {
  it('returns the same Date instance when given a Date', () => {
    const d = new Date('2025-05-04T10:00:00Z');
    expect(normalizeTimestamp(d)).toEqual(d);
  });

  it('parses ISO strings into Date', () => {
    const result = normalizeTimestamp('2025-05-04T10:00:00Z');
    expect(result).toBeInstanceOf(Date);
    expect(result?.toISOString()).toBe('2025-05-04T10:00:00.000Z');
  });

  it('parses numeric epoch ms into Date', () => {
    const ms = 1746352800000; // 2025-05-04T10:00:00Z
    const result = normalizeTimestamp(ms);
    expect(result).toBeInstanceOf(Date);
    expect(result?.getTime()).toBe(ms);
  });

  it('calls .toDate() on a Firestore Timestamp-like value', () => {
    const expected = new Date('2025-05-04T10:00:00Z');
    const fakeTimestamp = { toDate: () => expected };
    expect(normalizeTimestamp(fakeTimestamp)).toEqual(expected);
  });

  it('returns undefined for null', () => {
    expect(normalizeTimestamp(null)).toBeUndefined();
  });

  it('returns undefined for undefined', () => {
    expect(normalizeTimestamp(undefined)).toBeUndefined();
  });

  it('prefers .toDate() over Date construction when both could apply', () => {
    // If a value walks like a Timestamp, use it as a Timestamp — don't
    // accidentally `new Date()` an object.
    const tsValue = new Date('2030-01-01');
    const ts = { toDate: () => tsValue };
    expect(normalizeTimestamp(ts)).toEqual(tsValue);
  });
});

// ---------------------------------------------------------------------------
// normalizeTimestampOrNow
// ---------------------------------------------------------------------------

describe('normalizeTimestampOrNow', () => {
  it('returns the input when present', () => {
    const d = new Date('2025-05-04T10:00:00Z');
    expect(normalizeTimestampOrNow(d)).toEqual(d);
  });

  it('returns a Date close to now when value is null', () => {
    const before = Date.now();
    const result = normalizeTimestampOrNow(null);
    const after = Date.now();
    expect(result).toBeInstanceOf(Date);
    expect(result.getTime()).toBeGreaterThanOrEqual(before);
    expect(result.getTime()).toBeLessThanOrEqual(after);
  });

  it('returns a Date close to now when value is undefined', () => {
    const before = Date.now();
    const result = normalizeTimestampOrNow(undefined);
    const after = Date.now();
    expect(result).toBeInstanceOf(Date);
    expect(result.getTime()).toBeGreaterThanOrEqual(before);
    expect(result.getTime()).toBeLessThanOrEqual(after);
  });

  it('also handles Firestore Timestamp-likes', () => {
    const expected = new Date('2025-05-04');
    const ts = { toDate: () => expected };
    expect(normalizeTimestampOrNow(ts)).toEqual(expected);
  });
});

// ---------------------------------------------------------------------------
// Calendar days
// ---------------------------------------------------------------------------

const text = (date: Date) => date.toDateString();

describe('calendarDaysUntil / hasDayPassed', () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 5, 10, 9, 0) }));
  afterEach(() => jest.useRealTimers());

  it.each([
    ['later today', new Date(2026, 5, 10, 18), 0],
    ['earlier today', new Date(2026, 5, 10, 0), 0],
    ['tomorrow at midnight', new Date(2026, 5, 11, 0), 1],
    ['tomorrow evening', new Date(2026, 5, 11, 23), 1],
    ['yesterday evening', new Date(2026, 5, 9, 23), -1],
  ])('%s', (_name, date, expected) => {
    expect(calendarDaysUntil(date)).toBe(expected);
    expect(hasDayPassed(date)).toBe(expected < 0);
  });

  it('counts whole days across a clock change (Israel 27 Mar 2026, US 8 Mar 2026)', () => {
    expect(calendarDaysUntil(new Date(2026, 3, 1), new Date(2026, 2, 1))).toBe(31);
    expect(calendarDaysUntil(new Date(2026, 10, 30), new Date(2026, 9, 1))).toBe(60);
  });
});

describe('addMonths / addYears', () => {
  it.each([
    [new Date(2026, 0, 31), 1, new Date(2026, 1, 28)],
    [new Date(2028, 0, 31), 1, new Date(2028, 1, 29)],
    [new Date(2026, 7, 31), 6, new Date(2027, 1, 28)],
    [new Date(2026, 4, 31), -3, new Date(2026, 1, 28)],
    [new Date(2026, 10, 15), 2, new Date(2027, 0, 15)],
  ])('%s + %i', (date, months, expected) => {
    expect(text(addMonths(date, months))).toBe(text(expected));
  });

  it('keeps the time of day and does not change its input', () => {
    const date = new Date(2026, 0, 31, 18, 30);
    expect(addMonths(date, 1)).toEqual(new Date(2026, 1, 28, 18, 30));
    expect(date).toEqual(new Date(2026, 0, 31, 18, 30));
  });

  it('addYears clamps 29 February', () => {
    expect(text(addYears(new Date(2028, 1, 29), 1))).toBe(text(new Date(2029, 1, 28)));
    expect(text(addYears(new Date(2028, 1, 29), 4))).toBe(text(new Date(2032, 1, 29)));
  });
});

describe('splitDaysLeft', () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 1, 1, 9, 0) }));
  afterEach(() => jest.useRealTimers());

  it.each([
    [8, { weeks: 1, months: 0 }],
    [27, { weeks: 3, months: 0 }],
    [28, { weeks: 4, months: 1 }], // 1 Feb → 1 Mar
    [88, { weeks: 12, months: 2 }],
    [89, { weeks: 12, months: 3 }], // 1 Feb → 1 May
    [364, { weeks: 52, months: 11 }],
    [365, { weeks: 52, months: 12 }],
  ])('%i days', (days, expected) => {
    expect(splitDaysLeft(days)).toEqual(expected);
  });
});
