import * as FileSystem from 'expo-file-system/legacy';
import { auth, storage } from './firebase';

/**
 * Uploads a local file URI to Firebase Storage natively.
 * Uses expo-file-system's uploadAsync (native HTTP, no JS Blob/XHR) so it works
 * on both iOS and Android, including file:// URIs.
 */
export async function uploadFile(localUri: string, storagePath: string): Promise<void> {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error('Not authenticated');

  const bucket = (storage.app.options as { storageBucket: string }).storageBucket;
  const encodedPath = encodeURIComponent(storagePath);
  const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o?uploadType=media&name=${encodedPath}`;

  const result = await FileSystem.uploadAsync(url, localUri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers: {
      'Content-Type': 'image/jpeg',
      Authorization: `Firebase ${idToken}`,
    },
  });

  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Upload failed: ${result.status} ${result.body}`);
  }
}
