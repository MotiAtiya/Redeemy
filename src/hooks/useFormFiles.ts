import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MAX_FILES, type FormFile } from '@/lib/fileUpload';
import { canPickPdf, pickPdf } from '@/lib/pickPdf';
import type { DocumentFile } from '@/types/documentTypes';

/** The PDFs of an add / edit form. */
export function useFormFiles(before: DocumentFile[]) {
  const { t } = useTranslation();
  const [items, setItems] = useState<FormFile[]>(() => before.map((file) => ({ type: 'existing', file })));
  const [reading, setReading] = useState(false);

  async function add() {
    const room = MAX_FILES - items.length;
    if (room <= 0) return;
    setReading(true);
    try {
      const result = await pickPdf(room);
      if (!result) return;
      setItems((prev) => [...prev, ...result.files].slice(0, MAX_FILES));
      if (result.errors.length > 0) {
        Alert.alert(t('files.cannotAdd'), t(result.errors.includes('tooLarge') ? 'files.tooLarge' : 'files.notPdf'));
      }
    } finally {
      setReading(false);
    }
  }

  function remove(index: number) {
    setItems((prev) => {
      const removed = prev[index];
      if (removed?.type === 'local' && typeof URL !== 'undefined' && removed.uri.startsWith('blob:')) {
        URL.revokeObjectURL(removed.uri);
        if (removed.thumbnailUri) URL.revokeObjectURL(removed.thumbnailUri);
      }
      return prev.filter((_, i) => i !== index);
    });
  }

  return { before, items, add, remove, reading, canAdd: canPickPdf && items.length < MAX_FILES };
}

export type FormFiles = ReturnType<typeof useFormFiles>;
