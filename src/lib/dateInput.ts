export type DateInputMode = 'date' | 'time';

const pad = (n: number, length = 2) => String(n).padStart(length, '0');

/** Value of an <input type="date|time"> for the local calendar day / clock time. */
export function toInputValue(date: Date, mode: DateInputMode): string {
  return mode === 'time'
    ? `${pad(date.getHours())}:${pad(date.getMinutes())}`
    : `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Parses an input value as LOCAL time (`new Date('2026-01-05')` would be UTC and
 * shift the day). The part that is not edited is kept from `base`, as the native
 * picker does. Returns null while the value is empty or a year is half typed.
 */
export function fromInputValue(text: string, mode: DateInputMode, base: Date): Date | null {
  const result = new Date(base);
  if (mode === 'time') {
    const match = /^(\d{2}):(\d{2})/.exec(text);
    if (!match) return null;
    result.setHours(Number(match[1]), Number(match[2]), 0, 0);
    return result;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match || Number(match[1]) < 1000) return null;
  result.setFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return result;
}

/** Limits a date to the calendar days between `min` and `max` (both inclusive). */
export function clampToDays(date: Date, min?: Date, max?: Date): Date {
  const day = toInputValue(date, 'date');
  if (min && day < toInputValue(min, 'date')) return new Date(min);
  if (max && day > toInputValue(max, 'date')) return new Date(max);
  return date;
}
