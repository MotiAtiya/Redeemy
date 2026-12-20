import { Alert } from 'react-native';
import i18n from '@/lib/i18n';
import { deleteImages, removedImages, uploadFormPhotos, type DocumentImage, type FormPhoto } from '@/lib/imageUpload';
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
  store: {
    add: (item: T) => void;
    update: (id: string, changes: Partial<T>) => void;
    remove: (id: string) => void;
  };
  create: (data: Omit<T, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  update: (id: string, changes: Partial<T>, options?: { silent?: boolean }) => Promise<void>;
}

/** Saves a form: on screen first, then on the server. Puts everything back and throws if that fails. */
export async function saveItem<T extends Item>(options: Options<T>): Promise<void> {
  await (options.existing ? saveChanges(options, options.existing) : saveNew(options));
}

async function saveChanges<T extends Item>({ details, photos, store, update }: Options<T>, existing: T) {
  const removed = photos ? removedImages(photos.before, photos.items) : [];
  const photosChanged = removed.length > 0 || !!photos?.items.some((photo) => photo.type === 'local');
  const changes = {
    ...details,
    ...(photos && photosChanged ? { images: await uploadFormPhotos(photos.items, photos.folder, existing.id) } : {}),
  } as unknown as Partial<T>;
  try {
    store.update(existing.id, changes);
    await update(existing.id, changes);
  } catch (error) {
    store.update(existing.id, existing);
    throw error;
  }
  void deleteImages(removed);
}

async function saveNew<T extends Item>({ details, photos, store, create, update }: Options<T>) {
  const { currentUser } = useAuthStore.getState();
  if (!currentUser) throw new Error('Not signed in');
  const { familyId } = useSettingsStore.getState();
  const data = {
    userId: currentUser.uid,
    ...details,
    ...(familyId
      ? { familyId, createdBy: currentUser.uid, createdByName: currentUser.displayName ?? currentUser.email?.split('@')[0] ?? 'Member' }
      : {}),
  } as unknown as Omit<T, 'id' | 'createdAt' | 'updatedAt'>;

  const tempId = `temp-${Date.now()}`;
  const now = new Date();
  store.add({ ...data, id: tempId, createdAt: now, updatedAt: now } as unknown as T);
  try {
    const id = await create(data);
    if (photos?.items.length) {
      // The item already exists, so a failed upload must not look like a failed save
      try {
        const images = await uploadFormPhotos(photos.items, photos.folder, id);
        await update(id, { images } as unknown as Partial<T>, { silent: true });
      } catch {
        Alert.alert(i18n.t('common.error'), i18n.t('common.photoUploadFailed'));
      }
    }
  } finally {
    store.remove(tempId);
  }
}
