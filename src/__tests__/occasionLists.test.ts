import {
  countByType,
  findDuplicates,
  inviteStillGood,
  listInviteUrl,
  newInviteExpiry,
  nextAdmin,
  reminderLevelOf,
  relativeWordIn,
  sortedMembers,
} from '@/lib/occasionLists';
import { listsSettled } from '@/stores/occasionListsStore';
import { OWN_SOURCE, useOccasionsStore } from '@/stores/occasionsStore';
import type { ListMemberData } from '@/types/occasionListTypes';
import type { Occasion } from '@/types/occasionTypes';

const NOW = new Date(2026, 11, 22, 10);
const DAY = 24 * 60 * 60 * 1000;

const occasion = (o: Partial<Occasion>) =>
  ({ id: 'x', userId: 'me', type: 'birthday', name: 'Dana', eventDate: new Date(1990, 2, 5), useHebrewDate: false, afterSunset: false, ...o }) as Occasion;

const member = (displayName: string, joined: Date, extra: Partial<ListMemberData> = {}): ListMemberData =>
  ({ displayName, joinedAt: joined, ...extra });

beforeAll(() => jest.useFakeTimers().setSystemTime(NOW));
afterAll(() => jest.useRealTimers());

describe('invites', () => {
  it('links to the site', () => {
    expect(listInviteUrl('ABCDEFGHJK')).toBe('https://redeemy.vercel.app/invite/ABCDEFGHJK');
  });
  it('lasts a week, and is replaced when less than two days are left', () => {
    const expiry = newInviteExpiry(NOW);
    expect(expiry.getTime() - NOW.getTime()).toBe(7 * DAY);
    expect(inviteStillGood(expiry, NOW)).toBe(true);
    expect(inviteStillGood(new Date(NOW.getTime() + 3 * DAY), NOW)).toBe(true);
    expect(inviteStillGood(new Date(NOW.getTime() + DAY), NOW)).toBe(false);
    expect(inviteStillGood(undefined, NOW)).toBe(false);
  });
  it('counts what is in the list by type', () => {
    expect(countByType([{ type: 'birthday' }, { type: 'birthday' }, { type: 'yahrzeit' }])).toEqual({ birthday: 2, yahrzeit: 1 });
  });
});

describe('members', () => {
  const members = {
    a: member('Yossi', new Date(2026, 0, 3)),
    admin: member('Rina', new Date(2026, 0, 1)),
    b: member('Avi', new Date(2026, 0, 2), { reminders: 'none' }),
  };
  it('shows the admin first, then by name', () => {
    expect(sortedMembers(members, 'admin').map((m) => m.userId)).toEqual(['admin', 'b', 'a']);
    expect(sortedMembers(members, 'admin')[0].isAdmin).toBe(true);
  });
  it('hands the list to whoever has been in it longest', () => {
    expect(nextAdmin(members, 'admin')).toBe('b');
    expect(nextAdmin({ admin: members.admin }, 'admin')).toBeNull();
  });
  it('reminds as usual unless the member chose otherwise', () => {
    expect(reminderLevelOf(members, 'b')).toBe('none');
    expect(reminderLevelOf(members, 'a')).toBe('all');
    expect(reminderLevelOf(undefined, 'a')).toBe('all');
  });
});

