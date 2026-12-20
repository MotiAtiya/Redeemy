import * as ImageManipulator from 'expo-image-manipulator';
import { ref, getDownloadURL, deleteObject, listAll } from 'firebase/storage';
import { storage } from './firebase';
import { logEvent } from './eventLog';
import { uploadFile } from './uploadFile';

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
// Upload
// ---------------------------------------------------------------------------

/**
 * Compresses `localUri` and uploads both sizes to Firebase Storage.
 *
 * Storage paths:
 *   credits/{creditId}/full.jpg
 *   credits/{creditId}/thumb.jpg
 *
 * @returns Firebase Storage download URLs for full and thumbnail images.
 */
export async function uploadCreditImage(
  localUri: string,
  creditId: string
): Promise<UploadedImages> {
  const { fullUri, thumbUri } = await compressImage(localUri);

  const fullPath = `credits/${creditId}/full.jpg`;
  const thumbPath = `credits/${creditId}/thumb.jpg`;

  await Promise.all([
    uploadFile(fullUri, fullPath),
    uploadFile(thumbUri, thumbPath),
  ]);

  const [imageUrl, thumbnailUrl] = await Promise.all([
    getDownloadURL(ref(storage, fullPath)),
    getDownloadURL(ref(storage, thumbPath)),
  ]);

  return { imageUrl, thumbnailUrl };
}

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

/**
 * Deletes both the full and thumbnail images for a credit from Firebase Storage.
 * Silently ignores errors (e.g. if no image was ever uploaded).
 */
export async function deleteCreditImages(creditId: string): Promise<void> {
  return deleteEntityImages('credits', creditId);
}

/**
 * Compresses `localUri` and uploads both sizes to Firebase Storage.
 *
 * Storage paths:
 *   documents/{documentId}/full.jpg
 *   documents/{documentId}/thumb.jpg
 */
export async function uploadDocumentImage(
  localUri: string,
  documentId: string
): Promise<UploadedImages> {
  const { fullUri, thumbUri } = await compressImage(localUri);

  const fullPath = `documents/${documentId}/full.jpg`;
  const thumbPath = `documents/${documentId}/thumb.jpg`;

  await Promise.all([
    uploadFile(fullUri, fullPath),
    uploadFile(thumbUri, thumbPath),
  ]);

  const [imageUrl, thumbnailUrl] = await Promise.all([
    getDownloadURL(ref(storage, fullPath)),
    getDownloadURL(ref(storage, thumbPath)),
  ]);

  return { imageUrl, thumbnailUrl };
}

/**
 * Deletes both the full and thumbnail images for a document from Firebase Storage.
 * Silently ignores errors.
 */
export async function deleteDocumentImages(documentId: string): Promise<void> {
  return deleteEntityImages('documents', documentId);
}

// ---------------------------------------------------------------------------
// Generic multi-image upload / delete
// ---------------------------------------------------------------------------

type EntityType = 'credits' | 'warranties' | 'documents';

/**
 * Compresses `localUri` and uploads both sizes to Firebase Storage.
 *
 * Storage paths:
 *   {entityType}/{entityId}/{index}_full.jpg
 *   {entityType}/{entityId}/{index}_thumb.jpg
 */
export async function uploadEntityImage(
  localUri: string,
  entityType: EntityType,
  entityId: string,
  index: number,
): Promise<DocumentImage> {
  try {
    const { fullUri, thumbUri } = await compressImage(localUri);

    const fullPath = `${entityType}/${entityId}/${index}_full.jpg`;
    const thumbPath = `${entityType}/${entityId}/${index}_thumb.jpg`;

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
