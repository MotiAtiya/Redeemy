import * as Crypto from 'expo-crypto';

// Excludes 0/O and 1/I, which look alike. Exactly 32 characters, so taking a
// random byte modulo 32 gives every character the same chance.
const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** 32^10 combinations. Must match the length the rules require for /invites ids. */
export const INVITE_CODE_LENGTH = 10;
const GROUP = INVITE_CODE_LENGTH / 2;

/** The random code that lets somebody join a family. */
export function generateInviteCodeValue(): string {
  const bytes = Crypto.getRandomValues(new Uint8Array(INVITE_CODE_LENGTH));
  return Array.from(bytes, (byte) => CHARSET[byte % CHARSET.length]).join('');
}

/** Typed or pasted text → bare code: "abcde-fgh23 " → "ABCDEFGH23". */
export function normalizeInviteCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, INVITE_CODE_LENGTH);
}

/** Splits the code in two so it is easy to read out and type: "ABCDE-FGH23". */
export function formatInviteCode(code: string): string {
  return code.length > GROUP ? `${code.slice(0, GROUP)}-${code.slice(GROUP)}` : code;
}

/** How long a code still works, in hours and minutes. Null when it no longer does. */
export function inviteTimeLeft(expiresAt: Date, now: number): { hours: number; minutes: number } | null {
  const ms = expiresAt.getTime() - now;
  if (!(ms > 0)) return null;
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}
