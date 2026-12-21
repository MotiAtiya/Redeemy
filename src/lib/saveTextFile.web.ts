import type { saveTextFile as NativeSave } from './saveTextFile';

/** Web: an ordinary download into the browser's downloads folder. */
export const saveTextFile: typeof NativeSave = async (name, content, mimeType) => {
  const url = URL.createObjectURL(new Blob([content], { type: `${mimeType};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before the address goes away
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
