import { formatCurrency } from './formatCurrency';

/*
 * The name a saved or shared photo gets: what it is of, so it can be found in
 * the Downloads folder and reads well as a WhatsApp or mail attachment.
 * "זיכוי זארה ₪250", "דרכון - דנה כהן". No extension: it comes from the file.
 */

const MAX_LENGTH = 80;

/** An amount the way people say it: ₪250, ₪99.90, ₪1,250. */
export function amountForName(agot: number, symbol: string): string {
  const text = formatCurrency(agot, symbol);
  return text.endsWith('.00') ? text.slice(0, -3) : text;
}

/**
 * Makes a name safe on every system: no characters Windows, macOS or Android
 * refuse (/ \ : * ? " < > |), no invisible direction marks, no leading or
 * trailing dots and spaces, not too long. The Hebrew בע"מ keeps its gershayim.
 */
export function safeFileName(name: string): string {
  const clean = name
    .replace(/([\u05d0-\u05ea])"(?=[\u05d0-\u05ea])/g, '$1\u05f4')
    .replace(/([\u05d0-\u05ea])'(?=[\u05d0-\u05ea]|$|\s)/g, '$1\u05f3')
    .replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\\/|]/g, '-')
    .replace(/[:*?"<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');
  const cut = clean.length > MAX_LENGTH ? clean.slice(0, MAX_LENGTH).replace(/[\s.\-]+$/, '') : clean;
  return cut || 'Redeemy';
}

/** With more than one photo each says which it is: "… - תמונה 2". */
export function photoFileName(base: string, photo: { number: number; total: number; label: string }): string {
  const name = safeFileName(base);
  return photo.total > 1 ? `${name} - ${photo.label}` : name;
}
