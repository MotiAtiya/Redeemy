import type { downloadImageToLibrary as NativeDownload } from './imageDownload';

/** iPhone and Android: the share sheet is the only way into the photo library. */
function canShare(file: File): boolean {
  return (
    window.matchMedia('(pointer: coarse)').matches &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  );
}

function openLink(href: string, attributes: Partial<HTMLAnchorElement>): void {
  const link = document.createElement('a');
  Object.assign(link, attributes, { href });
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/**
 * Web version of downloadImageToLibrary: share sheet ("Save Image") on phones,
 * a normal file download on a computer. If the storage bucket does not allow
 * this site to read the file (CORS), the image opens in a new tab instead.
 *
 * onSuccess is never called: the browser shows its own result, and the page
 * cannot know whether the photo really reached the library.
 */
export const downloadImageToLibrary: typeof NativeDownload = async ({
  url,
  filenamePrefix = 'redeemy',
  onError,
}) => {
  let blob: Blob;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    blob = await response.blob();
  } catch (error) {
    if (error instanceof TypeError && navigator.onLine) {
      openLink(url, { target: '_blank', rel: 'noopener' });
    } else {
      onError(error);
    }
    return;
  }

  const file = new File([blob], `${filenamePrefix}-${Date.now()}.jpg`, { type: 'image/jpeg' });
  if (canShare(file)) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if ((error as DOMException).name === 'AbortError') return;
      // The download took too long after the tap — fall back to a plain download.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  openLink(objectUrl, { download: file.name });
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
};
