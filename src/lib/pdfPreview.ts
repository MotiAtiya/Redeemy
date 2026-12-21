/** What can be learned from a PDF before it is uploaded. */
export interface PdfPreview {
  /** undefined when the file is locked with a password. */
  pages?: number;
  /** A JPEG of the first page, when it could be drawn. */
  thumbnailUri?: string;
  /** Locked with a password: it opens, but only with the password. */
  encrypted: boolean;
}

/** Phones don't pick PDFs yet (see pickPdf.ts). */
export async function previewPdf(_file: Blob): Promise<PdfPreview> {
  return { encrypted: false };
}

/** Phones don't pick PDFs yet, so there is nothing to check there. */
export async function opensWithPassword(_file: Blob, _password: string): Promise<boolean> {
  return false;
}
