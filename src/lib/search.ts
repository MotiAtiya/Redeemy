/**
 * Text search used by every list: true when one of the fields contains the
 * query. Ignores case and spaces around the query (keyboards add a trailing
 * space after a suggested word). An empty query matches everything.
 */
export function matchesSearch(query: string, fields: (string | null | undefined)[]): boolean {
  const q = query.trim().toLowerCase();
  return !q || fields.some((field) => field?.toLowerCase().includes(q));
}
