/** What can be learned from a PDF in the browser before it is uploaded. */
export interface PdfPreview {
  /** undefined when the file is locked with a password. */
  pages?: number;
  /** A JPEG of the first page (object URL), when it could be drawn. */
  thumbnailUri?: string;
  /** Locked with a password: it opens, but only with the password. */
  encrypted: boolean;
}

const THUMB_WIDTH = 400;

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let pdfjs: Promise<PdfJs> | null = null;

/**
 * pdf.js is loaded the first time a PDF is picked, not with the app.
 * Its worker runs on the page itself: Metro cannot make a separate worker file,
 * and drawing one page of a thumbnail does not need one.
 */
function loadPdfJs(): Promise<PdfJs> {
  pdfjs ??= (async () => {
    const worker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
    (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
    return import('pdfjs-dist/legacy/build/pdf.mjs');
  })();
  return pdfjs;
}

/** Page count and a picture of the first page. Never throws: a PDF it cannot read is still a PDF. */
export async function previewPdf(file: Blob): Promise<PdfPreview> {
  try {
    const { getDocument } = await loadPdfJs();
    const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
      const pdf = await task.promise;
      const pages = pdf.numPages;
      const page = await pdf.getPage(1);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: THUMB_WIDTH / base.width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      // A transparent page would turn black in a JPEG
      await page.render({ canvas, viewport, background: '#FFFFFF' }).promise;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.75));
      return { pages, encrypted: false, thumbnailUri: blob ? URL.createObjectURL(blob) : undefined };
    } finally {
      void task.destroy();
    }
  } catch (error) {
    return { encrypted: (error as { name?: string })?.name === 'PasswordException' };
  }
}

/** Whether the password opens this locked PDF. */
export async function opensWithPassword(file: Blob, password: string): Promise<boolean> {
  const { getDocument } = await loadPdfJs();
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), password });
  try {
    await task.promise;
    return true;
  } catch {
    return false;
  } finally {
    void task.destroy();
  }
}
