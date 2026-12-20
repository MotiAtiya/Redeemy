/**
 * Waits for `promise`, but no longer than `ms`. Returns false when time ran out.
 * Firestore writes only settle once the server confirms them, so awaiting one
 * while offline would otherwise never return.
 */
export async function settleWithin(promise: Promise<unknown>, ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  try {
    return await Promise.race([promise.then(() => true), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
