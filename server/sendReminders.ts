import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, type DocumentData } from 'firebase-admin/firestore';
import i18next from 'i18next';
import { sendNotification } from 'web-push';
import { CURRENCY_SYMBOLS, type CurrencyCode } from '../src/constants/currencySymbols';
import { formatCurrency } from '../src/lib/formatCurrency';
import type { ReminderItems } from '../src/lib/reminders/computeReminders';
import en from '../src/locales/en.json';
import he from '../src/locales/he.json';
import { sendDueReminders, type PushDeps, type PushSubscriptionDoc } from './reminderPush';

/* Runs every quarter of an hour by day. The time zone is set by the build (see scripts/build-vercel.mjs). */

const SUBSCRIPTIONS = 'pushSubscriptions';
const SEND_TTL_SECONDS = 12 * 60 * 60;

/** Endpoints come from browsers, so only real push services may be contacted. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

export function isPushEndpoint(endpoint: unknown): boolean {
  try {
    const url = new URL(String(endpoint));
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some((h) => h.test(url.hostname));
  } catch {
    return false;
  }
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name}`);
  return value;
}

function firestore() {
  if (!getApps().length) {
    const projectId = required('FIREBASE_ADMIN_PROJECT_ID');
    initializeApp(
      process.env.FIRESTORE_EMULATOR_HOST
        ? { projectId }
        : {
            credential: cert({
              projectId,
              clientEmail: required('FIREBASE_ADMIN_CLIENT_EMAIL'),
              privateKey: required('FIREBASE_ADMIN_PRIVATE_KEY').replace(/\\n/g, '\n'),
            }),
          },
    );
  }
  return getFirestore();
}

/** Firestore timestamps become dates; everything else stays as stored. */
function toItem(id: string, data: DocumentData): Record<string, unknown> {
  const item: Record<string, unknown> = { id };
  for (const [key, value] of Object.entries(data)) {
    item[key] = typeof value?.toDate === 'function' ? value.toDate() : value;
  }
  return item;
}

async function createDeps(): Promise<PushDeps> {
  const db = firestore();
  const vapidDetails = {
    // The site's own address: push services only need some way to reach the sender
    subject: required('WEB_PUSH_SUBJECT'),
    publicKey: required('WEB_PUSH_PUBLIC_KEY'),
    privateKey: required('WEB_PUSH_PRIVATE_KEY'),
  };
  const i18n = i18next.createInstance();
  await i18n.init({ resources: { en: { translation: en }, he: { translation: he } }, fallbackLng: 'en', interpolation: { escapeValue: false } });

  const loadFamilyId = async (userId: string): Promise<string | null> => {
    const familyId = (await db.collection('users').doc(userId).get()).data()?.familyId;
    if (typeof familyId !== 'string' || !familyId) return null;
    // Users can write their own document, so only the family's member list decides
    const members = (await db.collection('families').doc(familyId).get()).data()?.members ?? {};
    return Object.hasOwn(members, userId) ? familyId : null;
  };
  // The same choice as ownerQuery() in the app
  const load = async (name: string, userId: string, familyId: string | null) => {
    const snapshot = await (familyId
      ? db.collection(name).where('familyId', '==', familyId)
      : db.collection(name).where('userId', '==', userId)
    ).get();
    return snapshot.docs.map((d) => toItem(d.id, d.data()));
  };

  return {
    loadSubscriptions: async () =>
      (await db.collection(SUBSCRIPTIONS).get()).docs.map((d) => toItem(d.id, d.data()) as unknown as PushSubscriptionDoc),
    loadItems: async (userId) => {
      const familyId = await loadFamilyId(userId);
      const [credits, warranties, subscriptions, ownOccasions, documents] = await Promise.all(
        ['credits', 'warranties', 'subscriptions', 'occasions', 'documents'].map((name) => load(name, userId, familyId)),
      );
      // Shared occasion lists, as in the app: their occasions come from the list, by its member's choice
      const lists = (await db.collection('occasionLists').where('memberIds', 'array-contains', userId).get()).docs;
      const listOccasions = await Promise.all(lists.map((list) => db.collection('occasions').where('listId', '==', list.id).get()));
      const occasions = [
        ...ownOccasions.filter((o) => !(o as { listId?: string }).listId),
        ...listOccasions.flatMap((snapshot) => snapshot.docs.map((d) => toItem(d.id, d.data()))),
      ];
      const occasionListLevels = Object.fromEntries(
        lists.map((list) => [list.id, list.data().members?.[userId]?.reminders ?? 'all']),
      );
      return { credits, warranties, subscriptions, occasions, documents, occasionListLevels } as unknown as ReminderItems;
    },
    send: async (sub, payload) => {
      if (!isPushEndpoint(sub.endpoint)) throw Object.assign(new Error('Not a push service'), { statusCode: 410 });
      await sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, { vapidDetails, TTL: SEND_TTL_SECONDS });
    },
    markSent: async (id, sentUntil, nextAt) => {
      const ref = db.collection(SUBSCRIPTIONS).doc(id);
      await db.runTransaction(async (tx) => {
        const stored = (await tx.get(ref)).data()?.nextAt?.toDate?.() as Date | undefined;
        // An earlier one still ahead was written by the browser after this run loaded the items
        const keep = stored && stored > sentUntil && (!nextAt || stored < nextAt);
        tx.update(ref, { sentUntil, nextAt: keep ? stored : nextAt, lastSentDay: FieldValue.delete() });
      });
    },
    remove: async (id) => { await db.collection(SUBSCRIPTIONS).doc(id).delete(); },
    translate: (language) => {
      const t = i18n.getFixedT(language);
      return (key, params) => t(key, params ?? {}) as string;
    },
    formatAmount: (amount, currency) => formatCurrency(amount, CURRENCY_SYMBOLS[(currency as CurrencyCode) ?? 'ILS']),
  };
}

function isAuthorized(header: string | undefined): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const given = Buffer.from(header);
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const reply = (status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(body));
  };
  if (!isAuthorized(req.headers.authorization)) return reply(401, { error: 'unauthorized' });
  try {
    const result = await sendDueReminders(await createDeps(), new Date());
    // A failed run must show up as failed in the Vercel log
    reply(result.failed > 0 ? 500 : 200, result);
  } catch (err) {
    console.error('send-reminders failed:', err instanceof Error ? err.message : err);
    reply(500, { error: 'failed' });
  }
}
