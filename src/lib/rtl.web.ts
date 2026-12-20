import { I18nManager } from 'react-native';
import { getLocales } from 'expo-localization';

type WebI18nManager = { isRTL: boolean; getConstants: () => { isRTL: boolean } };

/**
 * Web: react-native-web's I18nManager has no isRTL and forceRTL() does nothing.
 * The browser mirrors the layout from the document's `dir`, so set that and
 * mirror the value onto I18nManager, which the screens and React Navigation
 * read while rendering. AppFrame.web.tsx hands it on to react-native-web.
 */
export function applyRTL(language: 'en' | 'he'): boolean {
  const isRTL = language === 'he';
  const manager = I18nManager as unknown as WebI18nManager;
  manager.isRTL = isRTL;
  manager.getConstants = () => ({ isRTL });
  document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
  document.documentElement.lang = language;
  return false;
}

export function restartApp(): void {
  window.location.reload();
}

/**
 * The root layout applies the saved language only after its first render, which
 * is too late for the navigation container around it. Apply it on load as well.
 * The key is the one AsyncStorage (localStorage on web) uses in i18n.ts.
 */
function initialLanguage(): 'en' | 'he' {
  try {
    const saved = window.localStorage.getItem('@redeemy/language');
    if (saved === 'en' || saved === 'he') return saved;
    return getLocales()[0]?.languageCode === 'he' ? 'he' : 'en';
  } catch {
    return 'en';
  }
}

applyRTL(initialLanguage());
