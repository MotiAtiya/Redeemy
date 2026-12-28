import i18n, { initI18n, resolveLanguage } from '@/lib/i18n';
import he from '@/locales/he.json';
import en from '@/locales/en.json';

const mockLocale = { languageCode: 'he' };
jest.mock('expo-localization', () => ({ getLocales: () => [mockLocale] }));
jest.mock('@/lib/rtl', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Tree = { [key: string]: string | Tree };
const flatten = (tree: Tree, prefix = ''): string[] =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [prefix + key] : flatten(value, `${prefix}${key}.`),
  );
const pluralStems = (keys: string[]) =>
  keys.filter((key) => key.endsWith('_other')).map((key) => key.replace(/_other$/, ''));

describe('plural forms', () => {
  beforeAll(() => initI18n('he'));

  // Hebrew has a form for two. Browsers ask for it, and a missing form falls back
  // to English. Older iOS versions also ask for "many" (10, 20, 30…).
  it.each(pluralStems(flatten(he as Tree)))('%s has every Hebrew form', (stem) => {
    const keys = flatten(he as Tree);
    for (const form of ['one', 'two', 'many', 'other']) expect(keys).toContain(`${stem}_${form}`);
    for (const count of [1, 2, 3, 10, 20]) {
      expect(i18n.t(stem, { count, date: '', price: '' })).toMatch(/[\u05d0-\u05ea]/);
    }
    expect(i18n.t(stem, { count: 2, date: '', price: '' })).not.toContain('2');
  });

  it('English has the same counted texts', () => {
    expect(pluralStems(flatten(en as Tree)).sort()).toEqual(pluralStems(flatten(he as Tree)).sort());
  });

  it.each([
    ['timeLeft.duration.day', 'יומיים'],
    ['timeLeft.duration.yearAlmost', 'כמעט שנתיים'],
    ['occasions.yearsCount', 'שנתיים'],
    ['stores.activeCredits', 'שני זיכויים פעילים'],
  ])('%s for two', (key, expected) => {
    expect(i18n.t(key, { count: 2 })).toBe(expected);
  });
});

// "ל-Netflix" is right, "ל-פרטנר" is not: before a Hebrew word the letter joins it.
// A name may be either, so no Hebrew text puts a prefix letter before a name.
it('no Hebrew text joins a prefix letter to a name', () => {
  const texts = flatten(he as Tree).map((key) => key.split('.').reduce<string | Tree>((node, k) => (node as Tree)[k], he as Tree) as string);
  expect(texts.filter((text) => /(^|[\s"])[בלמהוכש]-\{\{(?!count|date|amount|price|day)/.test(text))).toEqual([]);
});

describe('resolveLanguage', () => {
  it.each([['he', 'he'], ['iw', 'he'], ['en', 'en'], ['fr', 'en']])('device language %s → %s', (code, expected) => {
    mockLocale.languageCode = code;
    expect(resolveLanguage('system')).toBe(expected);
  });
});
