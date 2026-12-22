import type { Timestamp } from 'firebase/firestore';
import type { OccasionType } from './occasionTypes';

/** Which reminders a member gets for the list's occasions. Each member chooses for themselves. */
export type ListReminderLevel = 'all' | 'day' | 'none';

/** One member's entry in occasionLists/{id}.members, as stored. */
export interface ListMemberData {
  displayName: string;
  photoURL?: string;
  joinedAt: Timestamp | Date;
  /** Unset means 'all'. */
  reminders?: ListReminderLevel;
  /** The invite they joined with (the rules check it). */
  inviteCode?: string;
}

export interface ListMember {
  userId: string;
  displayName: string;
  photoURL?: string;
  joinedAt: Date;
  isAdmin: boolean;
}

/**
 * A shared list of occasions — the extended family, friends — that people join
 * with a link. Separate from the household family: a user may be in many lists,
 * and a list shares nothing but its occasions.
 */
export interface OccasionList {
  id: string;
  name: string;
  /** A key of LIST_COLORS. */
  color: string;
  adminId: string;
  members: Record<string, ListMemberData>;
  /** The keys of members, kept for the "lists I am in" query. */
  memberIds: string[];
  /** People the admin took out: they cannot join again. */
  removedIds: string[];
  /** The live invite, if any. */
  inviteCode?: string;
  inviteCodeExpiresAt?: Date;
  memberList: ListMember[];
  createdAt: Date;
  updatedAt: Date;
}

/** invites/{code} for a list. Readable by anyone who has the code, before signing in too. */
export interface ListInvite {
  listId: string;
  expiresAt: Date;
  listName: string;
  inviterName: string;
  counts: Partial<Record<OccasionType, number>>;
}