describe('duplicates after joining', () => {
  const shared = occasion({ id: 's', listId: 'L', userId: 'cousin', name: 'Yosef Cohen' });
  it('finds the same type on the same day, whatever the name', () => {
    const mine = occasion({ id: 'm', name: 'Dad' });
    expect(findDuplicates([shared], [mine])).toEqual([{ mine, shared }]);
  });
  it('ignores another type, another day, and what is already in a list', () => {
    expect(findDuplicates([shared], [
      occasion({ id: 'm1', type: 'anniversary', name: 'Dad' }),
      occasion({ id: 'm2', eventDate: new Date(1990, 2, 6), name: 'Dad' }),
      occasion({ id: 'm3', listId: 'other', name: 'Dad' }),
    ])).toEqual([]);
  });
  it('pairs a similar name, not just anybody born that day', () => {
    const grandma = occasion({ id: 'g', listId: 'L', userId: 'cousin', name: 'סבתא רחל' });
    const mine = occasion({ id: 'm', name: 'רחל' });
    expect(findDuplicates([shared, grandma], [mine])).toEqual([{ mine, shared: grandma }]);
    expect(findDuplicates([shared], [occasion({ id: 'friend', name: 'Dana Levi' })])).toEqual([]);
  });
  it('never offers what is shared with the household', () => {
    expect(findDuplicates([shared], [occasion({ id: 'h', name: 'Dad', familyId: 'home' })])).toEqual([]);
  });
});

describe('knowing everything the lists hold', () => {
  const list = { id: 'L' } as never;
  it('waits for the lists, then for each list\'s occasions', () => {
    expect(listsSettled({ lists: [], loaded: false, failed: false, answered: {} })).toBe(false);
    expect(listsSettled({ lists: [], loaded: true, failed: false, answered: {} })).toBe(true);
    expect(listsSettled({ lists: [list], loaded: true, failed: false, answered: {} })).toBe(false);
    expect(listsSettled({ lists: [list], loaded: true, failed: false, answered: { L: true } })).toBe(true);
  });
  it('does not hold everything else back when the lists cannot load', () => {
    expect(listsSettled({ lists: [], loaded: false, failed: true, answered: {} })).toBe(true);
  });
});

describe('members written by other devices', () => {
  it('reads an entry with no name without breaking', () => {
    const odd = { x: { inviteCode: 'C' } as unknown as ListMemberData, admin: member('Rina', new Date(2026, 0, 1)) };
    expect(sortedMembers(odd, 'admin').map((m) => m.displayName)).toEqual(['Rina', '']);
  });
});

describe('names that only make sense to the writer', () => {
  it.each([
    ['אמא', 'אמא'],
    ['יום הולדת לאבא', 'לאבא'],
    ['סבתא רחל', 'סבתא'],
    ['Mom', 'mom'],
  ])('%s', (name, word) => {
    expect(relativeWordIn(name)).toBe(word);
  });
  it.each(['אבי כהן', 'בני', 'דוד לוי', 'רחל כהן', 'Dana'])('not %s', (name) => {
    expect(relativeWordIn(name)).toBeNull();
  });
});

describe('the occasions store', () => {
  beforeEach(() => useOccasionsStore.getState().clear());

  it('merges one\'s own occasions with each list\'s, once each', () => {
    const store = useOccasionsStore.getState();
    store.setOccasions([occasion({ id: 'a' })]);
    store.setOccasions([occasion({ id: 'b', listId: 'L' }), occasion({ id: 'a' })], 'list:L');
    expect(useOccasionsStore.getState().occasions.map((o) => o.id).sort()).toEqual(['a', 'b']);
  });
  it('drops a list\'s occasions when its listener stops', () => {
    const store = useOccasionsStore.getState();
    store.setOccasions([occasion({ id: 'a' })], OWN_SOURCE);
    store.setOccasions([occasion({ id: 'b', listId: 'L' })], 'list:L');
    store.removeSource('list:L');
    expect(useOccasionsStore.getState().occasions.map((o) => o.id)).toEqual(['a']);
  });
  it('updates and removes an occasion wherever it is', () => {
    const store = useOccasionsStore.getState();
    store.setOccasions([occasion({ id: 'b', listId: 'L' })], 'list:L');
    store.updateOccasion('b', { name: 'Ruth' });
    expect(useOccasionsStore.getState().occasions[0].name).toBe('Ruth');
    store.removeOccasion('b');
    expect(useOccasionsStore.getState().occasions).toEqual([]);
  });
});
