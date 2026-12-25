/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';
import { Alert, Share } from 'react-native';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { fake, firestoreError } from '@/testUtils/fakeFirestore';

const mockAuth: any = { currentUser: null };
let mockAuthCallback: (user: any) => Promise<void>;
const mockReauthenticate = jest.fn();
const mockDeleteAccount = jest.fn();
const mockSignOut = jest.fn();

jest.mock('firebase/firestore', () => require('@/testUtils/fakeFirestore').firestoreMock);
jest.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: any, callback: any) => { mockAuthCallback = callback; return () => {}; },
}));
jest.mock('firebase/storage', () => ({ ref: jest.fn(), listAll: async () => ({ items: [] }), deleteObject: jest.fn() }));
jest.mock('@/lib/firebase', () => ({ get auth() { return mockAuth; }, db: {}, storage: {} }));
jest.mock('@/lib/i18n', () => ({ __esModule: true, default: { t: (key: string) => key, language: 'he' } }));
jest.mock('@/lib/auth', () => ({
  isEmailUser: () => false,
  reauthenticateForDeletion: () => mockReauthenticate(),
  deleteAccount: () => mockDeleteAccount(),
  signOut: () => mockSignOut(),
}));
jest.mock('@/lib/notifications', () => ({ cancelAllNotifications: async () => {} }));
jest.mock('@/lib/imageUpload', () => ({ deleteEntityImages: async () => {}, deleteCreditImages: async () => {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true, default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back() {}, replace() {}, push() {} }), useLocalSearchParams: () => ({}),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => {}) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@/components/redeemy/Avatar', () => ({ Avatar: () => null }));
jest.mock('expo-crypto', () => ({ getRandomValues: (a: Uint8Array) => a }));

import AccountScreen from '@/app/account';
import FamilyManageScreen from '@/app/family/[id]';
import { useAuthState } from '@/hooks/useAuthState';
import { useDocumentsListener } from '@/hooks/useDocumentsListener';
import { useFamilyIdRehydrate } from '@/hooks/useFamilyIdRehydrate';
import { useFamilyListener } from '@/hooks/useFamilyListener';
import { useFamilyMigration } from '@/hooks/useFamilyMigration';
import {
  createFamily, findFamilyId, generateInviteCode, joinFamily, leaveFamily, removeMember,
} from '@/lib/firestoreFamilies';
import { useAuthStore } from '@/stores/authStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useFamilyStore } from '@/stores/familyStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useToastStore } from '@/stores/toastStore';
import { useUIStore } from '@/stores/uiStore';
import { AuthStatus } from '@/types/userTypes';
import { Timestamp } from 'firebase/firestore';

/** The same hooks as AuthGate in _layout.tsx */
function Gate() {
  useAuthState();
  useFamilyIdRehydrate();
  const familyId = useSettingsStore((s) => s.familyId);
  useFamilyListener(familyId);
  const uid = useAuthStore((s) => s.currentUser?.uid ?? null);
  useDocumentsListener(uid, familyId);
  useFamilyMigration();
  return null;
}

const step = (run: () => unknown) => act(async () => {
  await run();
  for (let i = 0; i < 60; i++) await Promise.resolve();
});
const signIn = (uid: string | null) => step(() => {
  fake.currentUid = uid;
  mockAuth.currentUser = uid && { uid };
  return mockAuthCallback(mockAuth.currentUser);
});
const member = (name: string) => ({ displayName: name, joinedAt: Timestamp.now() });
const family = (admin: string, ...others: string[]) => ({
  name: 'F', adminId: admin, maxMembers: 6, inviteCode: 'LIVECODE22', inviteCodeExpiresAt: Timestamp.now(),
  members: Object.fromEntries([admin, ...others].map((uid) => [uid, member(uid)])),
});
const savedFamilyId = () => useSettingsStore.getState().familyId;

let alert: jest.SpyInstance;
/** Presses the confirm button of the last Alert */
const confirm = () => step(() => alert.mock.calls.at(-1)![2].at(-1).onPress());

