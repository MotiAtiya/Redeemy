import type { TFunction } from 'i18next';
import type { Occasion } from '@/types/occasionTypes';

/** "יום ההולדת של נועה (אחותי)". For the 'other' type, with the user's own label. */
export function getOccasionTitle(
  occasion: Pick<Occasion, 'type' | 'name' | 'nameNote' | 'customLabel'>,
  t: TFunction,
): string {
  const name = occasion.nameNote ? `${occasion.name} (${occasion.nameNote})` : occasion.name;
  return t(`occasions.heroTitle.${occasion.type}`, { name, label: occasion.customLabel ?? '' });
}

/** A Gregorian day without its year: "3 בדצמבר". */
export function formatGregorianDayMonth(date: Date, t: TFunction): string {
  return t('occasions.gregorianDayMonth', { day: date.getDate(), month: t(`home.month.${date.getMonth()}`) });
}
