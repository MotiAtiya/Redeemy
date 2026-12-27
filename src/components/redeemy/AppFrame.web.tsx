import { useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { I18nManager, StyleSheet, View, useWindowDimensions, type ViewProps } from 'react-native';
import { usePathname } from 'expo-router';
import { darkColors, lightColors } from '@/constants/colors';
import { MAX_CONTENT_WIDTH } from '@/constants/layout';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';
import { useLayoutSize } from '@/hooks/useLayoutSize';
import { COLUMN_MAX_WIDTH, WIDE_MAX_WIDTH, isFormPath, isWideScreen, showsSidebar } from '@/lib/layout';
import '@/lib/popStateGuard.web';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { AuthStatus } from '@/types/userTypes';
import { AppSidebar } from './AppSidebar';

// react-native-web supports `dir`; React Native's types do not list it.
const DirectionView = View as unknown as ComponentType<ViewProps & { dir: 'rtl' | 'ltr' }>;

/** Smaller differences are browser toolbars, not a keyboard. */
const MIN_KEYBOARD_HEIGHT = 80;

/**
 * Keeps the app above the on-screen keyboard. Browsers cover the page with it
 * (and iOS also pans the page) instead of resizing, so publish the visible area
 * as CSS variables; public/index.html positions the app and all dialogs by them.
 */
function useVisibleViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement.style;

    function update() {
      if (!viewport) return;
      const covered = window.innerHeight - viewport.height;
      // A pinch zoom also shrinks the visible area; leave the layout alone then.
      if (covered > MIN_KEYBOARD_HEIGHT && viewport.scale < 1.01) {
        const top = Math.max(0, viewport.offsetTop);
        root.setProperty('--viewport-top', `${top}px`);
        root.setProperty('--keyboard-height', `${Math.max(0, covered - top)}px`);
      } else if (root.getPropertyValue('--keyboard-height')) {
        root.removeProperty('--viewport-top');
        root.removeProperty('--keyboard-height');
        // iOS can leave the page scrolled after the keyboard closes.
        window.scrollTo(0, 0);
      }
    }

    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);
}

/**
 * iOS zooms in on any focused field whose text is smaller than 16px and never
 * zooms back out. maximum-scale=1 stops that; iOS still allows pinch zoom, but
 * Android would not, so set it on iOS only.
 */
function useNoFocusZoomOnIOS() {
  useEffect(() => {
    if (!CSS.supports('-webkit-touch-callout', 'none')) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (meta && !meta.content.includes('maximum-scale')) meta.content += ', maximum-scale=1';
  }, []);
}

/**
 * The colour behind the clock and battery. An iPhone home-screen app does not
 * notice a changed content attribute, only new elements, so the tags are
 * replaced. Following the device there is one per scheme, and the phone
 * itself picks between them the moment the device switches.
 */
function setThemeColor(forced: string | null): void {
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.remove());
  const tags: { media?: string; content: string }[] = forced
    ? [{ content: forced }]
    : [
        { media: '(prefers-color-scheme: light)', content: lightColors.background },
        { media: '(prefers-color-scheme: dark)', content: darkColors.background },
      ];
  for (const { media, content } of tags) {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    if (media) meta.media = media;
    meta.content = content;
    document.head.appendChild(meta);
  }
}

/**
 * Since iOS 26 Safari ignores theme-color: the bars behind the clock and at
 * the bottom take the page's colour, sampled when the page loads or when a
 * fixed element comes or goes, not when a colour changes. A full-width fixed
 * strip in the new colour at each edge, there for two frames, makes it look again; without
 * it the bars keep the old theme until the app is reopened.
 */
function resampleBarColors(): void {
  if (!CSS.supports('-webkit-touch-callout', 'none')) return; // iPhone and iPad only
  const color = getComputedStyle(document.body).backgroundColor;
  // One at each edge: the clock, and Safari's toolbar at the bottom. 16px: with the
  // opaque status bar the safe-area inset is 0, and a 0px strip is not sampled.
  const strips = ['top', 'bottom'].map((edge) => {
    const strip = document.createElement('div');
    strip.setAttribute('aria-hidden', 'true');
    strip.style.cssText = `position:fixed;${edge}:0;left:0;right:0;height:16px;z-index:2147483647;pointer-events:none;background:${color}`;
    return document.body.appendChild(strip);
  });
  requestAnimationFrame(() => requestAnimationFrame(() => strips.forEach((strip) => strip.remove())));
}

/**
 * Web root: tells react-native-web which way start/end point, lays the app out
 * for the window (lib/layout.ts), and carries the theme out to the page around it.
 *
 * On a tablet or desktop width a signed-in user gets the sidebar beside the
 * screens. On a desktop home, the lists and the items use the room; everything
 * else, and every screen on a tablet, stays one readable column. Narrower, or before signing in, the app is the phone column,
 * centred, with a darker page around it where there is room.
 */
export function AppFrame({ children }: { children: ReactNode }) {
  const colors = useAppTheme();
  const isDark = useIsDark();
  const size = useLayoutSize();
  const pathname = usePathname();
  const signedIn = useAuthStore((s) => s.authStatus === AuthStatus.AUTHENTICATED);
  const sidebar = size !== 'phone' && signedIn && showsSidebar(pathname);
  // A form is a dialog over the screen it came from, which keeps its width under it
  // (opened straight from a link, the form is over home)
  const screenUnder = useRef(isFormPath(pathname) ? '/' : pathname);
  if (!isFormPath(pathname)) screenUnder.current = pathname;
  const wideScreen = size === 'desktop' && isWideScreen(screenUnder.current);
  const isWide = useWindowDimensions().width > MAX_CONTENT_WIDTH + 100;
  const pageColor = isWide && !sidebar ? (isDark ? '#081514' : '#E4EFEB') : colors.background;
  useVisibleViewport();
  useNoFocusZoomOnIOS();

  const themeMode = useSettingsStore((s) => s.themeMode);
  useEffect(() => {
    document.body.style.backgroundColor = pageColor;
    resampleBarColors();
  }, [pageColor]);
  // index.html says "light dark" so the browser's blank page before the first paint follows the
  // phone; once the app runs, its own theme decides (form controls, scrollbars, default text)
  useEffect(() => {
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  }, [isDark]);
  useEffect(() => setThemeColor(themeMode === 'system' ? null : colors.background), [themeMode, colors.background]);

  return (
    <DirectionView dir={I18nManager.isRTL ? 'rtl' : 'ltr'} style={[styles.page, sidebar && styles.row]}>
      {/* The same elements around the screens either way: a different tree would start the app over */}
      {sidebar && <AppSidebar compact={size === 'tablet'} />}
      <View style={styles.main}>
        <View
          style={
            sidebar
              ? [styles.column, { maxWidth: wideScreen ? WIDE_MAX_WIDTH : COLUMN_MAX_WIDTH }]
              : [styles.column, styles.phoneColumn, isWide && [styles.wideColumn, { borderColor: colors.separator }]]
          }
        >
          {children}
        </View>
      </View>
    </DirectionView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  row: { flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 },
  // Clipped, not hidden: a box with overflow hidden can still be scrolled, and the browser
  // scrolls it to show a field that takes the focus while it is off to the side (a form
  // step sliding in), moving the whole screen sideways for a moment
  column: { flex: 1, width: '100%', alignSelf: 'center', overflow: 'clip' as 'hidden' },
  phoneColumn: { maxWidth: MAX_CONTENT_WIDTH },
  wideColumn: { borderStartWidth: 1, borderEndWidth: 1 },
});
