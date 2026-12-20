import { deleteImages, removedImages, uploadFormPhotos, type FormPhoto } from '@/lib/imageUpload';

const mockUploaded: string[] = [];
const mockDeleted: string[] = [];
let mockFailOn = '';
jest.mock('@/lib/firebase', () => ({ auth: { currentUser: { getIdToken: async () => 'token' } }, storage: { app: { options: { storageBucket: 'b' } } } }));
jest.mock('@/lib/eventLog', () => ({ logEvent: jest.fn() }));
jest.mock('expo-crypto', () => { let n = 0; return { randomUUID: () => `uuid${++n}` }; });
jest.mock('react-native-image-picker', () => ({}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: async (uri: string) => ({ uri, width: 10, height: 10 }) }));
jest.mock('expo-file-system/legacy', () => ({
  FileSystemUploadType: { BINARY_CONTENT: 0 },
  uploadAsync: async (url: string, uri: string) => {
    if (mockFailOn && uri.includes(mockFailOn)) return { status: 500, body: 'fail' };
    mockUploaded.push(decodeURIComponent(url.split('name=')[1]));
    return { status: 200, body: '' };
  },
}));
jest.mock('firebase/storage', () => ({
  ref: (_s: unknown, path: string) => path,
  getDownloadURL: async (path: string) => `https://files/${path}`,
  deleteObject: async (path: string) => void mockDeleted.push(path),
  listAll: async () => ({ items: [] }),
}));

const stored = (n: number): FormPhoto => ({ type: 'existing', image: { url: `u${n}`, thumbnailUrl: `t${n}` } });
beforeEach(() => { mockUploaded.length = 0; mockDeleted.length = 0; mockFailOn = ''; });

it('never reuses the file name of another photo of the same item', async () => {
  const first = await uploadFormPhotos([{ type: 'local', uri: 'a' }, { type: 'local', uri: 'b' }], 'documents', 'd1');
  const kept: FormPhoto = { type: 'existing', image: first[1] };
  const second = await uploadFormPhotos([kept, { type: 'local', uri: 'c' }], 'documents', 'd1');
  expect(second[0]).toBe(first[1]);
  expect(new Set(mockUploaded).size).toBe(mockUploaded.length);
});
it('lists only the photos that were removed from the form', () => {
  const before = [{ url: 'u1', thumbnailUrl: 't1' }, { url: 'u2', thumbnailUrl: 't2' }];
  expect(removedImages(before, [stored(2), { type: 'local', uri: 'x' }])).toEqual([before[0]]);
});
it('cleans up finished uploads, but not stored photos, when one fails', async () => {
  mockFailOn = 'bad';
  await expect(uploadFormPhotos([stored(1), { type: 'local', uri: 'good' }, { type: 'local', uri: 'bad' }], 'credits', 'c1')).rejects.toThrow();
  await new Promise<void>((done) => setImmediate(() => done()));
  expect(mockDeleted.length).toBe(2);
  expect(mockDeleted).not.toContain('u1');
});
it('ignores files that are already gone', async () => {
  await expect(deleteImages([{ url: 'u1', thumbnailUrl: 'u1' }])).resolves.toBeUndefined();
  expect(mockDeleted).toEqual(['u1']);
});
