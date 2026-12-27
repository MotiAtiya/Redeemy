import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { usePhotoPicker } from '@/hooks/usePhotoPicker';
import type { DocumentImage, FormPhoto } from '@/lib/imageUpload';

export const MAX_PHOTOS = 3;

/** The images of a stored item. Old records have a single one, in fields of its own. */
export function itemImages(item?: { images?: DocumentImage[]; imageUrl?: string; thumbnailUrl?: string }): DocumentImage[] {
  if (item?.images) return item.images;
  return item?.imageUrl ? [{ url: item.imageUrl, thumbnailUrl: item.thumbnailUrl ?? item.imageUrl }] : [];
}

/** The photos of an add / edit form. Render `cropOverlay` above the form. */
export function useFormPhotos(before: DocumentImage[]) {
  const { t } = useTranslation();
  const [items, setItems] = useState<FormPhoto[]>(() => before.map((image) => ({ type: 'existing', image })));
  const { fromCamera, fromGallery, fromFile, cropOverlay } = usePhotoPicker({
    maxPhotos: MAX_PHOTOS,
    currentCount: items.length,
    onAdd: (uri) => setItems((prev) => (prev.length < MAX_PHOTOS ? [...prev, { type: 'local', uri }] : prev)),
  });

  function add() {
    Alert.alert(t('common.choosePhotoSource'), undefined, [
      { text: t('common.takePhoto'), onPress: fromCamera },
      { text: t('common.chooseGallery'), onPress: fromGallery },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }

  return {
    before,
    items,
    add,
    /** A photo dragged onto the form or pasted. */
    addFile: fromFile,
    room: MAX_PHOTOS - items.length,
    remove: (index: number) => setItems((prev) => prev.filter((_, i) => i !== index)),
    cropOverlay,
  };
}

export type FormPhotos = ReturnType<typeof useFormPhotos>;
