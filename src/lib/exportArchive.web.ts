import { strToU8, zipSync } from 'fflate';
import type { downloadArchive as NativeDownload } from './exportArchive';
import { downloadBlob } from './saveTextFile.web';

export const canExportArchive = true;

/** Downloads at the same time: quick, without opening a request per photo at once. */
const PARALLEL = 4;

/**
 * Fetches every photo and PDF (the storage links let any site read them), puts
 * them in a ZIP with the table, and downloads it. A file that fails is left out
 * and the table keeps its link. Returns how many were left out.
 */
export const downloadArchive: typeof NativeDownload = async (name, tableName, plan, onProgress) => {
  const entries: Record<string, Uint8Array> = {};
  const missing = new Set<string>();
  const queue = [...plan.files];
  let done = 0;
  onProgress(0, plan.files.length);

  async function worker() {
    for (let file = queue.shift(); file; file = queue.shift()) {
      try {
        const response = await fetch(file.url);
        if (!response.ok) throw new Error(`Download failed: ${response.status}`);
        entries[file.path] = new Uint8Array(await response.arrayBuffer());
      } catch (error) {
        console.warn('Export: file left out', file.path, error);
        missing.add(file.path);
      }
      onProgress(++done, plan.files.length);
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));

  entries[tableName] = strToU8(plan.csv(missing));
  // Photos and PDFs are compressed already: storing them is as small and much faster
  const zipped = zipSync(entries, { level: 0 });
  downloadBlob(name, new Blob([zipped], { type: 'application/zip' }));
  return missing.size;
};
