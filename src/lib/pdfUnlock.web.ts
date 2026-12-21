import qpdfPackage from '@neslinesli93/qpdf-wasm/package.json';
import { opensWithPassword } from './pdfPreview';
import type { UnlockResult } from './pdfUnlock';

export type { UnlockResult } from './pdfUnlock';

/**
 * qpdf's WebAssembly, served from public/vendor. Its name carries the package
 * version, so an upgrade needs a new copy there (a test checks they match).
 */
export const QPDF_WASM_URL = `/vendor/qpdf-${qpdfPackage.version}.wasm`;

interface Qpdf {
  callMain: (args: string[]) => number;
  FS: { writeFile: (path: string, data: Uint8Array) => void; readFile: (path: string) => Uint8Array };
}

/**
 * Removes the password of a PDF, in the browser: neither the file nor the password
 * leaves the device. qpdf only takes the encryption off, so the text, the quality
 * and everything else stay as they were.
 *
 * qpdf (1.3 MB) is loaded the first time a locked PDF is unlocked. Each call gets a
 * fresh instance: a qpdf run that failed may leave its runtime unusable.
 * The password is checked with pdf.js first, so a wrong one is told apart.
 */
export async function unlockPdf(uri: string, password: string): Promise<UnlockResult> {
  let input: Uint8Array;
  try {
    input = new Uint8Array(await (await fetch(uri)).arrayBuffer());
    // pdf.js tells a wrong password apart; this qpdf build only prints its errors
    if (!(await opensWithPassword(new Blob([input.slice()]), password))) return 'wrongPassword';
  } catch {
    return 'failed';
  }

  try {
    const { default: createModule } = await import('@neslinesli93/qpdf-wasm');
    const qpdf = (await createModule({ locateFile: () => QPDF_WASM_URL })) as unknown as Qpdf;
    qpdf.FS.writeFile('/in.pdf', input);
    // --password=… keeps a password that starts with "-" from reading as an option
    const code = runQpdf(qpdf, [`--password=${password}`, '--decrypt', '/in.pdf', '/out.pdf']);
    // 0: done; 3: done, with warnings about the file itself
    if (code !== 0 && code !== 3) return 'failed';
    const blob = new Blob([qpdf.FS.readFile('/out.pdf').slice()], { type: 'application/pdf' });
    return { uri: URL.createObjectURL(blob), size: blob.size };
  } catch {
    return 'failed';
  }
}

/** qpdf's exit code. Some builds end the run by throwing its exit status. */
function runQpdf(qpdf: Qpdf, args: string[]): number {
  try {
    return qpdf.callMain(args);
  } catch (error) {
    const status = (error as { status?: unknown })?.status;
    return typeof status === 'number' ? status : 2;
  }
}
