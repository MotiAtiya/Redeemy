/**
 * Local testing only: a test account, and with --items sample items around
 * today, in the Firebase emulators (never the real project).
 *
 *   firebase emulators:start --only auth,firestore,storage --project redeemy-39e9b
 *   FIREBASE_EMULATOR_HOST=localhost npx expo start --web
 *   node scripts/seed-emulator.mjs [--items]
 *
 * Sign in with TEST_EMAIL / TEST_PASSWORD below.
 */
const PROJECT = 'redeemy-39e9b';
const AUTH = 'http://127.0.0.1:29099/identitytoolkit.googleapis.com/v1';
const FIRESTORE = `http://127.0.0.1:28080/v1/projects/${PROJECT}/databases/(default)/documents`;

export const TEST_EMAIL = 'tester@redeemy.test';
export const TEST_PASSWORD = 'Emulator-only-4815';
const TEST_NAME = 'בודק';

async function post(url, body, headers = {}) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(json)}`);
  return json;
}

async function account() {
  try {
    const { localId } = await post(`${AUTH}/accounts:signUp?key=fake`, { email: TEST_EMAIL, password: TEST_PASSWORD, displayName: TEST_NAME, returnSecureToken: true });
    return localId;
  } catch {
    const { localId } = await post(`${AUTH}/accounts:signInWithPassword?key=fake`, { email: TEST_EMAIL, password: TEST_PASSWORD, returnSecureToken: true });
    return localId;
  }
}

function value(v) {
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  return { stringValue: String(v) };
}

async function add(collection, data) {
  const fields = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => [k, value(v)]));
  await post(`${FIRESTORE}/${collection}`, { fields }, { Authorization: 'Bearer owner' });
}

/** Noon, `days` from today. */
function inDays(days) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

async function items(userId) {
  const base = () => ({ userId, createdAt: inDays(-90), updatedAt: inDays(-90) });
  const year = new Date().getFullYear();

  await add('credits', { ...base(), storeName: 'זארה', amount: 25000, currency: 'ILS', category: 'fashion', status: 'active', reminderDays: 7, expirationDate: inDays(3), link: 'https://www.zara.com' });
  await add('credits', { ...base(), storeName: 'שופרסל', amount: 10000, currency: 'ILS', category: 'food', status: 'active', reminderDays: 7, expirationDate: inDays(20) });
  await add('credits', { ...base(), storeName: 'איקאה', amount: 40000, currency: 'ILS', category: 'home', status: 'redeemed', reminderDays: 7, redeemedAt: new Date(year, 2, 14, 12) });

  const sub = { ...base(), currency: 'ILS', isFree: false, status: 'active', reminderDays: 3, renewalType: 'auto' };
  await add('subscriptions', { ...sub, serviceName: 'Spotify', category: 'entertainment', billingCycle: 'monthly', amountAgorot: 2290, isFreeTrial: false, billingDayOfMonth: 10, hasFixedPeriod: true, commitmentEndDate: inDays(5), link: 'https://www.spotify.com/account' });
  await add('subscriptions', { ...sub, serviceName: 'Disney+', category: 'entertainment', billingCycle: 'monthly', amountAgorot: 0, isFreeTrial: true, specialPeriodType: 'trial', trialEndsDate: inDays(10), priceAfterTrialAgorot: 3990, billingDayOfMonth: inDays(10).getDate(), hasFixedPeriod: false });
  await add('subscriptions', { ...sub, serviceName: 'Microsoft 365', category: 'software', billingCycle: 'annual', amountAgorot: 34900, isFreeTrial: false, nextBillingDate: inDays(60) });
  await add('subscriptions', { ...sub, serviceName: 'Netflix', category: 'entertainment', billingCycle: 'monthly', amountAgorot: 5490, isFreeTrial: false, billingDayOfMonth: 5, hasFixedPeriod: false, status: 'cancelled', cancelledAt: new Date(year, 5, 5, 12) });

  await add('warranties', { ...base(), storeName: 'מחסני חשמל', productName: 'מקרר', brand: 'Samsung', model: 'RB38', noExpiry: false, expirationDate: inDays(25), reminderDays: 30, notes: '', status: 'active', link: 'https://example.com/receipt' });
  await add('warranties', { ...base(), storeName: 'KSP', productName: 'מחשב נייד', brand: 'Lenovo', noExpiry: false, expirationDate: inDays(200), reminderDays: 30, notes: '', status: 'active' });

  await add('documents', { ...base(), type: 'passport', ownerName: 'נועה', expirationDate: inDays(40) });
  await add('documents', { ...base(), type: 'driving_license', ownerName: TEST_NAME, expirationDate: inDays(-10) });

  await add('occasions', { ...base(), type: 'birthday', name: 'סבתא רחל', eventDate: new Date(1950, inDays(2).getMonth(), inDays(2).getDate(), 12), afterSunset: false, useHebrewDate: false });
  await add('occasions', { ...base(), type: 'anniversary', name: 'דנה ויואב', eventDate: new Date(2015, inDays(45).getMonth(), inDays(45).getDate(), 12), afterSunset: false, useHebrewDate: false });
}

const userId = await account();
if (process.argv.includes('--items')) {
  await items(userId);
  console.log('Sample items added.');
}
console.log(`Test account ready (${TEST_EMAIL}).`);
