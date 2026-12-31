/** Long enough for any real title, and short enough for every file system. */
export const MAX_PDF_NAME = 100;

/** The name as people read it, without ".pdf": "פוליסה 2026.pdf" → "פוליסה 2026". */
export function pdfBaseName(name: string): string {
  return name.replace(/\.pdf$/i, '');
}

/**
 * The file name for what was typed in the form: always ends in ".pdf" (once), and
 * without characters a file name can't have. Nothing usable typed: `fallback` stays.
 */
export function pdfNameFrom(typed: string, fallback: string): string {
  const base = pdfBaseName(typed.trim())
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  const short = Array.from(base).slice(0, MAX_PDF_NAME).join('').trim();
  return short ? `${short}.pdf` : fallback;
}
