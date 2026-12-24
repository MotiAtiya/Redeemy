import { amountForName, photoFileName, safeFileName } from '@/lib/photoFileName';

describe('amountForName', () => {
  it('drops .00 and keeps agorot', () => {
    expect(amountForName(25000, '₪')).toBe('₪250');
    expect(amountForName(9990, '₪')).toBe('₪99.90');
    expect(amountForName(125000, '$')).toBe('$1,250');
  });
});

describe('safeFileName', () => {
  it('keeps Hebrew, the shekel sign and commas', () => {
    expect(safeFileName('זיכוי זארה ₪1,250')).toBe('זיכוי זארה ₪1,250');
  });

  it('removes what file systems refuse', () => {
    expect(safeFileName('H&M: "Summer" sale?')).toBe('H&M Summer sale');
    expect(safeFileName('אחריות מקרר/מקפיא')).toBe('אחריות מקרר-מקפיא');
    expect(safeFileName('a<b>c*d|e\\f')).toBe('a b c d-e-f');
  });

  it('turns Hebrew quote marks into gershayim and geresh', () => {
    expect(safeFileName('זיכוי שופרסל בע"מ')).toBe('זיכוי שופרסל בע\u05f4מ');
    expect(safeFileName("זיכוי צ'יפס")).toBe('זיכוי צ\u05f3יפס');
  });

  it('removes direction marks, dots at the ends and extra spaces', () => {
    expect(safeFileName('\u200f  ..זיכוי   זארה.. ')).toBe('זיכוי זארה');
    expect(safeFileName('a\nb')).toBe('ab');
  });

  it('cuts a long name and never returns an empty one', () => {
    const name = safeFileName('א'.repeat(79) + ' ב');
    expect(name).toBe('א'.repeat(79));
    expect(safeFileName('???')).toBe('Redeemy');
    expect(safeFileName('')).toBe('Redeemy');
  });
});

describe('photoFileName', () => {
  it('names one photo by its item alone', () => {
    expect(photoFileName('זיכוי זארה ₪250', { number: 1, total: 1, label: 'תמונה 1' })).toBe('זיכוי זארה ₪250');
  });

  it('numbers photos when there are several', () => {
    expect(photoFileName('זיכוי זארה ₪250', { number: 2, total: 3, label: 'תמונה 2' })).toBe('זיכוי זארה ₪250 - תמונה 2');
  });
});
