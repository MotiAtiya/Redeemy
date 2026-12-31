import { Alert } from 'react-native';
import i18n from '@/lib/i18n';
import { deleteFiles, removedFiles, renamedFiles, updateStoredNames, uploadFormFiles, type FormFile } from '@/lib/fileUpload';
import { deleteImages, removedImages, uploadFormPhotos, type DocumentImage, type FormPhoto } from '@/lib/imageUpload';
import type { DocumentFile } from '@/types/documentTypes';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

interface Item {
  id: string;
  userId: string;
  createdAt: unknown;
  updatedAt: unknown;
}

/** What a form decides. Who owns the item, and when it was added, are not part of it. */
export type ItemDetails<T extends Item> = Omit<T, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

interface Options<T extends Item> {
  /** The item as it was when the form opened; undefined when adding. */
  existing: T | undefined;
  /** Optional fields that were cleared must be undefined, so that an edit removes them. */
  details: ItemDetails<T>;
  photos?: { folder: 'credits' | 'warranties' | 'documents'; before: DocumentImage[]; items: FormPhoto[] };
  /** Attached PDFs (documents only). */
  files?: { before: DocumentFile[]; items: FormFile[] };
  store: {
    add: (item: T) => void;
    update: (id: string, changes: Partial<T>) => void;
    remove: (id: string) => void;
  };
  create: (data: Omit<T, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  update: (id: string, changes: Partial<T>, options?: { silent?: boolean }) => Promise<void>;
}

/** Saves a form: on screen first, then on the server. Puts everything back and throws if that fails. Returns the item's id. */
export async function saveItem<T extends Item>(options: Options<T>): Promise<string> {
  if (!options.existing) return saveNew(options);
  await saveChanges(options, options.existing);
  return options.existing.id;
}

/** Several items can be saved in the same millisecond (quick add). */
let lastTempId = 0;

async function saveChanges<T extends Item>({ details, photos, files, store, update }: Options<T>, existing: T) {
  const removed = photos ? removedImages(photos.before, photos.items) : [];
  const photosChanged = removed.length > 0 || !!photos?.items.some((photo) => photo.type === 'local');
  const removedPdfs = files ? removedFiles(files.before, files.items) : [];
  const renamedPdfs = files ? renamedFiles(files.before, files.items) : [];
  const filesChanged = removedPdfs.length > 0 || renamedPdfs.length > 0 || !!files?.items.some((file) => file.type === 'local');
  const [photoUpload, fileUpload] = await Promise.allSettled([
    photos && photosChanged ? uploadFormPhotos(photos.items, photos.folder, existing.id) : undefined,
    files && filesChanged ? uploadFormFiles(files.items, existing.id) : undefined,
  ]);
  if (photoUpload.status === 'rejected' || fileUpload.status === 'rejected') {
    // Take back what the other one uploaded: the item won't point to it
    if (photoUpload.status === 'fulfilled' && photoUpload.value && photos) {
      void deleteImages(removedImages(photoUpload.value, photos.items));
    }
    if (fileUpload.status === 'fulfilled' && fileUpload.value && files) {
      void deleteFiles(removedFiles(fileUpload.value, files.items));
    }
    throw photoUpload.status === 'rejected' ? photoUpload.reason : (fileUpload as PromiseRejectedResult).reason;
  }
  const images = photoUpload.value;
  const uploadedFiles = fileUpload.value;
  const changes = {
    ...details,
    ...(images ? { images } : {}),
    // An empty list is removed, so an item without PDFs looks like one that never had any
    ...(uploadedFiles ? { files: uploadedFiles.length ? uploadedFiles : undefined } : {}),
  } as unknown as Partial<T>;
  try {
    store.update(existing.id, changes);
    await update(existing.id, changes);
  } catch (error) {
    store.update(existing.id, existing);
    throw error;
  }
  void deleteImages(removed);
  void deleteFiles(removedPdfs);
  void updateStoredNames(renamedPdfs);
}

async function saveNew<T extends Item>({ details, photos, files, store, create, update }: Options<T>): Promise<string> {
  const { currentUser } = useAuthStore.getState();
  if (!currentUser) throw new Error('Not signed in');
  const { familyId } = useSettingsStore.getState();
  // An occasion in a shared list is shared there, and not with the family
  const listId = (details as { listId?: string }).listId;
  const creator = { createdBy: currentUser.uid, createdByName: currentUser.displayName ?? currentUser.email?.split('@')[0] ?? 'Member' };
  const data = {
    userId: currentUser.uid,
    ...details,
    ...(listId ? creator : familyId ? { familyId, ...creator } : {}),
  } as unknown as Omit<T, 'id' | 'createdAt' | 'updatedAt'>;

  const tempId = `temp-${Date.now()}-${++lastTempId}`;
  const now = new Date();
  store.add({ ...data, id: tempId, createdAt: now, updatedAt: now } as unknown as T);
  try {
    const id = await create(data);
    // The item already exists, so a failed upload must not look like a failed save
    const [images, uploadedFiles] = await Promise.allSettled([
      photos?.items.length ? uploadFormPhotos(photos.items, photos.folder, id) : Promise.resolve(undefined),
      files?.items.length ? uploadFormFiles(files.items, id) : Promise.resolve(undefined),
    ]);
    const attached = {
      ...(images.status === 'fulfilled' && images.value ? { images: images.value } : {}),
      ...(uploadedFiles.status === 'fulfilled' && uploadedFiles.value ? { files: uploadedFiles.value } : {}),
    };
    if (Object.keys(attached).length > 0) {
      try {
        await update(id, attached as unknown as Partial<T>, { silent: true });
      } catch {
        Alert.alert(i18n.t('common.error'), i18n.t('common.photoUploadFailed'));
        return id;
      }
    }
    if (images.status === 'rejected') Alert.alert(i18n.t('common.error'), i18n.t('common.photoUploadFailed'));
    else if (uploadedFiles.status === 'rejected') Alert.alert(i18n.t('common.error'), i18n.t('files.uploadFailed'));
    return id;
  } finally {
    store.remove(tempId);
  }
}
