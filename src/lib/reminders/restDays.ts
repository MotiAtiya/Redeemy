import { HDate, HebrewCalendar, Location, Zmanim, flags } from '@hebcal/core';

/**
 * Shabbat and the festivals as they are kept in Israel (one day of Yom Tov), for
 * reminders: when the Hebrew day begins, and when no notification should come.
 *
 * The times are Jerusalem's: no location is asked for, and between cities they
 * differ by minutes. Jerusalem lights candles 40 minutes before sunset, the
 * earliest in the country, and Shabbat goes out by the latest custom, so a moved
 * reminder comes before Shabbat everywhere and after it everywhere, for everyone.
 *
 * They are kept as clock times on the device's own day: a phone abroad gets
 * Jerusalem's hours in its own time zone, not Jerusalem's moments (which would
 * end Shabbat at noon in America). Near Israel's latitude that is close.
 */

const PLACE = Location.lookup('Jerusalem')!;
const CANDLE_LIGHTING_MINUTES = 40;
/**
 * Shabbat goes out by Rabbeinu Tam, 72 minutes after sunset: the latest custom,
 * so "Shabbat is out" is true for everyone (the usual nightfall is about 40).
 */
const RABBEINU_TAM_MINUTES = 72;
const MINUTE = 60_000;

/** Jerusalem's time of `moment`, as the same clock time on the device's `day`. */
function onLocalClock(moment: Date, day: Date): Date {
  // "+02:00" or "+03:00"
  const [, sign, hours, minutes] = /([+-])(\d\d):(\d\d)/.exec(Zmanim.timeZoneOffset(PLACE.getTzid(), moment)) ?? [, '+', '02', '00'];
  const offset = (sign === '-' ? -1 : 1) * (Number(hours) * 60 + Number(minutes));
  const clock = new Date(moment.getTime() + offset * MINUTE);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), clock.getUTCHours(), clock.getUTCMinutes(), clock.getUTCSeconds());
}

function zmanim(day: Date): Zmanim {
  return new Zmanim(PLACE, new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12), false);
}

function addDays(day: Date, days: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + days);
}

/** Sunset on a Gregorian day: when the next Hebrew day begins. */
export function sunsetOn(day: Date): Date {
  return onLocalClock(zmanim(day).sunset(), day);
}

/** Candle lighting on the eve of Shabbat or a festival. */
export function candleLightingOn(day: Date): Date {
  return new Date(sunsetOn(day).getTime() - CANDLE_LIGHTING_MINUTES * MINUTE);
}

/** When Shabbat or a festival is out, on its last day. */
export function havdalahOn(day: Date): Date {
  return new Date(sunsetOn(day).getTime() + RABBEINU_TAM_MINUTES * MINUTE);
}

export type RestDay = 'shabbat' | 'holiday';

/** Whether the daytime of a Gregorian day is Shabbat or a festival in Israel. A festival wins. */
export function restDayOf(day: Date): RestDay | null {
  const events = HebrewCalendar.getHolidaysOnDate(new HDate(day), true) ?? [];
  if (events.some((e) => e.getFlags() & flags.CHAG)) return 'holiday';
  return day.getDay() === 6 ? 'shabbat' : null;
}

export interface RestWindow {
  /** Candle lighting on the eve. */
  start: Date;
  /** Havdalah on the last day. */
  end: Date;
  /** The weekday the window begins on (its eve). */
  eve: Date;
  /** The rest days in it, in order: up to three (Rosh Hashana next to Shabbat). */
  days: Date[];
}

/** The days of rest in a row from `first`, which is one. */
function windowFrom(first: Date): RestWindow {
  let start = first;
  while (restDayOf(addDays(start, -1))) start = addDays(start, -1);
  const days = [start];
  while (restDayOf(addDays(days[days.length - 1], 1))) days.push(addDays(days[days.length - 1], 1));
  const eve = addDays(start, -1);
  return { start: candleLightingOn(eve), end: havdalahOn(days[days.length - 1]), eve, days };
}

/** The Shabbat or festival a moment falls in, from candle lighting to Havdalah, if any. */
export function restWindowAt(moment: Date): RestWindow | null {
  const day = new Date(moment.getFullYear(), moment.getMonth(), moment.getDate());
  for (const candidate of [day, addDays(day, 1)]) {
    if (!restDayOf(candidate)) continue;
    const window = windowFrom(candidate);
    if (moment >= window.start && moment < window.end) return window;
  }
  return null;
}
