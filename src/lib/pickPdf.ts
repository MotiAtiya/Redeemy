import type { FormFile } from './fileUpload';

export type PickedPdf = Extract<FormFile, { type: 'local' }>;
export type PickPdfResult = { files: PickedPdf[]; errors: ('tooLarge' | 'notPdf')[] };

/**
 * Phones don't pick PDFs yet: that needs expo-document-picker, a native module,
 * so a new store build. Until then a PDF is added in the browser, and phones show it.
 */
export const canPickPdf = false;

export async function pickPdf(_max: number): Promise<PickPdfResult | null> {
  return null;
}
