import { ISRAELI_STORES, getCategoryForStore } from '@/data/israeliStores';

describe('the store suggestions', () => {
  it('name each store once', () => {
    expect(ISRAELI_STORES.filter((name, i) => ISRAELI_STORES.indexOf(name) !== i)).toEqual([]);
  });

  it('know the loadable gift cards, as gift cards', () => {
    for (const name of ['תמורה', 'שלך', 'גיפטא', 'התו המלא', 'תו פלוס', 'תו הזהב', 'Love Card', 'Maximum Shopping']) {
      expect(ISRAELI_STORES).toContain(name);
      expect(getCategoryForStore(name)).toBe('finance');
    }
  });
});
