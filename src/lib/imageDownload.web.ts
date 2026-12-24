import type {
  canDownloadImages as NativeCanDownload,
  canShareImages as NativeCanShare,
  downloadImageToLibrary as NativeDownload,
  prepareImage as NativePrepare,
  shareImage as NativeShare,
} from './imageDownload';

/*
 * A browser opens the share sheet only right after a tap (a few seconds at
 * most), so the photo is fetched when the viewer shows it, not when the share
 * button is pressed. The last few stay in memory.
 */
const loaded = new Map<string, Promise<Blob>>();
const KEEP = 6;

function load(url: string): Promise<Blob> {
  let blob = loaded.get(url);
  if (!blob) {
    blob = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`Download failed: ${response.status}`);
      return response.blob();
    });
    blob.catch(() => loaded.delete(url)); // A failed fetch is tried again next time
    loaded.set(url, blob);
    if (loaded.size > KEEP) loaded.delete(loaded.keys().next().value as string);
  }
  return blob;
}

export const prepareImage: typeof NativePrepare = (url) => {
  load(url).catch(() => undefined);
};

function toFile(blob: Blob, filename: string): File {
  const type = blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
  const extension = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  return new File([blob], `${filename}.${extension}`, { type });
}

/** Safari, Chrome and Edge, on phones and on computers: the system share sheet with the photo itself. */
export const canShareImages: typeof NativeCanShare = () =>
  typeof navigator.canShare === 'function' &&
  navigator.canShare({ files: [new File([], 'photo.jpg', { type: 'image/jpeg' })] });

/**
 * An iPhone home-screen app has no downloads: the file opens in a preview
 * instead. There the share sheet's "Save Image" and "Save to Files" do it,
 * so the button is left out. In Safari itself a download goes to Files.
 */
export const canDownloadImages: typeof NativeCanDownload = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone !== true;

function openLink(href: string, attributes: Partial<HTMLAnchorElement>): void {
  const link = document.createElement('a');
  Object.assign(link, attributes, { href });
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** The storage bucket refused this site (CORS): the photo can still be opened in a new tab. */
function isBlocked(error: unknown): boolean {
  return error instanceof TypeError && navigator.onLine;
}

/**
 * Web version of downloadImageToLibrary: a plain file download, into the
 * Downloads folder (on iPhone, Downloads in the Files app; the share sheet's
 * "Save Image" is the way into Photos).
 *
 * onSuccess is never called: the browser shows its own result.
 */
export const downloadImageToLibrary: typeof NativeDownload = async ({ url, filename, onError }) => {
  let file: File;
  try {
    file = toFile(await load(url), filename);
  } catch (error) {
    if (isBlocked(error)) openLink(url, { target: '_blank', rel: 'noopener' });
    else onError(error);
    return;
  }
  const objectUrl = URL.createObjectURL(file);
  openLink(objectUrl, { download: file.name });
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
};

export const shareImage: typeof NativeShare = async ({ url, filename, onError, onTryAgain }) => {
  let file: File;
  try {
    file = toFile(await load(url), filename);
  } catch (error) {
    if (isBlocked(error)) openLink(url, { target: '_blank', rel: 'noopener' });
    else onError(error);
    return;
  }
  try {
    await navigator.share({ files: [file] });
  } catch (error) {
    const name = (error as DOMException).name;
    if (name === 'AbortError') return; // Closed the sheet
    // The photo took too long to arrive after the tap; it is in memory now
    if (name === 'NotAllowedError') onTryAgain();
    else onError(error);
  }
};
