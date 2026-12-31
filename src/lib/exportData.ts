import type { TFunction } from 'i18next';
import type { HomeLists } from './homeTimeline';
import { normalizeTimestamp } from './dateUtils';
import { getDocumentExpirationDate, getDocumentSubtitle, getDocumentTypeLabel } from './documentUtils';
import { formatOccasionHebrewDate } from './hebrewDate';
import { getOccasionTitle } from './occasionTitle';
import { getRegularAmountAgorot } from './subscriptionUtils';
import { getWarrantyDisplayName } from './warrantyUtils';
import { SubscriptionBillingCycle } from '@/types/subscriptionTypes';

/**
 * Everything the user has, as one CSV file a spreadsheet opens: one row per
 * item, every kind and status, with links to its photos and files. Amounts are
 * in whole units with the currency beside them; dates as YYYY-MM-DD.
 *
 * In the browser the table goes into a ZIP with the photos and PDFs themselves
 * (planExportArchive), and its files column names them inside the ZIP.
 */

const COLUMNS = ['kind', 'name', 'details', 'date', 'amount', 'currency', 'status', 'notes', 'link', 'files'] as const;
type Row = Partial<Record<(typeof COLUMNS)[number], string>>;

/** A photo or PDF of an item. */
interface Attachment {
  url: string;
  /** A PDF keeps the name it was uploaded with. */
  name?: string;
}

/** A row before its files column is written, with the item's folder in the ZIP. */
type DraftRow = Omit<Row, 'files'> & { folder?: 'credit' | 'warranty' | 'document'; attachments: Attachment[] };

function isoDay(value: unknown): string {
  const date = normalizeTimestamp(value);
  if (!date) return '';
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
}

function amount(agorot: number | undefined): string {
  return agorot ? (agorot / 100).toFixed(2) : '';
}

function attachmentsOf(item: { images?: { url: string }[]; imageUrl?: string; files?: { url: string; name?: string }[] }): Attachment[] {
  const images = item.images?.length ? item.images.map((i) => i.url) : item.imageUrl ? [item.imageUrl] : [];
  return [...images.map((url) => ({ url })), ...(item.files ?? []).map((f) => ({ url: f.url, name: f.name }))];
}

/** Quotes every cell, so commas, quotes and line breaks in notes stay inside it. */
function cell(value: string | undefined): string {
  return `"${(value ?? '').replace(/"/g, '""')}"`;
}

function draftRows(lists: HomeLists, t: TFunction, language: string): DraftRow[] {
  const status = (s: string | undefined) => (s ? t(`export.status.${s}`, { defaultValue: s }) : '');
  return [
    ...lists.credits.map((c): DraftRow => ({
      kind: t('home.add.credit'),
      name: c.storeName,
      details: t(`category.${c.category}`, { defaultValue: c.category }),
      date: isoDay(c.expirationDate),
      amount: amount(c.amount),
      currency: c.currency ?? 'ILS',
      status: status(c.status),
      notes: c.notes,
      link: c.link,
      folder: 'credit',
      attachments: attachmentsOf(c),
    })),
    ...lists.subscriptions.map((s): DraftRow => ({
      kind: t('home.add.subscription'),
      name: s.serviceName,
      details: t(s.isFree ? 'export.cycle.free' : s.billingCycle === SubscriptionBillingCycle.ANNUAL ? 'export.cycle.annual' : 'export.cycle.monthly'),
      date: isoDay(s.billingCycle === SubscriptionBillingCycle.ANNUAL ? s.nextBillingDate : s.commitmentEndDate),
      amount: amount(getRegularAmountAgorot(s)),
      currency: s.isFree ? '' : s.currency ?? 'ILS',
      status: status(s.status),
      notes: s.notes,
      link: s.link,
      attachments: [],
    })),
    ...lists.warranties.map((w): DraftRow => {
      const product = getWarrantyDisplayName(w, language);
      return {
        kind: t('home.add.warranty'),
        name: product || w.storeName,
        details: [product ? w.storeName : '', w.brand, w.model].filter(Boolean).join(' · '),
        date: w.noExpiry ? '' : isoDay(w.expirationDate),
        status: status(w.status),
        notes: w.notes,
        link: w.link,
        folder: 'warranty',
        attachments: attachmentsOf(w),
      };
    }),
    ...lists.documents.map((d): DraftRow => ({
      kind: t('home.add.document'),
      name: getDocumentTypeLabel(d, t),
      details: getDocumentSubtitle(d),
      date: isoDay(getDocumentExpirationDate(d)),
      notes: d.notes,
      link: d.link,
      folder: 'document',
      attachments: attachmentsOf(d),
    })),
    ...lists.occasions.map((o): DraftRow => ({
      kind: t('home.add.occasion'),
      name: getOccasionTitle(o, t),
      details: o.useHebrewDate ? formatOccasionHebrewDate(o) : '',
      date: isoDay(o.eventDate),
      notes: o.notes,
      attachments: [],
    })),
  ];
}

