import * as Crypto from 'expo-crypto';
import { deleteObject, getDownloadURL, ref, updateMetadata } from 'firebase/storage';
import { storage } from './firebase';
import { logEvent } from './eventLog';
import { uploadFile } from './uploadFile';
import type { DocumentFile } from '@/types/documentTypes';

export const MAX_FILES = 3;
/** The storage rules refuse anything larger. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** A PDF in an add/edit form: already stored, or picked and not uploaded yet. */
export type FormFile =
  | { type: 'existing'; file: DocumentFile }
  | {
      type: 'local';
      /** Object URL (browser) or file URI (phone). */
      uri: string;
      name: string;
      size: number;
      pages?: number;
      /** The first page as a JPEG, when it could be drawn. */
      thumbnailUri?: string;
      encrypted: boolean;
      /** Its password was taken off in the form. */
      unlocked?: boolean;
    };

/** Keeps the picked name when the file is downloaded, Hebrew included. */
function inlineWithName(name: string): string {
  return `inline; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/**
 * Uploads a picked PDF, and its first page as a thumbnail.
 *
 * Storage paths:
 *   documents/{itemId}/{uuid}.pdf
 *   documents/{itemId}/{uuid}_pdfthumb.jpg
 */
async function uploadPdf(file: Extract<FormFile, { type: 'local' }>, itemId: string): Promise<DocumentFile> {
  const name = Crypto.randomUUID();
  const pdfPath = `documents/${itemId}/${name}.pdf`;
  const thumbPath = `documents/${itemId}/${name}_pdfthumb.jpg`;
  try {
    await uploadFile(file.uri, pdfPath, { contentType: 'application/pdf', contentDisposition: inlineWithName(file.name) });
    const url = await getDownloadURL(ref(storage, pdfPath));
    let thumbnailUrl: string | undefined;
    if (file.thumbnailUri) {
      // The PDF matters, its picture doesn't: a failed thumbnail leaves the PDF icon
      try {
        await uploadFile(file.thumbnailUri, thumbPath);
        thumbnailUrl = await getDownloadURL(ref(storage, thumbPath));
      } catch {
        thumbnailUrl = undefined;
      }
    }
    return {
      url,
      name: file.name,
      size: file.size,
      ...(file.pages ? { pages: file.pages } : {}),
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(file.encrypted ? { encrypted: true } : {}),
    };
  } catch (err) {
    void logEvent('image_upload_failed', {
      metadata: {
        entityType: 'documents',
        kind: 'pdf',
        errorCode: (err as { code?: string })?.code ?? 'unknown',
        message: String((err as Error)?.message ?? err).slice(0, 200),
      },
    });
    throw err;
  }
}

/** Deletes stored PDFs and their thumbnails. Best-effort: a missing file is not an error. */
export async function deleteFiles(files: DocumentFile[]): Promise<void> {
  const urls = files.flatMap((f) => [f.url, f.thumbnailUrl]).filter((url): url is string => !!url);
  await Promise.allSettled(urls.map(async (url) => deleteObject(ref(storage, url))));
}

/**
 * Uploads the new PDFs of a form and returns the full list in order.
 * If one upload fails, the ones that succeeded are removed again.
 */
export async function uploadFormFiles(files: FormFile[], itemId: string): Promise<DocumentFile[]> {
  const results = await Promise.allSettled(
    files.map((f) => (f.type === 'existing' ? Promise.resolve(f.file) : uploadPdf(f, itemId))),
  );
  const failed = results.find((r) => r.status === 'rejected');
  if (failed) {
    void deleteFiles(results.flatMap((r, i) => (r.status === 'fulfilled' && files[i].type === 'local' ? [r.value] : [])));
    throw (failed as PromiseRejectedResult).reason;
  }
  return results.map((r) => (r as PromiseFulfilledResult<DocumentFile>).value);
}

/** The files in `before` that the form no longer contains. */
export function removedFiles(before: DocumentFile[], files: FormFile[]): DocumentFile[] {
  const kept = new Set(files.flatMap((f) => (f.type === 'existing' ? [f.file.url] : [])));
  return before.filter((file) => !kept.has(file.url));
}

/** Stored PDFs that got another name in the form. */
export function renamedFiles(before: DocumentFile[], files: FormFile[]): DocumentFile[] {
  const names = new Map(before.map((file) => [file.url, file.name]));
  return files.flatMap((f) => (f.type === 'existing' && names.has(f.file.url) && names.get(f.file.url) !== f.file.name ? [f.file] : []));
}

/** Makes a download use the new names too. Best-effort: the item already shows them. */
export async function updateStoredNames(files: DocumentFile[]): Promise<void> {
  await Promise.allSettled(
    files.map(async (file) => updateMetadata(ref(storage, file.url), { contentDisposition: inlineWithName(file.name) })),
  );
}

/** "2.4 MB", "830 KB". */
export function formatFileSize(bytes: number, language: string): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toLocaleString(language, { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString(language)} KB`;
}
