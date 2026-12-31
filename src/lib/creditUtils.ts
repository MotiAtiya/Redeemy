import { DEFAULT_CATEGORY_ID } from '@/constants/categories';
import { getCategoryForStore } from '@/data/israeliStores';
import { CreditStatus, type Credit } from '@/types/creditTypes';
import { addMonths, startOfDay } from './dateUtils';
import { compareAmounts } from './formatCurrency';
import { matchesSearch } from './search';

// ---------------------------------------------------------------------------
// Sort
// ---------------------------------------------------------------------------

export type HomeSortKey = 'expiration' | 'amount' | 'storeName' | 'createdAt';
export type HistorySortKey = 'redeemedAt' | 'storeName' | 'amount';
export type HistoryDateRange = 'thisMonth' | 'last3Months' | 'thisYear' | 'allTime';

export function sortCreditsHome(credits: Credit[], key: HomeSortKey): Credit[] {
  return [...credits].sort((a, b) => {
    switch (key) {
      case 'expiration': {
        if (!a.expirationDate && !b.expirationDate) return 0;
        if (!a.expirationDate) return 1; // no expiry sorts last
        if (!b.expirationDate) return -1;
        return new Date(a.expirationDate).getTime() - new Date(b.expirationDate).getTime();
      }
      case 'amount':
        return compareAmounts(a, b);
      case 'storeName':
        return a.storeName.localeCompare(b.storeName);
      case 'createdAt':
        return new Date(b.createdAt as Date).getTime() - new Date(a.createdAt as Date).getTime();
    }
  });
}

export function sortCreditsHistory(credits: Credit[], key: HistorySortKey): Credit[] {
  return [...credits].sort((a, b) => {
    switch (key) {
      case 'redeemedAt': {
        // Use expiredAt for expired credits, redeemedAt for redeemed credits
        const aDate = a.redeemedAt ?? a.expiredAt;
        const bDate = b.redeemedAt ?? b.expiredAt;
        const aT = aDate ? new Date(aDate as Date).getTime() : 0;
        const bT = bDate ? new Date(bDate as Date).getTime() : 0;
        return bT - aT;
      }
      case 'storeName':
        return a.storeName.localeCompare(b.storeName);
      case 'amount':
        return compareAmounts(a, b);
    }
  });
}

// ---------------------------------------------------------------------------
// Filter by date range (history screen)
// ---------------------------------------------------------------------------

export function dateRangeStart(range: HistoryDateRange): Date {
  const now = new Date();
  switch (range) {
    case 'thisMonth':
      return new Date(now.getFullYear(), now.getMonth(), 1);
    case 'last3Months':
      return startOfDay(addMonths(now, -3));
    case 'thisYear':
      return new Date(now.getFullYear(), 0, 1);
    case 'allTime':
      return new Date(0);
  }
}

export function filterHistoryCredits(
  credits: Credit[],
  searchQuery: string,
  dateRange: HistoryDateRange,
  selectedCategories: string[]
): Credit[] {
  const rangeStart = dateRangeStart(dateRange);
  let result = credits.filter(
    (c) => c.status === CreditStatus.REDEEMED || c.status === CreditStatus.EXPIRED
  );

  result = result.filter((c) => {
    const date = c.redeemedAt ?? c.expiredAt;
    if (!date) return false;
    return new Date(date as Date) >= rangeStart;
  });

  result = result.filter((c) => matchesSearch(searchQuery, [c.storeName, c.notes]));

  if (selectedCategories.length > 0) {
    result = result.filter((c) => selectedCategories.includes(c.category));
  }

  return result;
}

export function filterActiveCredits(
  credits: Credit[],
  searchQuery: string,
  selectedCategory: string | null
): Credit[] {
  let result = credits.filter((c) => c.status === CreditStatus.ACTIVE);

  result = result.filter((c) => matchesSearch(searchQuery, [c.storeName, c.notes]));

  if (selectedCategory) {
    result = result.filter((c) => c.category === selectedCategory);
  }

  return result;
}

/** What this user chose for the store last time, or the usual category of a known store. */
export function guessCreditCategory(storeName: string, credits: Credit[]): string {
  const name = storeName.trim().toLowerCase();
  if (!name) return DEFAULT_CATEGORY_ID;
  const [latest] = credits
    .filter((c) => c.storeName.trim().toLowerCase() === name)
    .sort((a, b) => new Date(b.createdAt as Date).getTime() - new Date(a.createdAt as Date).getTime());
  return latest?.category ?? getCategoryForStore(name) ?? DEFAULT_CATEGORY_ID;
}
