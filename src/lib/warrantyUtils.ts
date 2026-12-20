import { getWarrantyProductLabel } from '@/data/warrantyProductTypes';
import { WarrantyStatus, type Warranty } from '@/types/warrantyTypes';
import { hasDayPassed } from './dateUtils';
import { matchesSearch } from './search';

/** Localized product name; older records only have the name the user typed. */
export function getWarrantyDisplayName(warranty: Warranty, language: string | undefined): string {
  return getWarrantyProductLabel(warranty.productType, language) || warranty.productName || '';
}

/**
 * True when the warranty has expired. A record stays ACTIVE until the listener's
 * auto-expire marks it, so the date counts too. Valid through the whole expiry day.
 */
export function isWarrantyExpired(warranty: Warranty): boolean {
  if (warranty.status === WarrantyStatus.EXPIRED) return true;
  return (
    warranty.status === WarrantyStatus.ACTIVE &&
    !warranty.noExpiry &&
    !!warranty.expirationDate &&
    hasDayPassed(warranty.expirationDate)
  );
}

export function warrantyMatchesSearch(
  warranty: Warranty,
  query: string,
  language: string | undefined,
): boolean {
  return matchesSearch(query, [
    warranty.storeName,
    getWarrantyDisplayName(warranty, language),
    warranty.brand,
    warranty.model,
    warranty.notes,
  ]);
}
