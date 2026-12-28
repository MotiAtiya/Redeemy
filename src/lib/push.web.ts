import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { PushState } from './push';
import type { ReminderSettings } from './reminders/computeReminders';

export type { PushState } from './push';

const COLLECTION = 'pushSubscriptions';

function isIos(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

function vapidKey(): Uint8Array<ArrayBuffer> | null {
  const key = Constants.expoConfig?.extra?.webPushPublicKey as string | undefined;
  if (!key) return null;
  const base64 = (key + '='.repeat((4 - (key.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** One document per browser; the endpoint itself is secret-like, so it is hashed for the id. */
async function docFor(subscription: PushSubscription) {
  const id = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, subscription.endpoint);
  return doc(db, COLLECTION, id);
}

async function save(subscription: PushSubscription, userId: string, language: string, settings: ReminderSettings) {
  const { endpoint, keys } = subscription.toJSON();
  await setDoc(await docFor(subscription), {
    userId, endpoint, keys, language: language.startsWith('en') ? 'en' : 'he', settings, updatedAt: serverTimestamp(),
  }, { merge: true }); // keeps the server's marks: what was sent, when the next one is due
}

function isSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export async function getPushState(): Promise<PushState> {
  if (!isSupported()) {
    return isIos() && !isInstalled() ? 'needs-install' : 'unsupported';
  }
  if (!vapidKey()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return (await currentSubscription()) ? 'on' : 'off';
}

/** Must be called from a tap: browsers only allow the permission question then. */
export async function enablePush(userId: string, language: string, settings: ReminderSettings): Promise<PushState> {
  const key = vapidKey();
  // An iPhone browser tab has no Notification at all until the site is installed
  if (!key || !isSupported()) return getPushState();
  if ((await Notification.requestPermission()) !== 'granted') return getPushState();
  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await save(subscription, userId, language, settings);
  return 'on';
}

/** Keeps the server's copy of this browser's settings and owner up to date. */
export async function refreshPush(userId: string, language: string, settings: ReminderSettings): Promise<void> {
  if ((await getPushState()) !== 'on') return;
  const subscription = await currentSubscription();
  if (subscription) await save(subscription, userId, language, settings);
}

let savedNextAt: number | null | undefined;

/**
 * Tells the server when this browser's next reminder is due, so a change made
 * here (an occasion that begins tonight) is sent on time. Written only when it changed.
 */
export async function setNextReminder(next: Date | null): Promise<void> {
  const value = next ? next.getTime() : null;
  if (value === savedNextAt || !isSupported()) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  await updateDoc(await docFor(subscription), { nextAt: next });
  savedNextAt = value;
}

/**
 * Call before sign-out, while the rules still allow deleting the document.
 * Unsubscribing comes first: it works offline, and the server job drops an
 * address that no longer answers.
 */
export async function disablePush(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  const saved = await docFor(subscription);
  savedNextAt = undefined;
  await subscription.unsubscribe();
  await deleteDoc(saved).catch(() => {});
}
