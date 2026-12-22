/** 1234567.50 → "1,234,567.50" (not toLocaleString: its output depends on the device). */
function groupThousands(amount: string): string {
  return amount.replace(/^\d+/, (whole) => whole.replace(/\B(?=(\d{3})+$)/g, ','));
}

/**
 * Converts an agot integer to a display string using the given currency symbol.
 * formatCurrency(5000, '₪') → "₪50.00"
 * formatCurrency(123450, '$') → "$1,234.50"
 */
export function formatCurrency(agot: number, symbol: string): string {
  return `${symbol}${groupThousands((agot / 100).toFixed(2))}`;
}

/**
 * Compact variant for card displays where space is limited.
 * Drops decimals when amount ≥ 1000 to prevent truncation.
 * formatCurrencyCompact(525000, '₪') → "₪5,250"
 * formatCurrencyCompact(7820, '₪')  → "₪78.20"
 */
export function formatCurrencyCompact(agot: number, symbol: string): string {
  const amount = agot / 100;
  if (amount >= 1000) return `${symbol}${groupThousands(String(Math.round(amount)))}`;
  return formatCurrency(agot, symbol);
}

/**
 * Each currency's total as its own string, for a summary line: whole amounts and
 * anything from 1,000 up without agorot. { ILS: 618590, USD: 10000 } → ["₪6,186", "$100"].
 * Kept apart so the screen can lay them out without the bidi algorithm mixing them.
 * Shekels first, then by code, so the order doesn't follow whichever item came first.
 */
export function formatTotalsShort(
  totals: Partial<Record<string, number>>,
  symbols: Record<string, string>,
): string[] {
  return Object.entries(totals)
    .filter(([, amt]) => (amt ?? 0) > 0)
    .sort(([a], [b]) => Number(b === 'ILS') - Number(a === 'ILS') || a.localeCompare(b))
    .map(([code, amt]) => {
      const text = formatCurrencyCompact(amt ?? 0, symbols[code] ?? code);
      return text.endsWith('.00') ? text.slice(0, -3) : text;
    });
}

/**
 * Sorts by amount, highest first. Different currencies can't be compared, so each
 * one is kept together, shekels first.
 */
export function compareAmounts(
  a: { amount: number; currency?: string },
  b: { amount: number; currency?: string },
): number {
  const [codeA, codeB] = [a.currency ?? 'ILS', b.currency ?? 'ILS'];
  if (codeA === codeB) return b.amount - a.amount;
  if (codeA === 'ILS') return -1;
  return codeB === 'ILS' ? 1 : codeA.localeCompare(codeB);
}

/** "1500", "49.90", "49,90", ".5", "5." */
const PLAIN_AMOUNT = /^(\d*)(?:[.,](\d{0,2}))?$/;
/** "1,500", "1,234,567.89" */
const COMMA_GROUPED_AMOUNT = /^([1-9]\d{0,2}(?:,\d{3})+)(?:\.(\d{0,2}))?$/;
/** "1.234,56", "1.234.567". A single "1.500" is left out: it could be 1.5 or 1500. */
const DOT_GROUPED_AMOUNT = /^([1-9]\d{0,2}(?:(?:\.\d{3})+(?=,)|(?:\.\d{3}){2,}))(?:,(\d{0,2}))?$/;

/**
 * Parses a user-typed amount string to agot integer. The only amount parser in
 * the app. A comma is a thousands separator before exactly 3 digits and a
 * decimal separator before 1–2 digits. Returns NaN for anything that isn't a
 * positive amount, rather than guessing from the readable part.
 */
export function parseAmountToAgot(input: string): number {
  const text = input
    .replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, '') // invisible RTL/LTR marks in pasted text
    .trim()
    .replace(/^[₪$€£]\s*|\s*[₪$€£]$/, '');
  const match =
    COMMA_GROUPED_AMOUNT.exec(text) ?? DOT_GROUPED_AMOUNT.exec(text) ?? PLAIN_AMOUNT.exec(text);
  if (!match) return NaN;
  const whole = match[1].replace(/[.,]/g, '');
  const decimals = (match[2] ?? '').padEnd(2, '0');
  const agot = Number(whole) * 100 + Number(decimals);
  return agot > 0 && Number.isSafeInteger(agot) ? agot : NaN;
}

/** The text of an amount field for a stored sum: 5000 → "50.00". */
export function agotToInput(agot: number | undefined): string {
  return agot ? (agot / 100).toFixed(2) : '';
}

/**
 * Sums amounts per currency code, e.g. { ILS: 15000, USD: 1700 }.
 * Amounts in different currencies must never be added together.
 */
export function sumByCurrency(
  items: { currency?: string; amount: number }[],
): Partial<Record<string, number>> {
  const totals: Partial<Record<string, number>> = {};
  for (const { currency, amount } of items) {
    const code = currency ?? 'ILS'; // records from before multi-currency have none
    totals[code] = (totals[code] ?? 0) + amount;
  }
  return totals;
}

/**
 * Formats a per-currency totals map into a readable string.
 * e.g. { ILS: 15000, USD: 1700 } + symbols → "₪150.00 + $17.00"
 * Returns empty string if all totals are 0.
 */
export function formatMultiCurrencyTotal(
  totals: Partial<Record<string, number>>,
  symbols: Record<string, string>,
): string {
  return Object.entries(totals)
    .filter(([, amt]) => (amt ?? 0) > 0)
    .map(([code, amt]) => formatCurrency(amt ?? 0, symbols[code] ?? code))
    .join(' + ');
}
