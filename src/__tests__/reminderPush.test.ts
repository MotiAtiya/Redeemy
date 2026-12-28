import { sendDueReminders, sentUntilOf, type PushDeps, type PushSubscriptionDoc } from '../../server/reminderPush';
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
    markSent: jest.fn(async (id: string, sentUntil: Date, nextAt: Date | null) => {
      Object.assign(docs.find((d) => d.id === id)!, { sentUntil, nextAt, lastSentDay: undefined });
    }),
    remove: jest.fn(async () => {}),
    translate: () => (k: string) => k,
    formatAmount: () => '',
  };
  return { deps: deps as typeof deps & PushDeps, docs };
}
const urls = (deps: ReturnType<typeof setup>['deps']) =>
  deps.send.mock.calls.map((c: unknown[]) => JSON.parse(c[1] as string).url).sort();
const at = (hour: number, minute = 0, day = 15) => new Date(2026, 5, day, hour, minute);

it("a browser's first run sends what came due today, and says when the next one is", async () => {
  const { deps, docs } = setup([{}], [credit('last-day', 15), credit('week-ahead', 22), credit('tomorrow', 16), credit('yesterday', 14)]);
  expect((await sendDueReminders(deps, NOW)).sent).toBe(2);
  expect(urls(deps)).toEqual(['/credit/last-day', '/credit/week-ahead']);
  expect(docs[0]).toMatchObject({ sentUntil: NOW, nextAt: at(7, 0, 16) });
});
it('sends each reminder once, at its time, and looks at nobody before something is due', async () => {
  const { deps } = setup([{ sentUntil: at(6, 50), nextAt: at(7) }, { sentUntil: at(6, 50), nextAt: at(7) }], [credit('a', 15)]);
  expect(await sendDueReminders(deps, at(6, 55))).toMatchObject({ sent: 0, skipped: 2 });
  expect(deps.loadItems).not.toHaveBeenCalled();
  expect((await sendDueReminders(deps, at(7, 5))).sent).toBe(2);
  expect(deps.loadItems).toHaveBeenCalledTimes(1); // each person once
  expect(await sendDueReminders(deps, at(7, 20))).toMatchObject({ sent: 0, skipped: 2 });
});
it('looks at every browser once a day, for changes made elsewhere', async () => {
  const { deps } = setup([{ sentUntil: at(21, 50, 14), nextAt: null }], [credit('a', 15)]);
  expect((await sendDueReminders(deps, at(8))).sent).toBe(1);
});
it('takes over from the old daily job without repeating its day', async () => {
  const { deps, docs } = setup([{ lastSentDay: '2026-06-15' }], [credit('a', 15), credit('b', 16)]);
  expect((await sendDueReminders(deps, NOW)).sent).toBe(0);
  expect(docs[0].nextAt).toEqual(at(7, 0, 16));
});
it("takes the old job's day as sent up to the browser's hour only: later ones did not exist then", () => {
  const sub = { lastSentDay: '2026-06-15', settings: { ...settings, notificationHour: 9 } } as PushSubscriptionDoc;
  expect(sentUntilOf(sub, at(7, 30))).toEqual(at(9));
  expect(sentUntilOf(sub, at(12))).toEqual(at(12));
});
it('never sends what must not come on Shabbat when a late run reaches it then', async () => {
  // Due Friday 9:00, the day before a credit's last day on Shabbat: sent on time, but not by a run after candle lighting
  const friday = (hour: number) => new Date(2026, 6, 3, hour);
  const { deps } = setup([{ sentUntil: friday(8), nextAt: friday(9), settings: { ...settings, notificationHour: 9, creditReminderDays: 1, creditLastDayAlert: false, shabbatMode: true } }],
    [{ ...credit('a', 1), expirationDate: new Date(2026, 6, 4) }]);
  expect((await sendDueReminders(deps, friday(10))).sent).toBe(1);
  const late = setup([{ sentUntil: friday(8), nextAt: friday(9), settings: { ...settings, notificationHour: 9, creditReminderDays: 1, creditLastDayAlert: false, shabbatMode: true } }],
    [{ ...credit('a', 1), expirationDate: new Date(2026, 6, 4) }]);
  expect((await sendDueReminders(late.deps, friday(20))).sent).toBe(0);
});
it('does not send what is more than 12 hours late', async () => {
  const { deps } = setup([{ sentUntil: at(9, 0, 10), nextAt: at(9, 0, 10) }], [credit('a', 12), credit('b', 15)]);
  await sendDueReminders(deps, NOW);
  expect(urls(deps)).toEqual(['/credit/b']);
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
