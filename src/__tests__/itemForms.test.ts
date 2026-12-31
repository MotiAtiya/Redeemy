import { Alert } from 'react-native';
import { initialExpiry, isExpiryAnswered, matchingMonths } from '@/lib/expiryAnswer';
import { deleteFiles, updateStoredNames, uploadFormFiles } from '@/lib/fileUpload';
import { deleteImages, uploadFormPhotos, type DocumentImage } from '@/lib/imageUpload';
import { saveItem } from '@/lib/saveItem';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

jest.mock('@/lib/i18n', () => ({ __esModule: true, default: { t: (key: string) => key } }));
jest.mock('@/lib/imageUpload', () => ({
  deleteImages: jest.fn(),
  uploadFormPhotos: jest.fn(),
  removedImages: (before: { url: string }[], photos: { type: string; image?: { url: string } }[]) =>
    before.filter((image) => !photos.some((photo) => photo.image?.url === image.url)),
}));
jest.mock('@/lib/fileUpload', () => ({
  deleteFiles: jest.fn(),
  uploadFormFiles: jest.fn(),
  updateStoredNames: jest.fn(),
  renamedFiles: (before: { url: string; name: string }[], files: { file?: { url: string; name: string } }[]) =>
    files.flatMap(({ file }) => (file && before.some((b) => b.url === file.url && b.name !== file.name) ? [file] : [])),
  removedFiles: (before: { url: string }[], files: { type: string; file?: { url: string } }[]) =>
    before.filter((file) => !files.some((f) => f.file?.url === file.url)),
}));
jest.mock('@/stores/authStore', () => ({ useAuthStore: { getState: jest.fn() } }));
jest.mock('@/stores/settingsStore', () => ({ useSettingsStore: { getState: jest.fn() } }));

describe('the answer to "until when is it valid?"', () => {
  const day = (year: number, month: number, date: number) => new Date(year, month - 1, date);
  beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 5, 15, 10) }));
  afterEach(() => jest.useRealTimers());

  it('suggests nothing for a new item', () => {
    expect(initialExpiry(undefined)).toEqual({ date: null, noExpiry: false });
    expect(isExpiryAnswered({ date: null, noExpiry: false })).toBe(false);
  });

  it('asks again for a date that passed, unless it may stay', () => {
    const stored = { date: day(2026, 6, 14), noExpiry: false };
    expect(initialExpiry(stored).date).toBeNull();
    expect(initialExpiry(stored, { keepPast: true }).date).toEqual(stored.date);
    expect(isExpiryAnswered({ date: stored.date, noExpiry: false })).toBe(false);
    expect(isExpiryAnswered({ date: stored.date, noExpiry: false }, stored.date)).toBe(true);
  });

  it('accepts today, a coming date, and "no expiry"', () => {
    expect(isExpiryAnswered({ date: day(2026, 6, 15), noExpiry: false })).toBe(true);
    expect(isExpiryAnswered({ date: null, noExpiry: true })).toBe(true);
  });

  it('marks the quick choice that stands for the date', () => {
    expect(matchingMonths(day(2027, 6, 15), [6, 12, 24])).toBe(12);
    expect(matchingMonths(day(2027, 6, 16), [6, 12, 24])).toBeNull();
    expect(matchingMonths(null, [6])).toBeNull();
  });
});

