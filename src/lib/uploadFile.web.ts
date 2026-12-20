import { ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';
import type { UploadOptions } from './uploadFile';

/** Web: expo-file-system cannot upload in a browser, so send the blob with the Firebase SDK. */
export async function uploadFile(
  localUri: string,
  storagePath: string,
  { contentType = 'image/jpeg', contentDisposition }: UploadOptions = {},
): Promise<void> {
  const blob = await (await fetch(localUri)).blob();
  await uploadBytes(ref(storage, storagePath), blob, { contentType, contentDisposition });
}
