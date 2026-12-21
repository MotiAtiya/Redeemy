import type { saveTextFile as NativeSave } from './saveTextFile';

/** An ordinary download into the browser's downloads folder. */
export function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before the address goes away
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Web: an ordinary download into the browser's downloads folder. */
export const saveTextFile: typeof NativeSave = async (name, content, mimeType) => {
  downloadBlob(name, new Blob([content], { type: `${mimeType};charset=utf-8` }));
};
