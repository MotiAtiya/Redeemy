import type { ArchivePlan } from './exportData';

/**
 * Phones export the table only for now (saveTextFile). A ZIP of the photos and
 * PDFs is built in the browser: see exportArchive.web.ts.
 */
export const canExportArchive = false;

export async function downloadArchive(
  _name: string,
  _tableName: string,
  _plan: ArchivePlan,
  _onProgress: (done: number, total: number) => void,
): Promise<number> {
  throw new Error('A ZIP export is made in the browser only');
}
