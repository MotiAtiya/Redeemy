import { linkHost, linkSummary, normalizeLink, splitLinks } from '@/lib/links';

describe('normalizeLink', () => {
  it('keeps http and https addresses', () => {
    expect(normalizeLink('https://www.netflix.com/cancelplan')).toBe('https://www.netflix.com/cancelplan');
    expect(normalizeLink(' http://buyme.co.il/abc?x=1 ')).toBe('http://buyme.co.il/abc?x=1');
  });

  it('adds https to an address without a scheme', () => {
    expect(normalizeLink('www.gov.il')).toBe('https://www.gov.il');
    expect(normalizeLink('buyme.co.il/voucher/123')).toBe('https://buyme.co.il/voucher/123');
  });

  it('refuses other schemes and things that are not addresses', () => {
    expect(normalizeLink('javascript:alert(1)')).toBeNull();
    expect(normalizeLink('mailto:a@b.com')).toBeNull();
    expect(normalizeLink('ftp://files.example.com')).toBeNull();
    expect(normalizeLink('netflix')).toBeNull();
    expect(normalizeLink('two words.com')).toBeNull();
    expect(normalizeLink('')).toBeNull();
  });
});

describe('linkHost', () => {
  it('shows the site without www', () => {
    expect(linkHost('https://www.buyme.co.il/voucher/1')).toBe('buyme.co.il');
    expect(linkHost('https://Account.Spotify.com:443/x')).toBe('account.spotify.com');
  });
});

describe('splitLinks', () => {
  it('leaves text without links as one part', () => {
    expect(splitLinks('קוד 1234, בתוקף עד 5.5')).toEqual([{ text: 'קוד 1234, בתוקף עד 5.5' }]);
  });

  it('finds links in Hebrew text, without the punctuation after them', () => {
    expect(splitLinks('השובר כאן: https://buyme.co.il/v/9. תודה')).toEqual([
      { text: 'השובר כאן: ' },
      { text: 'https://buyme.co.il/v/9', url: 'https://buyme.co.il/v/9' },
      { text: '. תודה' },
    ]);
  });

  it('opens www addresses with https', () => {
    expect(splitLinks('www.max.co.il')).toEqual([{ text: 'www.max.co.il', url: 'https://www.max.co.il' }]);
  });

  it('drops a closing bracket that belongs to the sentence, keeps one the address opened', () => {
    expect(splitLinks('(ראו www.a.com)')[1]).toEqual({ text: 'www.a.com', url: 'https://www.a.com' });
    expect(splitLinks('https://en.wikipedia.org/wiki/X_(y)')[0].text).toBe('https://en.wikipedia.org/wiki/X_(y)');
  });

  it('finds several links', () => {
    expect(splitLinks('a https://x.com b www.y.org').filter((p) => p.url).map((p) => p.url)).toEqual([
      'https://x.com',
      'https://www.y.org',
    ]);
  });
});

describe('linkSummary', () => {
  it('shows the site, "none" when empty, and nothing (missing) for a wrong address', () => {
    expect(linkSummary('www.ksp.co.il/receipt/7', 'ללא')).toBe('ksp.co.il');
    expect(linkSummary('  ', 'ללא')).toBe('ללא');
    expect(linkSummary('ksp', 'ללא')).toBe('');
  });
});
