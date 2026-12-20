import { ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

/** Web: expo-file-system cannot upload in a browser, so send the blob with the Firebase SDK. */
export async function uploadFile(localUri: string, storagePath: string): Promise<void> {
  const blob = await (await fetch(localUri)).blob();
  await uploadBytes(ref(storage, storagePath), blob, { contentType: 'image/jpeg' });
}