beforeEach(() => {
  jest.clearAllMocks();
  fake.reset();
  mockAuth.currentUser = null;
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  useSettingsStore.setState({ familyId: null, hasOnboarded: false });
  useAuthStore.setState({ currentUser: null, authStatus: AuthStatus.LOADING });
  useDocumentsStore.setState({ documents: [] });
  useFamilyStore.getState().setFamily(null);
  useUIStore.setState({ offlineMode: false });
  useToastStore.getState().clear();
});
afterEach(() => { cleanup(); alert.mockRestore(); });

// ---------------------------------------------------------------------------

describe('signing in and out', () => {
  test('a session revoked elsewhere leaves nothing for the next user', async () => {
    fake.data = {
      'families/F': family('a'), 'users/a': { familyId: 'F' }, 'users/b': {},
      'documents/da': { userId: 'a', familyId: 'F' }, 'documents/db': { userId: 'b' },
    };
    render(<Gate />);
    await signIn('a');
    await step(() => { fake.emit('families/F'); fake.emit('documents'); });
    expect(useDocumentsStore.getState().documents).toHaveLength(1);

    await signIn(null);
    expect(savedFamilyId()).toBeNull();
    expect(useDocumentsStore.getState().documents).toEqual([]);
    expect(fake.listeners.filter((l) => l.live)).toEqual([]);

    await signIn('b');
    expect(savedFamilyId()).toBeNull();
    expect(fake.data['documents/db']).toEqual({ userId: 'b' });
  });

  test('switching users directly clears the first one too', async () => {
    fake.data = { 'families/F': family('a'), 'users/a': { familyId: 'F' }, 'users/b': {} };
    render(<Gate />);
    await signIn('a');
    expect(savedFamilyId()).toBe('F');
    await signIn('b');
    expect(savedFamilyId()).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({ currentUser: { uid: 'b' }, authStatus: AuthStatus.AUTHENTICATED });
  });

  test('a slow answer about the previous user is ignored', async () => {
    const firestore = jest.requireMock('firebase/firestore');
    const { getDoc } = firestore;
    let answerForA!: () => void;
    firestore.getDoc = (ref: any) => ref.path === 'users/a'
      ? new Promise((resolve) => { answerForA = () => resolve(getDoc(ref)); })
      : getDoc(ref);
    fake.data = { 'users/b': { hasOnboarded: true } };
    render(<Gate />);
    await step(() => { void mockAuthCallback({ uid: 'a' }); });
    await signIn('b');
    await step(() => answerForA());
    firestore.getDoc = getDoc;
    expect(useAuthStore.getState().currentUser?.uid).toBe('b');
    expect(useSettingsStore.getState().hasOnboarded).toBe(true);
  });

  test('a returning user opens from the copy on the device, without waiting for the server', async () => {
    const firestore = jest.requireMock('firebase/firestore');
    const { getDoc, getDocFromCache } = firestore;
    firestore.getDocFromCache = getDoc;
    firestore.getDoc = () => new Promise(() => {});
    fake.data = { 'users/r': { hasOnboarded: true, displayName: 'Rina' } };
    render(<Gate />);
    await step(() => mockAuthCallback({ uid: 'r', displayName: null }));
    firestore.getDoc = getDoc;
    firestore.getDocFromCache = getDocFromCache;
    expect(useAuthStore.getState()).toMatchObject({ currentUser: { uid: 'r', displayName: 'Rina' }, authStatus: AuthStatus.AUTHENTICATED });
    expect(useSettingsStore.getState().hasOnboarded).toBe(true);
  });

  test('a copy on the device without onboarding still asks the server', async () => {
    const firestore = jest.requireMock('firebase/firestore');
    const { getDocFromCache } = firestore;
    firestore.getDocFromCache = async () => ({ exists: () => true, data: () => ({}) });
    fake.data = { 'users/s': { hasOnboarded: true } };
    render(<Gate />);
    await step(() => mockAuthCallback({ uid: 's' }));
    firestore.getDocFromCache = getDocFromCache;
    expect(useSettingsStore.getState().hasOnboarded).toBe(true);
  });

  test('a missing user document is created at sign-in', async () => {
    render(<Gate />);
    await step(() => mockAuthCallback({ uid: 'n', email: 'n@x.co', displayName: 'Noa', photoURL: null }));
    expect(fake.data['users/n']).toMatchObject({ uid: 'n', email: 'n@x.co', displayName: 'Noa' });
  });

  test('the sign-out button clears the data only once signed out', async () => {
    const mine = { id: 'd', userId: 'a' } as any;
    useAuthStore.setState({ currentUser: { uid: 'a' }, authStatus: AuthStatus.AUTHENTICATED });
    useDocumentsStore.setState({ documents: [mine] });
    mockSignOut.mockRejectedValueOnce(new Error());
    render(<><Gate /><AccountScreen /></>);
    fireEvent.press(screen.getAllByText('more.signOut.button')[0]);
    await confirm();
    expect(useDocumentsStore.getState().documents).toEqual([mine]);
  });
});

