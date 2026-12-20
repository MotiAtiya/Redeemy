import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';

import en from '@/locales/en.json';
import he from '@/locales/he.json';

export type AppLanguage = 'system' | 'en' | 'he';

const LANG_KEY = '@redeemy/language';

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

export async function getSavedLanguage(): Promise<AppLanguage> {
  try {
    const val = await AsyncStorage.getItem(LANG_KEY);
    if (val === 'en' || val === 'he' || val === 'system') return val;
  } catch {}
  return 'system';
}

export async function saveLanguage(lang: AppLanguage): Promise<void> {
  try {
    await AsyncStorage.setItem(LANG_KEY, lang);
  } catch {}
}

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------

/** Resolves 'system' to the actual locale code */
export function resolveLanguage(pref: AppLanguage): 'en' | 'he' {
  if (pref === 'system') {
    try {
      const languageCode = getLocales()[0]?.languageCode ?? 'en';
      // Some Android versions still report Hebrew by its old code, 'iw'.
      return languageCode === 'he' || languageCode === 'iw' ? 'he' : 'en';
    } catch {
      return 'en';
    }
  }
  return pref;
}

// ---------------------------------------------------------------------------
// RTL
// ---------------------------------------------------------------------------

export function getIsRTL(): boolean {
  return I18nManager.isRTL;
}

export { applyRTL, restartApp } from './rtl';

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

export function initI18n(language: 'en' | 'he') {
  if (i18next.isInitialized) {
    i18next.changeLanguage(language);
    return;
  }
  i18next.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      he: { translation: he },
    },
    lng: language,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    pluralSeparator: '_',
  });
}

export default i18next;
