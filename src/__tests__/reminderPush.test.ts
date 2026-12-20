import { sendDueReminders, type PushDeps, type PushSubscriptionDoc } from '../../server/reminderPush';
import { CreditStatus, type Credit } from '@/types/creditTypes';

const NOW = new Date(2026, 5, 15, 8, 20);
const settings = {
  notificationsEnabled: true, notificationHour: 7, notificationMinute: 0,
  creditReminderDays: 7, creditLastDayAlert: true, warrantyReminderDays: 7, warrantyLastDayAlert: true,
  subscriptionReminderDays: 3, subscriptionLastDayAlert: true, occasionEarlyReminderDays: 0, occasionOnDayAlert: true,
  documentReminderDays: 30, documentExpiryAlert: true,
};
const credit = (id: string, day: number, userId = 'u1') =>
  ({ id, userId, storeName: id, amount: 100, status: CreditStatus.ACTIVE, expirationDate: new Date(2026, 5, day) }) as Credit;

function setup(subs: Partial<PushSubscriptionDoc>[], credits: Credit[]) {
  const docs = subs.map((s, i) => ({ id: `s${i}`, userId: 'u1', endpoint: `e${i}`, keys: { p256dh: '', auth: '' }, language: 'he', settings, ...s }) as PushSubscriptionDoc);
  const deps = {
    loadSubscriptions: jest.fn(async () => docs),
    loadItems: jest.fn(async (u: string) => ({ credits: credits.filter((c) => c.userId === u), warranties: [], subscriptions: [], occasions: [], documents: [] })),
    send: jest.fn(async () => {}),
    markSent: jest.fn(async (id: string, day: string) => { docs.find((d) => d.id === id)!.lastSentDay = day; }),
    remove: jest.fn(async () => {}),
    translate: () => (k: string) => k,
    formatAmount: () => '',
  };
  return { deps: deps as typeof deps & PushDeps, docs };
}

it("sends only today's reminders, even when the chosen hour has passed", async () => {
  const { deps } = setup([{}], [credit('last-day', 15), credit('week-ahead', 22), credit('tomorrow', 16), credit('yesterday', 14)]);
  expect((await sendDueReminders(deps, NOW)).sent).toBe(2);
  expect(deps.send.mock.calls.map((c: unknown[]) => JSON.parse(c[1] as string).url).sort()).toEqual(['/credit/last-day', '/credit/week-ahead']);
});
it('does not repeat on a second run the same day, and loads each person once', async () => {
  const { deps } = setup([{}, {}], [credit('a', 15)]);
  expect((await sendDueReminders(deps, NOW)).sent).toBe(2);
  expect(deps.loadItems).toHaveBeenCalledTimes(1);
  expect(await sendDueReminders(deps, NOW)).toMatchObject({ sent: 0, skipped: 2 });
});
it('removes dead browsers, retries temporary failures, and continues with the rest', async () => {
  const { deps } = setup([{}, {}, {}], [credit('a', 15)]);
  deps.send.mockRejectedValueOnce({ statusCode: 410 }).mockRejectedValueOnce({ statusCode: 503 });
  expect(await sendDueReminders(deps, NOW)).toEqual({ sent: 1, skipped: 0, removed: 1, failed: 1 });
  expect(deps.remove).toHaveBeenCalledWith('s0');
  expect(deps.markSent).toHaveBeenCalledTimes(1);
});
it("never sends one person's items to another", async () => {
  const { deps } = setup([{ userId: 'u2' }], [credit('a', 15)]);
  expect((await sendDueReminders(deps, NOW)).sent).toBe(0);
});
it('respects a browser that turned reminders off', async () => {
  const { deps } = setup([{ settings: { ...settings, notificationsEnabled: false } }], [credit('a', 15)]);
  expect((await sendDueReminders(deps, NOW)).sent).toBe(0);
});
