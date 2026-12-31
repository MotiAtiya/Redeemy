import { MAX_PDF_NAME, pdfBaseName, pdfNameFrom } from '@/lib/pdfName';
import { renamedFiles, updateStoredNames } from '@/lib/fileUpload';
import { updateMetadata } from 'firebase/storage';

jest.mock('@/lib/firebase', () => ({ storage: {} }));
jest.mock('firebase/storage', () => ({ ref: jest.fn((_s, url) => url), getDownloadURL: jest.fn(), deleteObject: jest.fn(), updateMetadata: jest.fn() }));
jest.mock('@/lib/eventLog', () => ({ logEvent: jest.fn() }));

describe('the name of a PDF', () => {
  it('is edited without its ending', () => {
    expect(pdfBaseName('פוליסה 2026.pdf')).toBe('פוליסה 2026');
    expect(pdfBaseName('scan.PDF')).toBe('scan');
  });

  it('always ends in .pdf, once', () => {
    expect(pdfNameFrom('ביטוח מקיף', 'scan.pdf')).toBe('ביטוח מקיף.pdf');
    expect(pdfNameFrom('ביטוח מקיף.PDF ', 'scan.pdf')).toBe('ביטוח מקיף.pdf');
  });

  it('drops what a file name cannot have, and keeps Hebrew quotes', () => {
    expect(pdfNameFrom(' חובה/מקיף:  2026 ', 'x.pdf')).toBe('חובה מקיף 2026.pdf');
    expect(pdfNameFrom('דו״ח', 'x.pdf')).toBe('דו״ח.pdf');
  });

  it('stays as it was when nothing usable was typed', () => {
    for (const typed of ['', '  ', '.pdf', '///', '..']) expect(pdfNameFrom(typed, 'scan.pdf')).toBe('scan.pdf');
  });

  it('is not endless', () => {
    expect(pdfNameFrom('א'.repeat(300), 'x.pdf')).toHaveLength(MAX_PDF_NAME + 4);
  });
});

describe('renaming a stored PDF', () => {
  const a = { url: 'a', name: 'a.pdf', size: 1 };
  const b = { url: 'b', name: 'b.pdf', size: 1 };

  it('is noticed only for the one that changed', () => {
    const renamed = { ...b, name: 'פוליסה.pdf' };
    expect(renamedFiles([a, b], [{ type: 'existing', file: a }, { type: 'existing', file: renamed }])).toEqual([renamed]);
    expect(renamedFiles([a, b], [{ type: 'existing', file: a }])).toEqual([]);
  });

  it('gives the download the new name, and a failure does not throw', async () => {
    (updateMetadata as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    await updateStoredNames([{ ...a, name: 'פוליסה.pdf' }]);
    expect(updateMetadata).toHaveBeenCalledWith('a', { contentDisposition: `inline; filename*=UTF-8''${encodeURIComponent('פוליסה.pdf')}` });
  });
});