function finish({ folder: _folder, attachments, ...row }: DraftRow, files: string[]): Row {
  return { ...row, files: files.join(' ') };
}

export function buildExportRows(lists: HomeLists, t: TFunction, language: string): Row[] {
  return draftRows(lists, t, language).map((row) => finish(row, row.attachments.map((a) => a.url)));
}

function toCsv(rows: Row[], t: TFunction): string {
  const header = COLUMNS.map((c) => cell(t(`export.column.${c}`))).join(',');
  const lines = rows.map((row) => COLUMNS.map((c) => cell(row[c])).join(','));
  // The byte order mark tells Excel the file is UTF-8, or Hebrew comes out garbled
  return '\uFEFF' + [header, ...lines].join('\r\n') + '\r\n';
}

export function buildExportCsv(lists: HomeLists, t: TFunction, language: string): string {
  return toCsv(buildExportRows(lists, t, language), t);
}

export function exportFileName(now: Date = new Date(), extension: 'csv' | 'zip' = 'csv'): string {
  return `redeemy-${isoDay(now)}.${extension}`;
}

/** One photo or PDF to fetch, and where it goes in the ZIP. */
export interface ArchiveFile {
  path: string;
  url: string;
}

export interface ArchivePlan {
  files: ArchiveFile[];
  /** The table. A file that could not be fetched keeps its link instead of a path. */
  csv: (missing: ReadonlySet<string>) => string;
}

/** Characters no file system takes, and line breaks: a name stays one safe path segment. */
export function safeName(name: string): string {
  const clean = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
  return clean.slice(0, 60).trim() || '-';
}

/** "name", then "name (2)", "name (3)"…: the first one not taken yet. */
function unique(name: string, taken: Set<string>, extension = ''): string {
  let candidate = name + extension;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${name} (${n})${extension}`;
  taken.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Where every photo and PDF goes: a folder per kind, a folder per item
 * ("מסמכים/דרכון · נועה/תמונה 1.jpg"), and the table at the top.
 */
export function planExportArchive(lists: HomeLists, t: TFunction, language: string): ArchivePlan {
  const drafts = draftRows(lists, t, language);
  const files: ArchiveFile[] = [];
  // Item folders are unique within their kind's folder
  const takenFolders = new Map<string, Set<string>>();
  const paths = drafts.map((row) => {
    if (!row.folder || row.attachments.length === 0) return [];
    const kind = safeName(t(`export.folder.${row.folder}`));
    if (!takenFolders.has(kind)) takenFolders.set(kind, new Set());
    const item = unique(safeName([row.name, row.details].filter(Boolean).join(' · ')), takenFolders.get(kind)!);
    const takenFiles = new Set<string>();
    let photo = 0;
    return row.attachments.map((attachment) => {
      const name = attachment.name
        ? unique(safeName(attachment.name.replace(/\.pdf$/i, '')), takenFiles, '.pdf')
        : unique(safeName(t('export.photo', { number: ++photo })), takenFiles, '.jpg');
      const path = `${kind}/${item}/${name}`;
      files.push({ path, url: attachment.url });
      return path;
    });
  });
  return {
    files,
    csv: (missing) =>
      toCsv(
        drafts.map((row, i) => finish(row, row.attachments.map((a, j) => (missing.has(paths[i][j]) ? a.url : paths[i][j])))),
        t,
      ),
  };
}
