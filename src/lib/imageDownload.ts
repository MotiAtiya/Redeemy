import { Platform, Share } from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Saving and sharing a photo. The helpers never touch the UI (no Alert, no
 * toast, no translations): outcomes come back through the callbacks.
 *
 *   onPermissionDenied → the user said no to photo library access
 *   onSuccess          → image saved
 *   onError            → any other failure (network, IO, …)
 *
 * The share sheet shows the file name (saving to Files, a mail attachment);
 * the gallery names its photos itself.
 */
interface DownloadOptions {
  /** Remote URL to download from. */
  url: string;
  /** The file name without extension (photoFileName): what the photo is of. */
  filename: string;
  onPermissionDenied: () => void;
  onSuccess: () => void;
  onError: (error: unknown) => void;
}

interface ShareOptions {
  url: string;
  filename: string;
  onError: (error: unknown) => void;
  /** Browser only: the share sheet could not open in time; the photo is ready now, so a second tap works. */
  onTryAgain: () => void;
}

async function toCache(url: string, filename: string): Promise<string> {
  // A Hebrew name with spaces, as part of a file:// address
  const { uri } = await FileSystem.downloadAsync(url, `${FileSystem.cacheDirectory}${encodeURIComponent(filename)}.jpg`);
  return uri;
}

/** Saves the photo straight into the device's gallery. */
export async function downloadImageToLibrary({
  url,
  filename,
  onPermissionDenied,
  onSuccess,
  onError,
}: DownloadOptions): Promise<void> {
  try {
    const { status } = await MediaLibrary.requestPermissionsAsync();
    if (status !== 'granted') {
      onPermissionDenied();
      return;
    }
    await MediaLibrary.saveToLibraryAsync(await toCache(url, filename));
    onSuccess();
  } catch (error) {
    onError(error);
  }
}

/**
 * The system share sheet with the photo itself. iPhone only for now: React
 * Native's Share sends only text on Android; sharing a file there needs
 * expo-sharing, so a new store build.
 */
export function canShareImages(): boolean {
  return Platform.OS === 'ios';
}

export async function shareImage({ url, filename, onError }: ShareOptions): Promise<void> {
  try {
    await Share.share({ url: await toCache(url, filename) });
  } catch (error) {
    onError(error);
  }
}

/** Whether the download button works here. On phones it saves to the gallery. */
export function canDownloadImages(): boolean {
  return true;
}

/** Browser only: fetches the photo ahead, so the share sheet opens at once. */
export function prepareImage(_url: string): void {}
