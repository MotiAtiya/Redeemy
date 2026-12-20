/* eslint-disable @typescript-eslint/no-explicit-any */
// The browser versions of googleAuth, offlineCache and push
const mockPopup = { signIn: jest.fn(), reauth: jest.fn() };
const mockCache = { terminate: jest.fn(), clear: jest.fn() };

jest.mock('firebase/auth', () => ({
  GoogleAuthProvider: class { setCustomParameters() {} },
  signInWithPopup: (...a: any[]) => mockPopup.signIn(...a),
  reauthenticateWithPopup: (...a: any[]) => mockPopup.reauth(...a),
}));
jest.mock('firebase/firestore', () => ({
  terminate: () => mockCache.terminate(),
  clearIndexedDbPersistence: () => mockCache.clear(),
}));
jest.mock('@/lib/firebase', () => ({ auth: {}, db: {} }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('expo-crypto', () => ({}));

import { googleReauthenticate, googleSignIn } from '@/lib/googleAuth.web';
import { clearOfflineCache, markOfflineCacheInUse } from '@/lib/offlineCache.web';
import { enablePush } from '@/lib/push.web';

const error = (code: string) => Object.assign(new Error(code), { code });
const user: any = { uid: 'u' };

beforeEach(() => jest.resetAllMocks());

describe('Google popup', () => {
  test.each(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])(
    '%s counts as cancelled, never as confirmed', async (code) => {
      mockPopup.signIn.mockRejectedValue(error(code));
      mockPopup.reauth.mockRejectedValue(error(code));
      expect(await googleSignIn()).toBeNull();
      expect(await googleReauthenticate(user)).toBe(false);
    });

  test('other errors are reported', async () => {
    mockPopup.signIn.mockRejectedValue(error('auth/popup-blocked'));
    mockPopup.reauth.mockRejectedValue(error('auth/user-mismatch'));
    await expect(googleSignIn()).rejects.toMatchObject({ code: 'auth/popup-blocked' });
    await expect(googleReauthenticate(user)).rejects.toMatchObject({ code: 'auth/user-mismatch' });
  });

  test('success, with the popup opened directly by the click', async () => {
    mockPopup.signIn.mockResolvedValue({ user });
    mockPopup.reauth.mockResolvedValue({ user });
    const signingIn = googleSignIn();
    const confirming = googleReauthenticate(user);
    expect(mockPopup.signIn).toHaveBeenCalledTimes(1); // before any await
    expect(mockPopup.reauth).toHaveBeenCalledTimes(1);
    expect(await signingIn).toEqual({ user });
    expect(await confirming).toBe(true);
  });
});

describe('offline cache', () => {
  const storage = new Map<string, string>();
  const replace = jest.fn();
  const originalWindow = (globalThis as any).window;
  beforeEach(() => {
    storage.clear();
    (globalThis as any).window = {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => storage.set(k, v),
        removeItem: (k: string) => storage.delete(k),
      },
      location: { replace },
    };
  });
  afterAll(() => { (globalThis as any).window = originalWindow; });

  test('sign-out shuts Firestore down, clears the cache, then reloads', async () => {
    const order: string[] = [];
    mockCache.terminate.mockImplementation(async () => { order.push('terminate'); });
    mockCache.clear.mockImplementation(async () => { order.push('clear'); });
    replace.mockImplementation(() => { order.push('reload'); });
    markOfflineCacheInUse();
    await clearOfflineCache({ hadSession: true });
    expect(order).toEqual(['terminate', 'clear', 'reload']);
    expect(storage.size).toBe(0);
  });

  test('a cleanup that failed still reloads, and is retried at the next start', async () => {
    mockCache.terminate.mockResolvedValue(undefined);
    mockCache.clear.mockRejectedValueOnce(error('failed-precondition'));
    markOfflineCacheInUse();
    await clearOfflineCache({ hadSession: true });
    expect(replace).toHaveBeenCalledTimes(1);

    mockCache.clear.mockResolvedValueOnce(undefined);
    await clearOfflineCache({ hadSession: false });
    expect(mockCache.clear).toHaveBeenCalledTimes(2);
    expect(storage.size).toBe(0);
    expect(replace).toHaveBeenCalledTimes(1); // no reload at startup
  });

  test('starting signed out with nothing left over does nothing', async () => {
    await clearOfflineCache({ hadSession: false });
    expect(mockCache.clear).not.toHaveBeenCalled();
    expect(mockCache.terminate).not.toHaveBeenCalled();
  });
});

describe('turning reminders on', () => {
  const key = { webPushPublicKey: 'AAAA' };
  const globals = globalThis as any;
  const original = { window: globals.window, navigator: globals.navigator, Notification: globals.Notification };
  const setGlobal = (name: string, value: unknown) => Object.defineProperty(globals, name, { value, configurable: true, writable: true });
  const browser = (userAgent: string, extra: object, nav: object = {}) => {
    setGlobal('navigator', { userAgent, platform: '', maxTouchPoints: 0, ...nav });
    setGlobal('window', { matchMedia: () => ({ matches: false }), ...extra });
  };
  beforeEach(() => { jest.requireMock('expo-constants').default.expoConfig.extra = key; });
  afterAll(() => Object.entries(original).forEach(([name, value]) => setGlobal(name, value)));

  test('an iPhone browser tab, which has no Notification, is told to install', async () => {
    browser('iPhone', {});
    setGlobal('Notification', undefined);
    expect(await enablePush('u', 'he', {} as any)).toBe('needs-install');
  });

  test('the browser is asked straight from the tap', async () => {
    const requestPermission = jest.fn(async () => 'denied');
    const Notification = { permission: 'denied', requestPermission };
    browser('Chrome', { PushManager: {}, Notification }, { serviceWorker: {} });
    setGlobal('Notification', Notification);
    const asking = enablePush('u', 'he', {} as any);
    expect(requestPermission).toHaveBeenCalledTimes(1); // before any await
    expect(await asking).toBe('denied');
  });
});
