import * as ImageManipulator from 'expo-image-manipulator';
import * as Crypto from 'expo-crypto';
import { ref, getDownloadURL, deleteObject, listAll } from 'firebase/storage';
import { storage } from './firebase';
import { uploadFile } from './uploadFile';
import { logEvent } from './eventLog';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A single uploaded image (full resolution + thumbnail). */
export interface DocumentImage {
  url: string;
  thumbnailUrl: string;
}

/** @deprecated Use DocumentImage instead */
export interface UploadedImages {
  imageUrl: string;
  thumbnailUrl: string;
}

// ---------------------------------------------------------------------------
// Compression
// ---------------------------------------------------------------------------

/**
 * Compresses a local image URI to the required sizes.
 * Raw camera output is NEVER used directly.
 *
 * @returns URIs of the compressed full and thumbnail images.
 */
async function compressImage(
  localUri: string
): Promise<{ fullUri: string; thumbUri: string }> {
  // Full image: max 1024px on the long edge, JPEG quality 0.7
  const fullResult = await ImageManipulator.manipulateAsync(
    localUri,
    [{ resize: { width: 1024 } }],
    { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
  );

  // Thumbnail: max 256px, JPEG quality 0.6
  const thumbResult = await ImageManipulator.manipulateAsync(
    localUri,
    [{ resize: { width: 256 } }],
    { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG }
  );

  return { fullUri: fullResult.uri, thumbUri: thumbResult.uri };
}

// ---------------------------------------------------------------------------
// Upload / delete
// ---------------------------------------------------------------------------

type EntityType = 'credits' | 'warranties' | 'documents';

/**
 * Compresses `localUri` and uploads both sizes to Firebase Storage.
 *
 * Storage paths:
 *   {entityType}/{entityId}/{uuid}_full.jpg
 *   {entityType}/{entityId}/{uuid}_thumb.jpg
 *
 * The name must be unique per upload. Using the photo's position overwrote
 * another photo of the same item after a photo had been removed.
 */
export async function uploadEntityImage(
  localUri: string,
  entityType: EntityType,
  entityId: string,
): Promise<DocumentImage> {
  try {
    const { fullUri, thumbUri } = await compressImage(localUri);

    const name = Crypto.randomUUID();
    const fullPath = `${entityType}/${entityId}/${name}_full.jpg`;
    const thumbPath = `${entityType}/${entityId}/${name}_thumb.jpg`;

    await Promise.all([
      uploadFile(fullUri, fullPath),
      uploadFile(thumbUri, thumbPath),
    ]);

    const [url, thumbnailUrl] = await Promise.all([
      getDownloadURL(ref(storage, fullPath)),
      getDownloadURL(ref(storage, thumbPath)),
    ]);

    return { url, thumbnailUrl };
  } catch (err) {
    const errorCode = (err as { code?: string })?.code ?? 'unknown';
    void logEvent('image_upload_failed', {
      metadata: { entityType, errorCode, message: String((err as Error)?.message ?? err).slice(0, 200) },
    });
    throw err;
  }
}

/** A photo in an add/edit form: already stored, or picked and not uploaded yet. */
export type FormPhoto =
  | { type: 'existing'; image: DocumentImage }
  | { type: 'local'; uri: string };

/** Deletes specific stored images. Best-effort: a missing file is not an error. */
export async function deleteImages(images: DocumentImage[]): Promise<void> {
  const urls = new Set(images.flatMap((i) => [i.url, i.thumbnailUrl]).filter(Boolean));
  await Promise.allSettled([...urls].map(async (url) => deleteObject(ref(storage, url))));
}

/**
 * Uploads the new photos of a form and returns the full image list in order.
 * If one upload fails, the ones that succeeded are removed again.
 */
export async function uploadFormPhotos(
  photos: FormPhoto[],
  entityType: EntityType,
  entityId: string,
): Promise<DocumentImage[]> {
  const results = await Promise.allSettled(
    photos.map((p) => (p.type === 'existing' ? Promise.resolve(p.image) : uploadEntityImage(p.uri, entityType, entityId))),
  );
  const failed = results.find((r) => r.status === 'rejected');
  if (failed) {
    void deleteImages(
      results.flatMap((r, i) => (r.status === 'fulfilled' && photos[i].type === 'local' ? [r.value] : [])),
    );
    throw (failed as PromiseRejectedResult).reason;
  }
  return results.map((r) => (r as PromiseFulfilledResult<DocumentImage>).value);
}

/** The images in `before` that the form no longer contains. */
export function removedImages(before: DocumentImage[], photos: FormPhoto[]): DocumentImage[] {
  const kept = new Set(photos.flatMap((p) => (p.type === 'existing' ? [p.image.url] : [])));
  return before.filter((image) => !kept.has(image.url));
}

/**
 * Deletes all images for an entity from Firebase Storage.
 * Silently ignores errors (e.g. if no images were uploaded).
 */
export async function deleteEntityImages(
  entityType: EntityType,
  entityId: string,
): Promise<void> {
  const folderRef = ref(storage, `${entityType}/${entityId}`);
  try {
    const { items } = await listAll(folderRef);
    await Promise.allSettled(items.map((item) => deleteObject(item)));
  } catch {
    // folder may not exist if no image was uploaded
  }
}