describe('family membership', () => {
  test('removed while the app was closed: items stay private', async () => {
    fake.data = {
      'families/F': family('admin'), 'users/u': { familyId: 'F' },
      'documents/new': { userId: 'u' }, 'documents/left': { userId: 'u', familyId: 'F', createdBy: 'u' },
    };
    useSettingsStore.setState({ familyId: 'F' });
    render(<Gate />);
    await signIn('u');
    await step(() => fake.listenersFor('families/F')[0].error(firestoreError('permission-denied')));
    expect(savedFamilyId()).toBeNull();
    expect(fake.data['documents/new']).toEqual({ userId: 'u' });
    expect(fake.data['documents/left']).not.toHaveProperty('familyId');
    expect(fake.data['users/u']).not.toHaveProperty('familyId');
    expect(fake.listenersFor('documents')[0].target.filters).toEqual([{ field: 'userId', op: '==', value: 'u' }]);
  });

  test('items are shared only after the server confirmed the membership', async () => {
    fake.data = { 'families/F': family('admin', 'u'), 'users/u': { familyId: 'F' }, 'documents/d': { userId: 'u' } };
    useSettingsStore.setState({ familyId: 'F' });
    render(<Gate />);
    await signIn('u');
    await step(() => fake.emit('families/F', { fromCache: true }));
    expect(fake.data['documents/d']).not.toHaveProperty('familyId');
    await step(() => fake.emit('families/F'));
    expect(fake.data['documents/d']).toMatchObject({ familyId: 'F', createdBy: 'u' });
  });

  test('an outdated cached snapshot does not count as a removal', async () => {
    fake.data = { 'families/F': family('admin'), 'users/u': {} };
    useSettingsStore.setState({ familyId: 'F' });
    render(<Gate />);
    await signIn('u');
    await step(() => fake.emit('families/F', { fromCache: true }));
    expect(savedFamilyId()).toBe('F');
  });

  test('the error every listener gets after sign-out is not a removal', async () => {
    fake.data = { 'families/F': family('u'), 'users/u': { familyId: 'F' } };
    useSettingsStore.setState({ familyId: 'F' });
    render(<Gate />);
    await signIn('u');
    mockAuth.currentUser = null;
    await step(() => fake.listenersFor('families/F')[0].error(firestoreError('permission-denied')));
    expect(fake.data['users/u'].familyId).toBe('F');
  });

  test('lookup: saved family, managed family, joined family, none', async () => {
    fake.data = { 'families/F': family('admin', 'u'), 'users/saved': { familyId: 'F' } };
    fake.data['families/F'].members.saved = member('saved');
    for (const [uid, expected] of [['saved', 'F'], ['admin', 'F'], ['u', 'F'], ['loner', null]] as const) {
      fake.currentUid = uid;
      expect(await findFamilyId(uid)).toBe(expected);
    }
    expect(fake.data['users/u'].familyId).toBe('F');
  });

  test('lookup: finishes an exit that was interrupted', async () => {
    fake.data = {
      'families/F': family('admin'), 'users/u': { familyId: 'F' }, 'documents/d': { userId: 'u', familyId: 'F' },
    };
    fake.currentUid = 'u';
    expect(await findFamilyId('u')).toBeNull();
    expect(fake.data['documents/d']).not.toHaveProperty('familyId');
    expect(fake.data['users/u']).not.toHaveProperty('familyId');
  });

  test('leaving: if it fails nothing changed, if it works the items come along', async () => {
    fake.data = {
      'families/F': family('admin', 'u'), 'users/u': { familyId: 'F' }, 'documents/d': { userId: 'u', familyId: 'F' },
    };
    fake.currentUid = 'u';
    fake.onWrite = () => firestoreError('unavailable');
    await expect(leaveFamily('F', 'u')).rejects.toMatchObject({ code: 'unavailable' });
    expect(fake.data['documents/d'].familyId).toBe('F');

    fake.onWrite = undefined;
    await leaveFamily('F', 'u');
    expect(Object.keys(fake.data['families/F'].members)).toEqual(['admin']);
    expect(fake.data['documents/d']).not.toHaveProperty('familyId');
    expect(fake.data['users/u']).not.toHaveProperty('familyId');
  });
});

