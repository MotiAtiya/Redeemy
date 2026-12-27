import { MAX_FILE_BYTES } from './fileUpload';
import { previewPdf } from './pdfPreview';
import type { PickedPdf, PickPdfResult } from './pickPdf';

export type { PickedPdf, PickPdfResult } from './pickPdf';

export const canPickPdf = true;

/** A PDF starts with "%PDF-", sometimes after a little junk; the type a browser reports is a guess. */
async function looksLikePdf(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const text = String.fromCharCode(...head);
  return text.includes('%PDF-');
}

async function readPdf(file: File): Promise<PickedPdf | 'tooLarge' | 'notPdf'> {
  if (file.size > MAX_FILE_BYTES) return 'tooLarge';
  if (!(await looksLikePdf(file))) return 'notPdf';
  const preview = await previewPdf(file);
  const name = /\.pdf$/i.test(file.name) ? file.name : `${file.name || 'document'}.pdf`;
  return { type: 'local', uri: URL.createObjectURL(file), name, size: file.size, ...preview };
}

/** PDFs dragged onto the form or pasted. */
export async function readPdfs(files: File[], max: number): Promise<PickPdfResult> {
  const read = await Promise.all(files.slice(0, max).map(readPdf));
  return {
    files: read.filter((r): r is PickedPdf => typeof r !== 'string'),
    errors: read.filter((r): r is 'tooLarge' | 'notPdf' => typeof r === 'string'),
  };
}

/** Opens the browser's file chooser for up to `max` PDFs. null when nothing was chosen. */
export function pickPdf(max: number): Promise<PickPdfResult | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    input.multiple = max > 1;
    input.style.display = 'none';
    const done = (result: PickPdfResult | null) => {
      input.remove();
      resolve(result);
    };
    input.addEventListener('cancel', () => done(null));
    input.addEventListener('change', async () => {
      const chosen = Array.from(input.files ?? []).slice(0, max);
      if (chosen.length === 0) return done(null);
      done(await readPdfs(chosen, max));
    });
    // Safari only opens the chooser for an input that is in the page
    document.body.appendChild(input);
    input.click();
  });
}
