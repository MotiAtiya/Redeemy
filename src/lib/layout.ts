/**
 * How the app is laid out for a window width (browser only: the phone app is
 * always `phone`).
 *
 * - phone: today's single column with the tab bar at the bottom.
 * - tablet: a narrow rail of icons on the side instead of the tab bar.
 * - desktop: a full sidebar with names, and screens that use the width.
 */
export type LayoutSize = 'phone' | 'tablet' | 'desktop';

export const TABLET_MIN_WIDTH = 768;
export const DESKTOP_MIN_WIDTH = 1100;

/** Widest a screen that reads as one column gets beside the sidebar (settings, forms behind a dialog). */
export const COLUMN_MAX_WIDTH = 720;
/** Widest the screens that use the room get (home, the lists, a list with an item beside it). */
export const WIDE_MAX_WIDTH = 1280;

export function layoutSize(width: number, isWeb: boolean): LayoutSize {
  if (!isWeb || width < TABLET_MIN_WIDTH) return 'phone';
  return width < DESKTOP_MIN_WIDTH ? 'tablet' : 'desktop';
}

/** The sidebar's entries. Warranties and documents share the vault tab on a phone, not here. */
export type SidebarSection = 'home' | 'credits' | 'subscriptions' | 'occasions' | 'warranties' | 'documents' | 'settings';

/** Screens shown without the sidebar: before signing in, the tour, an invite. */
const NO_SIDEBAR = ['/auth', '/onboarding', '/invite'];

export function showsSidebar(pathname: string): boolean {
  return !NO_SIDEBAR.some((prefix) => startsWithSegment(pathname, prefix));
}

const SECTION_PREFIXES: [string, SidebarSection][] = [
  ['/credits', 'credits'],
  ['/credit', 'credits'],
  ['/add-credit', 'credits'],
  ['/stores', 'credits'],
  ['/store', 'credits'],
  ['/history', 'credits'],
  ['/subscriptions', 'subscriptions'],
  ['/subscription', 'subscriptions'],
  ['/add-subscription', 'subscriptions'],
  ['/occasions', 'occasions'],
  ['/occasion', 'occasions'],
  ['/occasion-lists', 'occasions'],
  ['/add-occasion', 'occasions'],
  ['/warranty', 'warranties'],
  ['/add-warranty', 'warranties'],
  ['/document', 'documents'],
  ['/add-document', 'documents'],
  ['/settings', 'settings'],
  ['/privacy', 'settings'],
  ['/account', 'settings'],
  ['/notification-settings', 'settings'],
  ['/family', 'settings'],
];

/** The entry to mark in the sidebar. `show` is the vault's `?show=` (documents unless it says warranties). */
export function sidebarSection(pathname: string, show?: string): SidebarSection | null {
  if (pathname === '/' || pathname === '') return 'home';
  if (startsWithSegment(pathname, '/vault')) return show === 'warranties' ? 'warranties' : 'documents';
  const match = SECTION_PREFIXES.find(([prefix]) => startsWithSegment(pathname, prefix));
  return match ? match[1] : null;
}

/** The five add / edit forms: dialogs over the screen they were opened from. */
export function isFormPath(pathname: string): boolean {
  return /^\/add-(credit|subscription|occasion|warranty|document)(\/|$)/.test(pathname);
}

/**
 * Screens that use the room beside the sidebar; the rest stay one readable column.
 * Ask with the screen under a form (`isFormPath`), which keeps its width.
 */
const WIDE_PREFIXES = [
  '/credits', '/subscriptions', '/occasions', '/vault', '/credit', '/subscription', '/occasion', '/warranty', '/document',
];

export function isWideScreen(pathname: string): boolean {
  if (pathname === '/' || pathname === '') return true;
  return WIDE_PREFIXES.some((prefix) => startsWithSegment(pathname, prefix));
}

/** `/credit` matches `/credit` and `/credit/abc`, not `/credits`. */
function startsWithSegment(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + '/');
}
