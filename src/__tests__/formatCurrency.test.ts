import { compareAmounts, formatCurrency, formatTotalsShort, parseAmountToAgot, sumByCurrency } from '@/lib/formatCurrency';
import { parseAmountToAgot as parseFromConstants } from '@/constants/currencies';

// ---------------------------------------------------------------------------
// formatCurrency
// ---------------------------------------------------------------------------

it('compareAmounts: shekels first, then each currency by itself, high to low', () => {
  const amounts = [{ amount: 900, currency: 'USD' }, { amount: 100 }, { amount: 500, currency: 'EUR' }, { amount: 300, currency: 'ILS' }, { amount: 1000, currency: 'USD' }];
  expect(amounts.sort(compareAmounts).map((a) => a.amount)).toEqual([300, 100, 500, 1000, 900]);
});

describe('formatCurrency', () => {
  it('formats whole shekel amounts', () => {
    expect(formatCurrency(5000, '₪')).toBe('₪50.00');
    expect(formatCurrency(100, '₪')).toBe('₪1.00');
    expect(formatCurrency(10000, '₪')).toBe('₪100.00');
  });

  it('formats amounts with agorot', () => {
    expect(formatCurrency(5050, '₪')).toBe('₪50.50');
    expect(formatCurrency(101, '₪')).toBe('₪1.01');
    expect(formatCurrency(999, '₪')).toBe('₪9.99');
  });

  it('formats zero', () => {
    expect(formatCurrency(0, '₪')).toBe('₪0.00');
  });

  it('formats large amounts', () => {
    expect(formatCurrency(100000, '₪')).toBe('₪1,000.00');
    expect(formatCurrency(999999, '₪')).toBe('₪9,999.99');
  });

  it('uses the provided symbol', () => {
    expect(formatCurrency(5000, '$')).toBe('$50.00');
    expect(formatCurrency(5000, '€')).toBe('€50.00');
    expect(formatCurrency(5000, '£')).toBe('£50.00');
  });

  it('always includes two decimal places', () => {
    expect(formatCurrency(200, '₪')).toMatch(/₪\d+\.\d{2}$/);
  });
});

// ---------------------------------------------------------------------------
// parseAmountToAgot
// ---------------------------------------------------------------------------

describe('parseAmountToAgot', () => {
  it('parses whole numbers', () => {
    expect(parseAmountToAgot('50')).toBe(5000);
    expect(parseAmountToAgot('1')).toBe(100);
    expect(parseAmountToAgot('100')).toBe(10000);
  });

  it('parses decimal amounts', () => {
    expect(parseAmountToAgot('50.50')).toBe(5050);
    expect(parseAmountToAgot('1.99')).toBe(199);
    expect(parseAmountToAgot('9.99')).toBe(999);
  });

  it('strips non-numeric characters (e.g. currency symbol)', () => {
    expect(parseAmountToAgot('₪50')).toBe(5000);
    expect(parseAmountToAgot('$100')).toBe(10000);
  });

  it('handles rounding correctly', () => {
    // 0.1 + 0.2 floating point edge case
    expect(parseAmountToAgot('0.10')).toBe(10);
    expect(parseAmountToAgot('0.30')).toBe(30);
  });

  it('returns NaN for zero', () => {
    expect(parseAmountToAgot('0')).toBeNaN();
  });

  it('returns NaN for negative values', () => {
    expect(parseAmountToAgot('-50')).toBeNaN();
  });

  it('returns NaN for empty string', () => {
    expect(parseAmountToAgot('')).toBeNaN();
  });

  it('returns NaN for non-numeric strings', () => {
    expect(parseAmountToAgot('abc')).toBeNaN();
    expect(parseAmountToAgot('--')).toBeNaN();
  });

  it('is reversible with formatCurrency', () => {
    const original = 7550;
    const formatted = formatCurrency(original, '₪'); // '₪75.50'
    const stripped = formatted.replace('₪', '');
    expect(parseAmountToAgot(stripped)).toBe(original);
  });
});

describe('parseAmountToAgot — separators', () => {
  it.each([
    ['1,500', 150000],
    ['49,90', 4990],
    ['49.90', 4990],
    ['49,9', 4990],
    ['1,234.56', 123456],
    ['1.234,56', 123456],
    ['1,234,567', 123456700],
    ['1.234.567', 123456700],
    ['1500', 150000],
    ['.5', 50],
    ['5.', 500],
    [' ₪ 1,500.00 ', 150000],
    ['\u200f49.90 ₪', 4990],
  ])('%s', (input, expected) => {
    expect(parseAmountToAgot(input)).toBe(expected);
  });

  it.each([
    '0.001', '0.00', '0,00', '.', ',', '1,50,0', '12,34.5', '1.2.3', '1,23,456', '1234,500', '0,500',
    '1.500', // 1.5 or 1500 — the user has to decide
    '12abc', '1 2', '1e5', '+5', '5-', '₪', 'Infinity',
  ])('rejects %s', (input) => {
    expect(parseAmountToAgot(input)).toBeNaN();
  });

  it('reads back every price the edit screens fill in', () => {
    for (let agot = 1; agot < 200_000; agot += 7) {
      expect(parseAmountToAgot((agot / 100).toFixed(2))).toBe(agot);
    }
  });

  it('is the same parser in constants/currencies', () => {
    expect(parseFromConstants).toBe(parseAmountToAgot);
  });
});

describe('sumByCurrency', () => {
  it('never mixes currencies, and treats a missing one as ILS', () => {
    expect(sumByCurrency([
      { currency: 'USD', amount: 10000 },
      { currency: 'ILS', amount: 5000 },
      { amount: 100 },
    ])).toEqual({ USD: 10000, ILS: 5100 });
  });
});

describe('formatTotalsShort', () => {
  const symbols = { ILS: '₪', USD: '$' };

  it('drops agorot from 1,000 up and from whole amounts, one string per currency', () => {
    expect(formatTotalsShort({ ILS: 618590, USD: 10000 }, symbols)).toEqual(['₪6,186', '$100']);
  });

  it('puts shekels first, whatever order the items came in', () => {
    expect(formatTotalsShort({ USD: 500, EUR: 700, ILS: 1000 }, symbols)).toEqual(['₪10', 'EUR7', '$5']);
  });

  it('keeps agorot under 1,000', () => {
    expect(formatTotalsShort({ ILS: 7820 }, symbols)).toEqual(['₪78.20']);
  });

  it('leaves out currencies with nothing', () => {
    expect(formatTotalsShort({ ILS: 0, USD: 500 }, symbols)).toEqual(['$5']);
  });
});
