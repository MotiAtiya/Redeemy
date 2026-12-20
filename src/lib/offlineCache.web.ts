import { clearIndexedDbPersistence, terminate } from 'firebase/firestore';
import { db } from './firebase';
import { settleWithin } from './withTimeout';

// The browser keeps Firestore's cache on disk, readable by the next person who
// uses this computer. This flag survives a reload, so a cleanup that could not
// finish (crash, or another tab still open) is tried again at the next start.
const IN_USE_KEY = 'redeemy-offline-cache-in-use';

export function markOfflineCacheInUse(): void {
  try {
    window.localStorage.setItem(IN_USE_KEY, '1');
  } catch {
    // Storage blocked by the browser — then Firestore cannot cache on disk either
  }
}

function isInUse(): boolean {
  try {
    return window.localStorage.getItem(IN_USE_KEY) !== null;
  } catch {
    return false;
  }
}

async function tryClear(): Promise<void> {
  try {
    // Deleting waits for other tabs to let go of the cache; don't wait forever
    if (await settleWithin(clearIndexedDbPersistence(db), 3000)) {
      window.localStorage.removeItem(IN_USE_KEY);
    }
  } catch {
    // The flag stays, so the next start tries again
  }
}

/**
 * hadSession: a user was signed in on this page, so Firestore is running. It can
 * only be cleared after it was shut down, and a shut-down instance is unusable —
 * so reload the page, which also drops everything else still in memory.
 *
 * Otherwise the page just started signed out and Firestore has not run yet:
 * clear leftovers, if any, and carry on.
 */
export async function clearOfflineCache({ hadSession }: { hadSession: boolean }): Promise<void> {
  if (!hadSession) {
    if (isInUse()) await tryClear();
    return;
  }
  try {
    await settleWithin(terminate(db), 3000);
    await tryClear();
  } finally {
    window.location.replace('/');
  }
}
