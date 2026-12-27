import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MAX_FILES, type FormFile } from '@/lib/fileUpload';
import { previewPdf } from '@/lib/pdfPreview';
import { unlockPdf } from '@/lib/pdfUnlock';
import { canPickPdf, pickPdf, readPdfs, type PickPdfResult } from '@/lib/pickPdf';
import type { DocumentFile } from '@/types/documentTypes';

/** The PDFs of an add / edit form. */
export function useFormFiles(before: DocumentFile[]) {
  const { t } = useTranslation();
  const [items, setItems] = useState<FormFile[]>(() => before.map((file) => ({ type: 'existing', file })));
  const [reading, setReading] = useState(false);

  /** From the file chooser, or PDFs dragged onto the form or pasted. */
  async function take(read: (room: number) => Promise<PickPdfResult | null>) {
    const room = MAX_FILES - items.length;
    if (room <= 0) return;
    setReading(true);
    try {
      const result = await read(room);
      if (!result) return;
      setItems((prev) => [...prev, ...result.files].slice(0, MAX_FILES));
      if (result.errors.length > 0) {
        Alert.alert(t('files.cannotAdd'), t(result.errors.includes('tooLarge') ? 'files.tooLarge' : 'files.notPdf'));
      }
    } finally {
      setReading(false);
    }
  }

  const add = () => take(pickPdf);
  const addFiles = (files: File[]) => take((room) => readPdfs(files, room));

  /**
   * Takes the password off a picked PDF, so it is stored open. The password itself
   * is not kept. Wrong password or not, the file stays in the form (locked).
   */
  async function unlock(index: number, password: string): Promise<'ok' | 'wrongPassword' | 'failed'> {
    const file = items[index];
    if (file?.type !== 'local' || !file.encrypted) return 'failed';
    const result = await unlockPdf(file.uri, password);
    if (typeof result === 'string') return result;
    const preview = await previewPdf(await (await fetch(result.uri)).blob());
    setItems((prev) =>
      prev.map((item) =>
        item === file ? { ...file, uri: result.uri, size: result.size, ...preview, encrypted: false, unlocked: true } : item,
      ),
    );
    revoke(file);
    return 'ok';
  }

  function remove(index: number) {
    setItems((prev) => {
      revoke(prev[index]);
      return prev.filter((_, i) => i !== index);
    });
  }

  return { before, items, add, addFiles, remove, unlock, reading, canAdd: canPickPdf && items.length < MAX_FILES };
}

export type FormFiles = ReturnType<typeof useFormFiles>;

/** Frees the browser memory of a picked file that left the form. */
function revoke(file: FormFile | undefined) {
  if (file?.type !== 'local' || typeof URL === 'undefined') return;
  for (const uri of [file.uri, file.thumbnailUri]) {
    if (uri?.startsWith('blob:')) URL.revokeObjectURL(uri);
  }
}
