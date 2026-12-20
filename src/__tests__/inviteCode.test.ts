const mockRandom = jest.fn();
jest.mock('expo-crypto', () => ({ getRandomValues: (a: Uint8Array) => mockRandom(a) }));

import {
  INVITE_CODE_LENGTH, formatInviteCode, generateInviteCodeValue, inviteTimeLeft, normalizeInviteCode,
} from '@/lib/inviteCode';

test('codes come from the secure generator and fit what the rules accept', () => {
  const seen = new Set<string>();
  for (let start = 0; start < 256; start += INVITE_CODE_LENGTH) {
    mockRandom.mockImplementationOnce((a: Uint8Array) => a.map((_, i) => (start + i) % 256));
    const code = generateInviteCodeValue();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{10}$/); // same pattern as firestore.rules
    for (const char of code) seen.add(char);
  }
  expect(seen.size).toBe(32);
});

test('typed and pasted codes are cleaned up', () => {
  expect(normalizeInviteCode(' abcde-fgh23\n')).toBe('ABCDEFGH23');
  expect(normalizeInviteCode('ABCDE-FGH23-EXTRA')).toBe('ABCDEFGH23');
  expect(formatInviteCode('ABCDEFGH23')).toBe('ABCDE-FGH23');
  // While typing: deleting back over the dash must not get stuck on it
  expect(formatInviteCode(normalizeInviteCode('ABCDE-'))).toBe('ABCDE');
});

test.each([
  [12 * 3600, { hours: 12, minutes: 0 }],
  [12 * 3600 - 1, { hours: 12, minutes: 0 }],
  [3 * 3600 + 5 * 60, { hours: 3, minutes: 5 }],
  [59 * 60, { hours: 0, minutes: 59 }],
  [5, { hours: 0, minutes: 1 }], // never "0 minutes" while it still works
  [0, null],
  [-60, null],
])('%d seconds before the code expires', (seconds, expected) => {
  expect(inviteTimeLeft(new Date(seconds * 1000), 0)).toEqual(expected);
});
