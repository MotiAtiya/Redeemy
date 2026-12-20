import { I18nManager } from 'react-native';

/**
 * Web: react-native-web's I18nManager has no isRTL and forceRTL() does nothing.
 * The browser mirrors the layout from the document's `dir`, so set that and
 * mirror the value onto I18nManager, which the screens read while rendering.
 * Runs before the first screen renders, so no restart is ever needed here.
 */
export function applyRTL(language: 'en' | 'he'): boolean {
  const isRTL = language === 'he';
  (I18nManager as { isRTL: boolean }).isRTL = isRTL;
  document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
  document.documentElement.lang = language;
  return false;
}

export function restartApp(): void {
  window.location.reload();
}
