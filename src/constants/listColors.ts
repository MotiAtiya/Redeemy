/**
 * The colours a shared occasion list can have. Used for a dot beside its name
 * (never behind text), so the same shades work in light and dark mode.
 * The keys are stored; the order is the order they are offered.
 */
export const LIST_COLORS = {
  blue: '#3E6DB5',
  orange: '#D0682F',
  purple: '#8366C2',
  green: '#3F8F6B',
  rose: '#C4577E',
  brown: '#9A6B3F',
} as const;

export type ListColor = keyof typeof LIST_COLORS;

export const LIST_COLOR_KEYS = Object.keys(LIST_COLORS) as ListColor[];

export function listColor(key: string | undefined): string {
  return LIST_COLORS[key as ListColor] ?? LIST_COLORS.blue;
}
