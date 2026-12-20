import { clampToDays, fromInputValue, toInputValue } from '@/lib/dateInput';

describe('date input values', () => {
  const base = new Date(2026, 0, 5, 23, 30);

  it('round-trips the local calendar day and keeps the time', () => {
    expect(toInputValue(base, 'date')).toBe('2026-01-05');
    expect(fromInputValue('2026-03-31', 'date', base)).toEqual(new Date(2026, 2, 31, 23, 30));
  });

  it('round-trips the time and keeps the day', () => {
    expect(toInputValue(base, 'time')).toBe('23:30');
    expect(fromInputValue('07:05', 'time', base)).toEqual(new Date(2026, 0, 5, 7, 5));
  });

  it('ignores empty and half-typed values', () => {
    expect(fromInputValue('', 'date', base)).toBeNull();
    expect(fromInputValue('0020-03-31', 'date', base)).toBeNull();
    expect(fromInputValue('', 'time', base)).toBeNull();
  });

  it('clamps by calendar day, not by time of day', () => {
    const min = new Date(2026, 0, 5, 23, 59);
    expect(clampToDays(base, min)).toBe(base);
    expect(clampToDays(new Date(2026, 0, 4), min)).toEqual(min);
    expect(clampToDays(new Date(2027, 0, 1), undefined, base)).toEqual(base);
  });
});
