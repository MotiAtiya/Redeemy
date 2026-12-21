/**
 * Web links typed by the user: found in notes, or kept in an item's link field.
 * Only http and https are ever opened, so a stored "javascript:" can't run.
 */

/** A piece of text, and the address it opens when it is a link. */
export interface TextPart {
  text: string;
  url?: string;
}

// Addresses with a scheme, or starting with www. A bare "shop.co.il" isn't
// taken: too many other things (amounts, file names) have a dot in them.
const LINK_IN_TEXT = /(?:https?:\/\/|www\.)[^\s<>"]+/gi;
// Punctuation at the end belongs to the sentence, not the address
const TRAILING = /[.,;:!?'"״׳…]+$/;
// The whole address: scheme, a host with a dot, an optional port, then anything without spaces
const URL_SHAPE = /^https?:\/\/([^\s/?#:@]+\.[^\s/?#:@]+)(?::\d{1,5})?(?:[/?#]\S*)?$/i;

function trimEnd(candidate: string): string {
  let url = candidate.replace(TRAILING, '');
  // "(see www.x.com)": the bracket closes the sentence unless the address opened one
  while (/[)\]}]$/.test(url)) {
    const close = url.at(-1)!;
    const open = { ')': '(', ']': '[', '}': '{' }[close]!;
    if (url.split(open).length >= url.split(close).length) break;
    url = url.slice(0, -1).replace(TRAILING, '');
  }
  return url;
}

/** The text cut into plain parts and links, in order. */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK_IN_TEXT)) {
    const found = trimEnd(match[0]);
    const url = normalizeLink(found);
    if (!url) continue;
    const start = match.index;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: found, url });
    last = start + found.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/**
 * The address to store and open, or null when it isn't a web address.
 * "www.x.com" and "x.com/y" get https:// in front.
 */
export function normalizeLink(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(value);
  if (hasScheme && !/^https?:\/\//i.test(value)) return null;
  const url = hasScheme ? value : `https://${value}`;
  return URL_SHAPE.test(url) ? url : null;
}

/** The site's name, for showing a link short: "https://www.buyme.co.il/x" → "buyme.co.il". */
export function linkHost(url: string): string {
  const host = URL_SHAPE.exec(url)?.[1] ?? url;
  return host.replace(/^www\./i, '').toLowerCase();
}

/** An empty link is fine (it's optional); a typed one must be an address. */
export function isLinkValid(input: string): boolean {
  return !input.trim() || normalizeLink(input) !== null;
}

/** A link in a form's summary: the site's name, `none` when empty, '' (shown as missing) when it isn't an address. */
export function linkSummary(input: string, none: string): string {
  if (!input.trim()) return none;
  const url = normalizeLink(input);
  return url ? linkHost(url) : '';
}
