import { atNoon, calendarDaysUntil } from '@/lib/dateUtils';

jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  deleteField: () => 'DELETE',
  serverTimestamp: () => 'SERVER_TIME',
}));
jest.mock('@/lib/firebase', () => ({ db: {} }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { stripUndefined, buildUpdatePayload } = require('@/lib/firestoreUtils') as typeof import('@/lib/firestoreUtils');

describe('atNoon', () => {
  it('keeps the day and moves the time to 12:00', () => {
    const result = atNoon(new Date(2026, 11, 24, 0, 0));
    expect([result.getFullYear(), result.getMonth(), result.getDate(), result.getHours(), result.getMinutes()]).toEqual([2026, 11, 24, 12, 0]);
  });

  it('does not change the original date', () => {
    const original = new Date(2026, 11, 24, 23, 30);
    atNoon(original);
    expect(original.getHours()).toBe(23);
  });

  it('counts the same days as the day it came from', () => {
    const late = new Date(2026, 11, 24, 23, 59);
    expect(calendarDaysUntil(atNoon(late), new Date(2026, 11, 21, 8))).toBe(3);
  });
});

describe('day fields are written at noon', () => {
  const midnight = new Date(2026, 11, 24, 0, 0);

  it('on create', () => {
    const data = stripUndefined({ expirationDate: midnight, note: undefined, storeName: 'Fox' });
    expect((data.expirationDate as Date).getHours()).toBe(12);
    expect(data).not.toHaveProperty('note');
    expect(data.storeName).toBe('Fox');
  });

  it('on update, for every day field', () => {
    const payload = buildUpdatePayload({
      eventDate: midnight,
      nextBillingDate: midnight,
      commitmentEndDate: midnight,
      trialEndsDate: midnight,
      documentDate: midnight,
      link: undefined,
    });
    for (const key of ['eventDate', 'nextBillingDate', 'commitmentEndDate', 'trialEndsDate', 'documentDate']) {
      expect((payload[key] as Date).getHours()).toBe(12);
    }
    expect(payload.link).toBe('DELETE');
    expect(payload.updatedAt).toBe('SERVER_TIME');
  });

  it('leaves moments alone', () => {
    const at = new Date(2026, 11, 24, 9, 41);
    const payload = buildUpdatePayload({ redeemedAt: at, expiredAt: at, cancelledAt: at });
    expect(payload.redeemedAt).toBe(at);
    expect(payload.expiredAt).toBe(at);
    expect(payload.cancelledAt).toBe(at);
  });
});
