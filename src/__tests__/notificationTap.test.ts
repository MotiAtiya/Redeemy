/* eslint-disable @typescript-eslint/no-explicit-any */
// From a reminder to the page its tap opens: the message, public/sw.js, and the app's routes
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pushPayload } from '../../server/reminderPush';
import { computeReminders, type Reminder } from '@/lib/reminders/computeReminders';

const root = path.join(__dirname, '..', '..');
const SITE = 'https://redeemy.vercel.app';
const NOW = new Date(2026, 5, 15, 10, 0);
const day = (month: number, date: number) => new Date(2026, month - 1, date, 12);

/** One of every kind of item, and two clubs with a benefit in the same month. */
function everyReminder(): Reminder[] {
  const club = (id: string, perkMonth: number) => ({ id, serviceName: id, category: 'loyalty', status: 'active', isFree: true, noReviewReminder: true, perkType: 'birthday', perkMonth, createdAt: day(1, 1) });
  return computeReminders(
    {
      credits: [{ id: 'c', storeName: 'c', amount: 1, status: 'active', expirationDate: day(7, 20) }],
      warranties: [{ id: 'w', storeName: 'w', productName: 'w', status: 'active', expirationDate: day(7, 20) }],
      documents: [{ id: 'd', ownerName: 'd', type: 'passport', expirationDate: day(12, 31) }],
      subscriptions: [
        { id: 's', serviceName: 's', category: 'ai', status: 'active', billingCycle: 'annual', nextBillingDate: day(8, 1) },
        club('one', 8), club('two', 9), club('three', 9),
      ],
      occasions: [{ id: 'o', type: 'birthday', label: 'o', eventDate: new Date(1990, 6, 1, 12) }],
    } as any,
    {
      notificationsEnabled: true, notificationHour: 9, notificationMinute: 0, creditReminderDays: 7, creditLastDayAlert: true,
      warrantyReminderDays: 7, warrantyLastDayAlert: true, subscriptionReminderDays: 3, subscriptionLastDayAlert: true,
      occasionEarlyReminderDays: 0, occasionOnDayAlert: true, documentReminderDays: 30, documentExpiryAlert: true,
    },
    { now: NOW, language: 'he', t: (k) => k, formatAmount: () => '' },
  );
}

/** public/sw.js itself, in a stand-in for a browser. */
function serviceWorker(windows: { url: string; focus: jest.Mock; navigate: jest.Mock }[] = []) {
  const handlers: Record<string, (event: any) => void> = {};
  const showNotification = jest.fn(async (..._args: any[]) => {});
  const openWindow = jest.fn(async (_url: string) => {});
  const self = {
    location: { origin: SITE },
    addEventListener: (type: string, handler: any) => { handlers[type] = handler; },
    registration: { showNotification },
    clients: { matchAll: async () => windows, openWindow },
  };
  vm.runInNewContext(readFileSync(path.join(root, 'public', 'sw.js'), 'utf8'), { self, URL });
  const fire = async (type: string, event: object) => {
    let done: Promise<unknown> | undefined;
    handlers[type]({ ...event, waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
  };
  return { fire, showNotification, openWindow };
}
const openPage = (url: string) => ({ url, focus: jest.fn(async () => {}), navigate: jest.fn(async () => {}) });

beforeAll(() => jest.useFakeTimers({ now: NOW }));
afterAll(() => jest.useRealTimers());

it('every kind of reminder leads to a page the app has', () => {
  const urls = new Set(everyReminder().map((r) => r.url));
  expect([...urls].sort()).toEqual(['/credit/c', '/document/d', '/occasion/o', '/subscription/one', '/subscription/s', '/subscriptions', '/warranty/w']);
  for (const url of urls) {
    const [, page, id] = url.split('/');
    expect([url, existsSync(path.join(root, 'src', 'app', id ? `${page}/[id].tsx` : `(tabs)/${page}.tsx`))]).toEqual([url, true]);
  }
});

it('tells the iPhone itself which page to open, by its full address', () => {
  for (const r of everyReminder()) {
    const { web_push, notification } = JSON.parse(pushPayload(r, 'he'));
    // Without exactly these an iPhone treats the message as an old one and leaves the tap to sw.js
    expect(web_push).toBe(8030);
    expect(notification).toEqual({ title: r.title, body: r.body, tag: r.key, lang: 'he', dir: 'rtl', navigate: `${SITE}${r.url}` });
    expect(notification.title).not.toBe('');
  }
});

it('leaves a message the iPhone shows by itself alone', async () => {
  const sw = serviceWorker();
  await sw.fire('push', { data: null, notification: { title: 't' } });
  expect(sw.showNotification).not.toHaveBeenCalled();
});

describe('other browsers, through sw.js', () => {
  const [reminder] = everyReminder().filter((r) => r.url === '/credit/c');
  const shown = async (sw: ReturnType<typeof serviceWorker>) => {
    await sw.fire('push', { data: { json: () => JSON.parse(pushPayload(reminder, 'he')) } });
    const [title, options] = sw.showNotification.mock.calls[0];
    expect([title, options.body, options.tag, options.dir]).toEqual([reminder.title, reminder.body, reminder.key, 'rtl']);
    return { ...options, close: jest.fn() };
  };

  it('a tap opens the item when no window is open', async () => {
    const sw = serviceWorker();
    await sw.fire('notificationclick', { notification: await shown(sw) });
    expect(sw.openWindow).toHaveBeenCalledWith(`${SITE}/credit/c`);
  });

  it('a tap brings an open window to the item', async () => {
    const page = openPage(`${SITE}/`);
    const sw = serviceWorker([page]);
    await sw.fire('notificationclick', { notification: await shown(sw) });
    expect(page.focus).toHaveBeenCalled();
    expect(page.navigate).toHaveBeenCalledWith(`${SITE}/credit/c`);
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it('a window that cannot be moved is replaced by a new one', async () => {
    const page = openPage(`${SITE}/`);
    page.navigate.mockRejectedValue(new TypeError());
    const sw = serviceWorker([page]);
    await sw.fire('notificationclick', { notification: await shown(sw) });
    expect(sw.openWindow).toHaveBeenCalledWith(`${SITE}/credit/c`);
  });
});