describe('invites', () => {
  const user = { uid: 'u', displayName: 'Noa' };

  test('create, replace, and cancel when a member is removed or the admin leaves', async () => {
    fake.currentUid = 'u';
    const id = await createFamily('Levi', user);
    const first = fake.data[`families/${id}`].inviteCode;
    expect(fake.data[`invites/${first}`].familyId).toBe(id);
    expect(fake.data['users/u'].familyId).toBe(id);
    const hours = (fake.data[`invites/${first}`].expiresAt.toDate().getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeCloseTo(12, 1); // firestore.rules refuse a day or more

    jest.requireMock('expo-crypto').getRandomValues = (a: Uint8Array) => a.fill(7);
    const { code } = await generateInviteCode(id);
    expect(Object.keys(fake.data).filter((path) => path.startsWith('invites/'))).toEqual([`invites/${code}`]);

    fake.data[`families/${id}`].members.b = member('b');
    await removeMember(id, 'b');
    expect(Object.keys(fake.data[`families/${id}`].members)).toEqual(['u']);
    expect(fake.data[`families/${id}`].inviteCode).toBe('');
    expect(fake.data).not.toHaveProperty([`invites/${code}`]);

    await generateInviteCode(id);
    await leaveFamily(id, 'u');
    expect(fake.data).not.toHaveProperty([`families/${id}`]);
    expect(Object.keys(fake.data).filter((path) => path.startsWith('invites/'))).toEqual([]);
  });

  test('joining sends the code as proof and explains a refusal', async () => {
    const inMinutes = (n: number) => Timestamp.fromMillis(Date.now() + n * 60_000);
    fake.data = {
      'families/F': family('admin'),
      'invites/LIVECODE22': { familyId: 'F', expiresAt: inMinutes(5) },
      'invites/PASTCODE22': { familyId: 'F', expiresAt: inMinutes(-5) },
      'invites/GONECODE22': { familyId: 'gone', expiresAt: inMinutes(5) },
    };
    fake.currentUid = 'u';
    await expect(joinFamily('WRNGCODE22', user)).rejects.toBe('invalid-code');
    await expect(joinFamily('GONECODE22', user)).rejects.toBe('invalid-code');
    fake.onWrite = () => firestoreError('permission-denied');
    await expect(joinFamily('PASTCODE22', user)).rejects.toBe('expired-code');
    await expect(joinFamily('LIVECODE22', user)).rejects.toBe('family-full');
    fake.onWrite = () => firestoreError('unavailable');
    await expect(joinFamily('LIVECODE22', user)).rejects.toBe('network-error');

    fake.onWrite = undefined;
    expect(await joinFamily('livec-ode22', user)).toBe('F');
    expect(fake.data['families/F'].members.u).toMatchObject({ displayName: 'Noa', inviteCode: 'LIVECODE22' });
    expect(fake.data['users/u'].familyId).toBe('F');
  });
});

describe('family screen', () => {
  const open = async () => {
    fake.data = { 'families/F': family('u'), 'users/u': { familyId: 'F' } };
    fake.data['families/F'].inviteCodeExpiresAt = Timestamp.fromMillis(Date.now() + 3_600_000);
    render(<><Gate /><FamilyManageScreen /></>);
    await signIn('u');
    await step(() => fake.emit('families/F'));
  };

  test('without a family it says so instead of loading forever', async () => {
    render(<FamilyManageScreen />);
    expect(screen.getByText('family.notFound')).toBeTruthy();
    await step(() => useSettingsStore.setState({ familyId: 'F' }));
    expect(screen.queryByText('family.notFound')).toBeNull(); // now it is on its way
  });

  test('an invite that cannot be shared is copied, unless the user closed the share sheet', async () => {
    const { setStringAsync } = jest.requireMock('expo-clipboard');
    await open();
    const share = jest.spyOn(Share, 'share').mockRejectedValueOnce(Object.assign(new Error(), { name: 'AbortError' }));
    await step(() => fireEvent.press(screen.getByText('family.manageScreen.inviteSend')));
    expect(setStringAsync).not.toHaveBeenCalled();
    expect(useToastStore.getState().current).toBeNull();

    share.mockRejectedValueOnce(new Error('Share is not supported in this browser'));
    await step(() => fireEvent.press(screen.getByText('family.manageScreen.inviteSend')));
    expect(setStringAsync).toHaveBeenCalledTimes(1);
    expect(useToastStore.getState().current?.message).toBe('toasts.inviteMessageCopied');
    share.mockRestore();
  });
});

describe('deleting', () => {
  const startAs = async (uid: string) => {
    fake.data = {
      'families/F': family('u', 'b'), 'users/u': { familyId: 'F', uid: 'u', createdAt: 1 },
      'documents/mine': { userId: 'u', familyId: 'F', createdBy: 'u', createdByName: 'u' },
      'documents/theirs': { userId: 'b', familyId: 'F' },
    };
    render(<><Gate /><AccountScreen /></>);
    await signIn(uid);
    await step(() => { fake.emit('families/F'); fake.emit('documents'); });
  };
  const deleteAccount = async () => {
    fireEvent.press(screen.getByText('account.deleteAccount.button'));
    await confirm();
  };

  test('account: cancelling the identity check deletes nothing', async () => {
    await startAs('u');
    const before = { ...fake.data };
    mockReauthenticate.mockResolvedValue(false);
    await deleteAccount();
    expect(fake.data).toEqual(before);
    expect(mockDeleteAccount).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1); // only the question
  });

  test.each(['account.deleteAccount.button', 'more.deleteData.button'])('%s needs a connection', async (button) => {
    await startAs('u');
    const before = { ...fake.data };
    useUIStore.setState({ offlineMode: true });
    fireEvent.press(screen.getByText(button));
    expect(alert.mock.calls).toEqual([['offline.title', 'offline.cannotDelete']]);
    expect(fake.data).toEqual(before);
  });

  test('account: stops when leaving the family fails', async () => {
    await startAs('u');
    mockReauthenticate.mockResolvedValue(true);
    fake.onWrite = (op) => (op.includes('families/') ? firestoreError('unavailable') : undefined);
    await deleteAccount();
    expect(fake.data).toHaveProperty(['documents/mine']);
    expect(mockDeleteAccount).not.toHaveBeenCalled();
    expect(alert).toHaveBeenLastCalledWith('common.error', 'account.deleteAccount.leaveFamilyFailed');
  });

  test('account: leaves the family, then deletes only their own items', async () => {
    await startAs('u');
    await step(() => useSettingsStore.setState({ familyId: null })); // unknown to this device
    mockReauthenticate.mockResolvedValue(true);
    await deleteAccount();
    expect(fake.data['families/F']).toMatchObject({ adminId: 'b' });
    expect(Object.keys(fake.data['families/F'].members)).toEqual(['b']);
    expect(fake.data).not.toHaveProperty(['documents/mine']);
    expect(fake.data).toHaveProperty(['documents/theirs']);
    expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
  });

  test('all data: the user stays in the family and still sees relatives\' items', async () => {
    await startAs('u');
    fireEvent.press(screen.getByText('more.deleteData.button'));
    await confirm();
    expect(fake.data).not.toHaveProperty(['documents/mine']);
    expect(savedFamilyId()).toBe('F');
    expect(useFamilyStore.getState().family?.id).toBe('F');
    expect(useDocumentsStore.getState().documents.map((d) => d.id)).toEqual(['theirs']);
  });
});
