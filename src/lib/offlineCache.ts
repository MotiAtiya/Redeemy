/**
 * Removes the signed-out user's data from this device's Firestore cache.
 * Native keeps that cache in memory only, so there is nothing to remove.
 * The browser keeps it on disk — see offlineCache.web.ts.
 */
export async function clearOfflineCache(_options: { hadSession: boolean }): Promise<void> {}

/** Call when a user is signed in: their data is about to be cached. */
export function markOfflineCacheInUse(): void {}
