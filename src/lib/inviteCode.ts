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

/** A code with its dash and a few stray spaces. */
const MAX_TYPED = INVITE_CODE_LENGTH * 2;

/** Typed or pasted text → bare code: "abcde-fgh23 " → "ABCDEFGH23". */
export function normalizeInviteCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, INVITE_CODE_LENGTH);
}

const WRITTEN_CODE = new RegExp(`(?:^|[^A-Za-z0-9])([${CHARSET}]{${GROUP}}-[${CHARSET}]{${GROUP}})`);

/**
 * The code in what was typed or pasted. People paste the whole invitation: a code
 * written as we write it is taken out of the text around it (the line breaks may be
 * gone, so a word can follow it directly). Anything else is read as the code itself.
 */
export function readInviteCode(text: string): string {
  const written = WRITTEN_CODE.exec(text);
  if (written) return normalizeInviteCode(written[1]);
  // A long text without a code in it is not the start of one
  return text.trim().length > MAX_TYPED ? '' : normalizeInviteCode(text);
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
