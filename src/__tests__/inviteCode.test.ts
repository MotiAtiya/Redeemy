const mockRandom = jest.fn();
jest.mock('expo-crypto', () => ({ getRandomValues: (a: Uint8Array) => mockRandom(a) }));

import he from '@/locales/he.json';
import en from '@/locales/en.json';
import {
  INVITE_CODE_LENGTH, formatInviteCode, generateInviteCodeValue, inviteTimeLeft, normalizeInviteCode, readInviteCode,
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

describe('reading a pasted invitation', () => {
  const messages = [he, en].map((locale) =>
    locale.family.manageScreen.inviteMessage.replace('{{url}}', 'https://redeemy.vercel.app').replace('{{code}}', 'ABCDE-FGH23'));

  test.each(messages)('takes the code out of the whole message', (message) => {
    expect(readInviteCode(message)).toBe('ABCDEFGH23');
    // A one-line field drops the line breaks
    expect(readInviteCode(message.replace(/\n/g, ''))).toBe('ABCDEFGH23');
  });

  test('reads a code that is typed or pasted alone, whole or in part', () => {
    expect(readInviteCode(' abcde-fgh23 ')).toBe('ABCDEFGH23');
    expect(readInviteCode('ABCDEFGH23')).toBe('ABCDEFGH23');
    expect(readInviteCode('ABCDE-F')).toBe('ABCDEF');
    expect(readInviteCode('')).toBe('');
  });

  test('makes no code out of a text without one', () => {
    expect(readInviteCode('Join us on Redeemy, https://redeemy.vercel.app')).toBe('');
  });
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
