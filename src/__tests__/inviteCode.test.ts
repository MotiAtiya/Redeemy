const mockRandom = jest.fn();
jest.mock('expo-crypto', () => ({ getRandomValues: (a: Uint8Array) => mockRandom(a) }));

import {
  INVITE_CODE_LENGTH, formatInviteCode, generateInviteCodeValue, normalizeInviteCode,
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
