import type { TFunction } from 'i18next';
import { CATEGORIES } from '@/constants/categories';
import { knownSubscriptionCategory } from '@/constants/subscriptionCategories';
import { CreditStatus } from '@/types/creditTypes';
import { SubscriptionStatus } from '@/types/subscriptionTypes';
import { WarrantyStatus } from '@/types/warrantyTypes';
import type { Feature } from '@/stores/syncStore';
import { getDocumentTypeLabel } from './documentUtils';
import type { HomeLists } from './homeTimeline';
import { getOccasionTitle } from './occasionTitle';
import { matchesSearch } from './search';
import { getWarrantyDisplayName, isWarrantyExpired } from './warrantyUtils';

export interface SearchHit {
  feature: Feature;
  id: string;
  title: string;
  subtitle: string;
  href: string;
  /** Used, cancelled, ended: listed after the rest. */
  past: boolean;
}

/** Enough to find something; a longer list is refined by typing more. */
export const SEARCH_LIMIT = 30;

/** The order the kinds are listed in, as in the sidebar. */
const ORDER: Feature[] = ['credits', 'subscriptions', 'occasions', 'warranties', 'documents'];

/**
 * Every item of the five lists that matches the query, in the same fields each
 * list's own search looks at, including items in the history. The wide window's
 * search (⌘K). An empty query finds nothing.
 */
export function searchEverything(lists: HomeLists, query: string, t: TFunction, language: string): SearchHit[] {
  if (!query.trim()) return [];
  const hits: SearchHit[] = [];

  for (const c of lists.credits) {
    if (matchesSearch(query, [c.storeName, c.notes])) {
      hits.push({ feature: 'credits', id: c.id, title: c.storeName, subtitle: t(`category.${CATEGORIES.some((x) => x.id === c.category) ? c.category : 'other'}`), href: `/credit/${c.id}`, past: c.status !== CreditStatus.ACTIVE });
    }
  }
  for (const s of lists.subscriptions) {
    if (matchesSearch(query, [s.serviceName, s.notes])) {
      hits.push({ feature: 'subscriptions', id: s.id, title: s.serviceName, subtitle: t(`subscriptions.category.${knownSubscriptionCategory(s.category)}`), href: `/subscription/${s.id}`, past: s.status !== SubscriptionStatus.ACTIVE });
    }
  }
  for (const o of lists.occasions) {
    if (matchesSearch(query, [o.name, o.nameNote, o.customLabel, t(`occasions.types.${o.type}`), o.notes])) {
      hits.push({ feature: 'occasions', id: o.id, title: getOccasionTitle(o, t), subtitle: t(`occasions.types.${o.type}`), href: `/occasion/${o.id}`, past: false });
    }
  }
  for (const w of lists.warranties) {
    const product = getWarrantyDisplayName(w, language);
    if (matchesSearch(query, [w.storeName, product, w.brand, w.model, w.notes])) {
      hits.push({
        feature: 'warranties', id: w.id, title: product || w.storeName, subtitle: product ? w.storeName : '',
        href: `/warranty/${w.id}`, past: w.status !== WarrantyStatus.ACTIVE || isWarrantyExpired(w),
      });
    }
  }
  for (const d of lists.documents) {
    const type = getDocumentTypeLabel(d, t);
    if (matchesSearch(query, [d.ownerName, type, d.typeDetail, d.insurer, d.notes, ...(d.files ?? []).map((f) => f.name)])) {
      hits.push({ feature: 'documents', id: d.id, title: d.ownerName ? `${type} · ${d.ownerName}` : type, subtitle: d.insurer ?? '', href: `/document/${d.id}`, past: false });
    }
  }

  return hits
    .sort((a, b) => Number(a.past) - Number(b.past) || ORDER.indexOf(a.feature) - ORDER.indexOf(b.feature))
    .slice(0, SEARCH_LIMIT);
}
