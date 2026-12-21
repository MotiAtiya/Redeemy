export type UnlockResult = { uri: string; size: number } | 'wrongPassword' | 'failed';

/** Phones don't pick PDFs yet (see pickPdf.ts), so there is nothing to unlock there. */
export async function unlockPdf(_uri: string, _password: string): Promise<UnlockResult> {
  return 'failed';
}
