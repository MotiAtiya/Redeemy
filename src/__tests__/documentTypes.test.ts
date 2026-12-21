import { DOCUMENT_CATEGORIES, DOCUMENT_TYPES, documentTypeInfo, documentTypesIn } from '@/constants/documentTypes';
import { getDocumentTypeLabel } from '@/lib/documentUtils';
import { formatFileSize, removedFiles } from '@/lib/fileUpload';
import { normalizeLink } from '@/lib/links';
import en from '@/locales/en.json';
import he from '@/locales/he.json';
import type { DocumentType } from '@/types/documentTypes';

jest.mock('@/lib/firebase', () => ({ storage: {} }));
jest.mock('firebase/storage', () => ({ ref: jest.fn(), getDownloadURL: jest.fn(), deleteObject: jest.fn() }));
jest.mock('@/lib/eventLog', () => ({ logEvent: jest.fn() }));

const types = Object.keys(DOCUMENT_TYPES) as DocumentType[];

describe('the document catalog', () => {
  it.each([['he', he], ['en', en]] as const)('has every text in %s', (_lang, strings) => {
    for (const type of types) {
      expect(strings.documents.types[type]).toBeTruthy();
      expect(strings.addDocument.typeDetail.placeholder[type]).toBeTruthy();
      const early = DOCUMENT_TYPES[type].earlyReminderDays;
      if (early) expect((strings.reminders.document.early as Record<string, string>)[type]).toContain('{{name}}');
    }
    for (const { category } of DOCUMENT_CATEGORIES) {
      expect(strings.documents.categories[category]).toBeTruthy();
      expect(strings.documents.categoryExamples[category]).toBeTruthy();
    }
  });

  it('puts every type in a known category, and offers each category something', () => {
    const categories = DOCUMENT_CATEGORIES.map((c) => c.category);
    for (const type of types) expect(categories).toContain(DOCUMENT_TYPES[type].category);
    for (const category of categories) expect(documentTypesIn(category).length).toBeGreaterThan(0);
  });

  it('offers the old "licence" only to an item that already has it', () => {
    expect(documentTypesIn('vehicle')).not.toContain('license');
    expect(documentTypesIn('vehicle', 'license')).toContain('license');
    expect(documentTypesIn('vehicle')).toEqual(['driving_license', 'vehicle_license', 'car_insurance']);
  });

  it('keeps "other" alone in its category, so its form goes straight to the name', () => {
    expect(documentTypesIn('other')).toEqual(['other']);
  });

  it('asks for a date only where there is one to ask', () => {
    expect(DOCUMENT_TYPES.rental_contract).toMatchObject({ expiry: 'ask', date: 'start', owner: 'property' });
    expect(DOCUMENT_TYPES.bank_account_letter).toMatchObject({ expiry: 'none', date: 'issued' });
    expect(DOCUMENT_TYPES.birth_certificate.expiry).toBe('none');
  });

  it('reads a type from a newer version as "other"', () => {
    expect(documentTypeInfo('future_type' as DocumentType)).toBe(DOCUMENT_TYPES.other);
  });
});

describe('document labels', () => {
  const t = ((key: string) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], he)) as never;

  it('use the type, the custom name, and the detail', () => {
    expect(getDocumentTypeLabel({ type: 'car_insurance', typeDetail: 'מקיף' }, t)).toBe('ביטוח רכב (מקיף)');
    expect(getDocumentTypeLabel({ type: 'other', customTypeName: 'תעודת עובד' }, t)).toBe('תעודת עובד');
    expect(getDocumentTypeLabel({ type: 'other' }, t)).toBe('אחר');
  });

  it('keep the old "licence" readable', () => {
    expect(getDocumentTypeLabel({ type: 'license', typeDetail: 'נשק' }, t)).toBe('רישיון (נשק)');
  });

  it('never show a raw key for a type from a newer version', () => {
    expect(getDocumentTypeLabel({ type: 'future_type' as DocumentType }, t)).toBe('אחר');
    expect(getDocumentTypeLabel({ type: 'future_type' as DocumentType, customTypeName: 'X' }, t)).toBe('X');
  });
});

describe('PDF helpers', () => {
  it('serves the qpdf WebAssembly of the installed version', () => {
    // An upgrade of @neslinesli93/qpdf-wasm needs a new copy in public/vendor (see pdfUnlock.web.ts)
    const { readFileSync } = jest.requireActual<typeof import('fs')>('fs');
    const { version } = jest.requireActual<{ version: string }>('@neslinesli93/qpdf-wasm/package.json');
    const served = readFileSync(`${__dirname}/../../public/vendor/qpdf-${version}.wasm`);
    const installed = readFileSync(require.resolve('@neslinesli93/qpdf-wasm/dist/qpdf.wasm'));
    expect(served.equals(installed)).toBe(true);
  });

  it('links renewals to https pages, only for types that expire', () => {
    const withLink = Object.values(DOCUMENT_TYPES).filter((info) => info.renewalUrl);
    expect(withLink.length).toBeGreaterThan(0);
    for (const info of withLink) {
      expect(info.expiry).toBe('ask');
      expect(normalizeLink(info.renewalUrl!)).toBe(info.renewalUrl);
      expect(info.renewalUrl!.startsWith('https://')).toBe(true);
    }
  });

  it('finds the PDFs a form took off', () => {
    const a = { url: 'a', name: 'a.pdf', size: 1 };
    const b = { url: 'b', name: 'b.pdf', size: 1 };
    expect(removedFiles([a, b], [{ type: 'existing', file: a }])).toEqual([b]);
  });

  it('writes sizes people can read', () => {
    expect(formatFileSize(2.5 * 1024 * 1024, 'en')).toBe('2.5 MB');
    expect(formatFileSize(830 * 1024, 'en')).toBe('830 KB');
    expect(formatFileSize(10, 'en')).toBe('1 KB');
  });
});
