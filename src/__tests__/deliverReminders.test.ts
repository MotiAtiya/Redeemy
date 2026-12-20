import { deliverReminders, reminderId } from '@/lib/reminders/deliverReminders';
import type { Reminder } from '@/lib/reminders/computeReminders';

const mockPending = new Map<string, unknown>();
let mockGranted = true;
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockPending.keys()].map((identifier) => ({ identifier }))),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => void mockPending.delete(id)),
  scheduleNotificationAsync: jest.fn(async (r: { identifier: string }) => { mockPending.set(r.identifier, r); return r.identifier; }),
}));
jest.mock('@/lib/notifications', () => ({ requestNotificationPermission: jest.fn(async () => mockGranted) }));

const r = (key: string, day = 1, body = 'b'): Reminder => ({ key, date: new Date(2030, 0, day), title: 't', body, url: '/x' });

beforeEach(() => { mockPending.clear(); mockGranted = true; });

it('replaces leftovers with exactly the wanted reminders', async () => {
  mockPending.set('random-id-from-old-version', {});
  await deliverReminders([r('a'), r('b')]);
  expect([...mockPending.keys()]).toEqual([reminderId(r('a')), reminderId(r('b'))]);
});
it('does not duplicate when runs repeat or overlap', async () => {
  await Promise.all([deliverReminders([r('a')]), deliverReminders([r('a')]), deliverReminders([r('a')])]);
  expect(mockPending.size).toBe(1);
});
it('reschedules when the time or the text changed, and removes deleted items', async () => {
  await deliverReminders([r('a'), r('b')]);
  await deliverReminders([r('a', 2)]);
  expect([...mockPending.keys()]).toEqual([reminderId(r('a', 2))]);
  await deliverReminders([]);
  expect(mockPending.size).toBe(0);
});
it('keeps the nearest reminders within the iOS limit', async () => {
  await deliverReminders(Array.from({ length: 100 }, (_, i) => r(`k${i}`, i + 1)));
  expect(mockPending.size).toBe(60);
  expect(mockPending.has(reminderId(r('k0', 1)))).toBe(true);
});
it('schedules nothing without permission', async () => {
  mockGranted = false;
  await deliverReminders([r('a')]);
  expect(mockPending.size).toBe(0);
});
