import { act, renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useReminderPermission, useRemindersOn } from '@/hooks/useReminderPermission';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('expo-notifications', () => ({}));
jest.mock('@/lib/notifications', () => ({}));
jest.mock('@/lib/i18n', () => ({ __esModule: true, default: { language: 'he' } }));
let mockState = 'off';
jest.mock('@/lib/push', () => ({
  getPushState: async () => mockState,
  enablePush: async () => (mockState = 'on'),
}));
jest.mock('@/stores/authStore', () => ({
  useAuthStore: { getState: () => ({ currentUser: { uid: 'u1' } }) },
}));

const platform = Platform.OS;
beforeAll(() => { Platform.OS = 'web'; });
afterAll(() => { Platform.OS = platform; });

it('turning reminders on from the banner shows at once in the rest of the screen', async () => {
  const banner = await renderHook(() => useReminderPermission());
  const home = await renderHook(() => useRemindersOn());
  await act(async () => {});
  expect(banner.result.current.permission).toBe('ask');
  expect(home.result.current).toBe(false);

  await act(async () => { await banner.result.current.turnOn(); });
  expect(banner.result.current.permission).toBe('on');
  expect(home.result.current).toBe(true);
});
