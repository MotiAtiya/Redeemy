import type { ListReminderLevel, ListMember, ListMemberData } from '@/types/occasionListTypes';
import type { Occasion, OccasionType } from '@/types/occasionTypes';
import { getNextOccasionDate } from './hebrewDate';

/** Pure helpers for shared occasion lists. */

/** How long a list invite link works. firestore.rules allow up to 8 days. */
export const LIST_INVITE_TTL_DAYS = 7;
/** A link with less than this left is replaced before it is sent. */
export const LIST_INVITE_MIN_LEFT_DAYS = 2;
/** As in firestore.rules. */
export const LIST_MAX_MEMBERS = 50;
export const LIST_NAME_MAX = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

const SITE_URL = 'https://redeemy.vercel.app';

/** The link that opens an invite, in the browser or the app. */
export function listInviteUrl(code: string): string {
  return `${SITE_URL}/invite/${code}`;
}

/** Whether an invite can still be sent as it is. */
export function inviteStillGood(expiresAt: Date | undefined, now: Date): boolean {
  return !!expiresAt && expiresAt.getTime() - now.getTime() > LIST_INVITE_MIN_LEFT_DAYS * DAY_MS;
}

export function newInviteExpiry(now: Date): Date {
  return new Date(now.getTime() + LIST_INVITE_TTL_DAYS * DAY_MS);
}

/** How many occasions of each type, for the invite ("20 birthdays, 3 memorials"). */
export function countByType(occasions: Pick<Occasion, 'type'>[]): Partial<Record<OccasionType, number>> {
  const counts: Partial<Record<OccasionType, number>> = {};
  for (const o of occasions) counts[o.type] = (counts[o.type] ?? 0) + 1;
  return counts;
}

/** Members in the order they are shown: the admin, then by name. */
export function sortedMembers(members: Record<string, ListMemberData>, adminId: string): ListMember[] {
  return Object.entries(members)
    .map(([userId, m]) => ({
      userId,
      displayName: m.displayName,
      ...(m.photoURL ? { photoURL: m.photoURL } : {}),
      joinedAt: m.joinedAt instanceof Date ? m.joinedAt : (m.joinedAt as { toDate?: () => Date })?.toDate?.() ?? new Date(0),
      isAdmin: userId === adminId,
    }))
    .sort((a, b) => (a.isAdmin === b.isAdmin ? a.displayName.localeCompare(b.displayName, 'he') : a.isAdmin ? -1 : 1));
}

/** Who becomes admin when the admin leaves: whoever has been in the list longest. */
export function nextAdmin(members: Record<string, ListMemberData>, leaving: string): string | null {
  const rest = sortedMembers(members, leaving).filter((m) => m.userId !== leaving);
  if (rest.length === 0) return null;
  return rest.reduce((a, b) => (b.joinedAt.getTime() < a.joinedAt.getTime() ? b : a)).userId;
}

export function reminderLevelOf(members: Record<string, ListMemberData> | undefined, userId: string): ListReminderLevel {
  return members?.[userId]?.reminders ?? 'all';
}

function dayKey(date: Date): string {
  return `${date.getMonth()}-${date.getDate()}`;
}

/**
 * The user's own occasions that a list already has: same type, falling on the
 * same day. They were usually entered under another name ("Dad" / "Yosef Cohen"),
 * so names are not compared.
 */
export function findDuplicates(
  listOccasions: Occasion[],
  own: Occasion[],
): { mine: Occasion; shared: Occasion }[] {
  const shared = new Map<string, Occasion>();
  for (const o of listOccasions) shared.set(`${o.type}:${dayKey(getNextOccasionDate(o))}`, o);
  const pairs: { mine: Occasion; shared: Occasion }[] = [];
  for (const mine of own) {
    if (mine.listId) continue;
    const match = shared.get(`${mine.type}:${dayKey(getNextOccasionDate(mine))}`);
    if (match && match.id !== mine.id) pairs.push({ mine, shared: match });
  }
  return pairs;
}

/**
 * Words that name someone by how they are related to the writer. In a shared
 * list "Mom" is somebody else's grandmother, so the form suggests a full name.
 */
// Not "אבי", "אמי", "בני", "דוד", "דודי": they are also given names.
const RELATIVE_WORDS = [
  'אמא', 'אבא', 'סבא', 'סבתא', 'סבתי', 'אחי', 'אחותי', 'דודה', 'דודתי',
  'בעלי', 'אשתי', 'חמי', 'חמותי', 'גיסי', 'גיסתי', 'חותני', 'חותנתי', 'נכדי', 'נכדתי',
  'mom', 'mum', 'mother', 'dad', 'father', 'grandma', 'grandpa', 'granny', 'grandmother', 'grandfather',
  'uncle', 'aunt', 'auntie', 'my',
];

/** The first word in a name that only makes sense to whoever wrote it, if any. */
export function relativeWordIn(name: string): string | null {
  const words = name.toLowerCase().split(/[\s,.()'"\-־]+/).filter(Boolean);
  for (const word of words) {
    // "לאמא", "ואבא": Hebrew sticks a letter or two in front
    const bare = word.replace(/^[ולבהמש]{1,2}(?=(אמא|אבא|סבא|סבתא|דודה))/, '');
    if (RELATIVE_WORDS.includes(bare)) return word;
  }
  return null;
}