describe('saving a form', () => {
  interface Item { id: string; userId: string; name: string; note?: string; createdAt: Date; updatedAt: Date }
  const stored: Item = { id: 'a', userId: 'owner', name: 'Old', note: 'n', createdAt: new Date(1), updatedAt: new Date(1) };
  const kept: DocumentImage = { url: 'kept', thumbnailUrl: 'kept-t' };
  const gone: DocumentImage = { url: 'gone', thumbnailUrl: 'gone-t' };
  const store = { add: jest.fn(), update: jest.fn(), remove: jest.fn() };
  const create = jest.fn();
  const update = jest.fn();
  type Options = Parameters<typeof saveItem<Item>>[0];
  const save = (existing: Item | undefined, photos?: Options['photos'], files?: Options['files']) =>
    saveItem<Item>({ existing, details: { name: 'New', note: undefined }, photos, files, store, create, update });
  const pdf = { url: 'pdf', name: 'חוזה.pdf', size: 1000, pages: 2, thumbnailUrl: 'pdf-t' };
  const oldPdf = { url: 'old-pdf', name: 'old.pdf', size: 10 };
  const picked = { type: 'local' as const, uri: 'blob:x', name: 'חוזה.pdf', size: 1000, pages: 2, encrypted: false };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useAuthStore.getState).mockReturnValue({ currentUser: { uid: 'me', displayName: 'Noa' } } as never);
    jest.mocked(useSettingsStore.getState).mockReturnValue({ familyId: null } as never);
    create.mockResolvedValue('new-id');
    update.mockResolvedValue(undefined);
    jest.mocked(uploadFormPhotos).mockResolvedValue([kept]);
    jest.mocked(uploadFormFiles).mockResolvedValue([pdf]);
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  it('an edit writes cleared fields, and leaves the owner and the photos alone', async () => {
    await save(stored, { folder: 'credits', before: [kept], items: [{ type: 'existing', image: kept }] });
    expect(update).toHaveBeenCalledWith('a', { name: 'New', note: undefined });
    expect(uploadFormPhotos).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('a removed photo is deleted only after the edit was saved', async () => {
    const photos = { folder: 'credits' as const, before: [kept, gone], items: [{ type: 'existing' as const, image: kept }] };
    update.mockRejectedValueOnce(new Error('offline'));
    await expect(save(stored, photos)).rejects.toThrow('offline');
    expect(deleteImages).not.toHaveBeenCalled();
    expect(store.update).toHaveBeenLastCalledWith('a', stored); // put back
    await save(stored, photos);
    expect(update).toHaveBeenLastCalledWith('a', { name: 'New', note: undefined, images: [kept] });
    expect(deleteImages).toHaveBeenCalledWith([gone]);
  });

  it('a new item belongs to whoever adds it, and to their family', async () => {
    await save(undefined);
    expect(create).toHaveBeenLastCalledWith({ userId: 'me', name: 'New', note: undefined });
    jest.mocked(useSettingsStore.getState).mockReturnValue({ familyId: 'f' } as never);
    await save(undefined);
    expect(create.mock.lastCall[0]).toMatchObject({ userId: 'me', familyId: 'f', createdBy: 'me', createdByName: 'Noa' });
  });

  it('the temporary copy of a new item goes away, saved or not', async () => {
    create.mockRejectedValueOnce(new Error('denied'));
    await expect(save(undefined)).rejects.toThrow('denied');
    const { id } = store.add.mock.lastCall[0];
    expect(id).toMatch(/^temp-/);
    expect(store.remove).toHaveBeenCalledWith(id);
  });

  it('a failed photo upload does not lose a new item', async () => {
    jest.mocked(uploadFormPhotos).mockRejectedValueOnce(new Error('upload'));
    await save(undefined, { folder: 'credits', before: [], items: [{ type: 'local', uri: 'file:///x' }] });
    expect(create).toHaveBeenCalledTimes(1);
    expect(Alert.alert).toHaveBeenCalledWith('common.error', 'common.photoUploadFailed');
  });

  it('an edit uploads new PDFs, and deletes removed ones only after it was saved', async () => {
    await save(stored, undefined, { before: [oldPdf], items: [picked] });
    expect(uploadFormFiles).toHaveBeenCalledWith([picked], 'a');
    expect(update).toHaveBeenLastCalledWith('a', { name: 'New', note: undefined, files: [pdf] });
    expect(deleteFiles).toHaveBeenCalledWith([oldPdf]);
  });

  it('an edit that only renames a stored PDF saves the new name', async () => {
    const renamed = { ...oldPdf, name: 'פוליסה.pdf' };
    jest.mocked(uploadFormFiles).mockResolvedValueOnce([renamed]);
    await save(stored, undefined, { before: [oldPdf], items: [{ type: 'existing', file: renamed }] });
    expect(update).toHaveBeenLastCalledWith('a', { name: 'New', note: undefined, files: [renamed] });
    expect(updateStoredNames).toHaveBeenCalledWith([renamed]);
    expect(deleteFiles).toHaveBeenCalledWith([]);
  });

  it('removing the last PDF removes the field', async () => {
    jest.mocked(uploadFormFiles).mockResolvedValueOnce([]);
    await save(stored, undefined, { before: [oldPdf], items: [] });
    expect(update).toHaveBeenLastCalledWith('a', { name: 'New', note: undefined, files: undefined });
  });

  it('an edit whose PDF fails takes back the photos it uploaded, and saves nothing', async () => {
    jest.mocked(uploadFormPhotos).mockResolvedValueOnce([kept, gone]);
    jest.mocked(uploadFormFiles).mockRejectedValueOnce(new Error('upload'));
    const photos = { folder: 'documents' as const, before: [kept], items: [{ type: 'existing' as const, image: kept }, { type: 'local' as const, uri: 'file:///y' }] };
    await expect(save(stored, photos, { before: [], items: [picked] })).rejects.toThrow('upload');
    expect(update).not.toHaveBeenCalled();
    expect(deleteImages).toHaveBeenCalledWith([gone]);
  });

  it('a new item with a failed PDF keeps its photos, and says what failed', async () => {
    jest.mocked(uploadFormFiles).mockRejectedValueOnce(new Error('upload'));
    await save(undefined, { folder: 'documents', before: [], items: [{ type: 'local', uri: 'file:///x' }] }, { before: [], items: [picked] });
    expect(update).toHaveBeenCalledWith('new-id', { images: [kept] }, { silent: true });
    expect(Alert.alert).toHaveBeenCalledWith('common.error', 'files.uploadFailed');
  });

  it('a new item stores its photos and PDFs in one write', async () => {
    await save(undefined, { folder: 'documents', before: [], items: [{ type: 'local', uri: 'file:///x' }] }, { before: [], items: [picked] });
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith('new-id', { images: [kept], files: [pdf] }, { silent: true });
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});
