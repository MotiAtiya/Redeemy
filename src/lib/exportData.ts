import type { TFunction } from 'i18next';
import type { HomeLists } from './homeTimeline';
import { normalizeTimestamp } from './dateUtils';
import { getDocumentExpirationDate, getDocumentTypeLabel } from './documentUtils';
import { formatOccasionHebrewDate } from './hebrewDate';
import { getOccasionTitle } from './occasionTitle';
import { getRegularAmountAgorot } from './subscriptionUtils';
import { getWarrantyDisplayName } from './warrantyUtils';
import { SubscriptionBillingCycle } from '@/types/subscriptionTypes';

/**
 * Everything the user has, as one CSV file a spreadsheet opens: one row per
 * item, every kind and status, with links to its photos and files. Amounts are
 * in whole units with the currency beside them; dates as YYYY-MM-DD.
 */

const COLUMNS = ['kind', 'name', 'details', 'date', 'amount', 'currency', 'status', 'notes', 'link', 'files'] as const;
type Row = Partial<Record<(typeof COLUMNS)[number], string>>;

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

function urls(item: { images?: { url: string }[]; imageUrl?: string; files?: { url: string }[] }): string {
  const images = item.images?.length ? item.images.map((i) => i.url) : item.imageUrl ? [item.imageUrl] : [];
  return [...images, ...(item.files ?? []).map((f) => f.url)].join(' ');
}

/** Quotes every cell, so commas, quotes and line breaks in notes stay inside it. */
function cell(value: string | undefined): string {
  return `"${(value ?? '').replace(/"/g, '""')}"`;
}

export function buildExportRows(lists: HomeLists, t: TFunction, language: string): Row[] {
  const status = (s: string | undefined) => (s ? t(`export.status.${s}`, { defaultValue: s }) : '');
  return [
    ...lists.credits.map((c): Row => ({
      kind: t('home.add.credit'),
      name: c.storeName,
      details: t(`category.${c.category}`, { defaultValue: c.category }),
      date: isoDay(c.expirationDate),
      amount: amount(c.amount),
      currency: c.currency ?? 'ILS',
      status: status(c.status),
      notes: c.notes,
      link: c.link,
      files: urls(c),
    })),
    ...lists.subscriptions.map((s): Row => ({
      kind: t('home.add.subscription'),
      name: s.serviceName,
      details: t(s.isFree ? 'export.cycle.free' : s.billingCycle === SubscriptionBillingCycle.ANNUAL ? 'export.cycle.annual' : 'export.cycle.monthly'),
      date: isoDay(s.billingCycle === SubscriptionBillingCycle.ANNUAL ? s.nextBillingDate : s.commitmentEndDate),
      amount: amount(getRegularAmountAgorot(s)),
      currency: s.isFree ? '' : s.currency ?? 'ILS',
      status: status(s.status),
      notes: s.notes,
      link: s.link,
    })),
    ...lists.warranties.map((w): Row => {
      const product = getWarrantyDisplayName(w, language);
      return {
        kind: t('home.add.warranty'),
        name: product || w.storeName,
        details: [product ? w.storeName : '', w.brand, w.model].filter(Boolean).join(' · '),
        date: w.noExpiry ? '' : isoDay(w.expirationDate),
        status: status(w.status),
        notes: w.notes,
        link: w.link,
        files: urls(w),
      };
    }),
    ...lists.documents.map((d): Row => ({
      kind: t('home.add.document'),
      name: getDocumentTypeLabel(d, t),
      details: d.ownerName,
      date: isoDay(getDocumentExpirationDate(d)),
      notes: d.notes,
      link: d.link,
      files: urls(d),
    })),
    ...lists.occasions.map((o): Row => ({
      kind: t('home.add.occasion'),
      name: getOccasionTitle(o, t),
      details: o.useHebrewDate ? formatOccasionHebrewDate(o) : '',
      date: isoDay(o.eventDate),
      notes: o.notes,
    })),
  ];
}

export function buildExportCsv(lists: HomeLists, t: TFunction, language: string): string {
  const header = COLUMNS.map((c) => cell(t(`export.column.${c}`))).join(',');
  const lines = buildExportRows(lists, t, language).map((row) => COLUMNS.map((c) => cell(row[c])).join(','));
  // The byte order mark tells Excel the file is UTF-8, or Hebrew comes out garbled
  return '\uFEFF' + [header, ...lines].join('\r\n') + '\r\n';
}

export function exportFileName(now: Date = new Date()): string {
  return `redeemy-${isoDay(now)}.csv`;
}
