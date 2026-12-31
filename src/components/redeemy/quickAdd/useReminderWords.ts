import { useTranslation } from 'react-i18next';
import { HDate } from '@hebcal/core';
import { documentTypeInfo } from '@/constants/documentTypes';
import { calendarDaysUntil, normalizeTimestamp } from '@/lib/dateUtils';
import { getDocumentTypeLabel } from '@/lib/documentUtils';
import { formatDate } from '@/lib/formatDate';
import { formatHebrewDayMonth, getNextOccasionDate } from '@/lib/hebrewDate';
import { getOccasionTitle } from '@/lib/occasionTitle';
import type { ReminderItems } from '@/lib/reminders/computeReminders';
import type { Upcoming } from '@/lib/reminders/upcoming';
import { isolate } from '@/lib/textStart';
import { formatTimeUntil } from '@/lib/timeLeft';
import { getWarrantyDisplayName } from '@/lib/warrantyUtils';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

/** The user's first name, as the forms suggest it for their own papers. */
export function useFirstName(): string {
  return useAuthStore((s) => s.currentUser?.displayName?.split(' ')[0] ?? '');
}

/** What a reminder asks to do, and why then: "לחדש את הדרכון של דנה", "בעוד 6 שבועות…". */
export function useReminderWords() {
  const { t, i18n } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const me = useFirstName();
  const date = (value: Date) => formatDate(value, dateFormat);

  return ({ kind, id, purpose, date: at }: Upcoming, items: ReminderItems): { title: string; why: string } => {
    const time = formatTimeUntil(calendarDaysUntil(at), t, { capitalize: true });
    const validUntil = (end: unknown) => {
      const day = normalizeTimestamp(end);
      return day ? t('quickAdd.ticket.validUntil', { time, date: date(day) }) : time;
    };
    switch (kind) {
      case 'document': {
        const doc = items.documents.find((d) => d.id === id);
        if (!doc) break;
        const isCar = documentTypeInfo(doc.type).owner === 'vehicle';
        // Their own papers need no name, and neither does the only car
        const owner = !doc.ownerName || doc.ownerName === me || doc.ownerName === t('quickAdd.myCar')
          ? '' : t(isCar ? 'quickAdd.ticket.car' : 'quickAdd.ticket.of', { name: doc.ownerName });
        return {
          title: t(`quickAdd.ticket.document.${doc.type}`, {
            defaultValue: t('quickAdd.ticket.document.other', { type: getDocumentTypeLabel(doc, t), owner }),
            owner,
          }),
          why: doc.type === 'passport' && purpose === 'early' ? t('quickAdd.ticket.passport', { time }) : validUntil(doc.expirationDate),
        };
      }
      case 'credit': {
        const credit = items.credits.find((c) => c.id === id);
        if (!credit) break;
        return { title: t('quickAdd.ticket.credit', { name: isolate(credit.storeName) }), why: validUntil(credit.expirationDate) };
      }
      case 'warranty': {
        const warranty = items.warranties.find((w) => w.id === id);
        if (!warranty) break;
        return {
          title: t('quickAdd.ticket.warranty', { name: isolate(getWarrantyDisplayName(warranty, i18n.language) || warranty.storeName) }),
          why: validUntil(warranty.expirationDate),
        };
      }
      case 'subscription': {
        const sub = items.subscriptions.find((s) => s.id === id);
        if (!sub) break;
        return { title: t(purpose === 'review' ? 'quickAdd.ticket.review' : 'quickAdd.ticket.subscription', { name: isolate(sub.serviceName) }), why: time };
      }
      case 'occasion': {
        const occasion = items.occasions.find((o) => o.id === id);
        if (!occasion) break;
        // Reminded of when its Hebrew day begins, the evening before
        const eve = purpose === 'start';
        return {
          title: getOccasionTitle(occasion, t),
          why: eve ? t('quickAdd.ticket.evening', { time, date: formatHebrewDayMonth(new HDate(getNextOccasionDate(occasion))) }) : time,
        };
      }
      case 'club-perks':
        return { title: t('quickAdd.ticket.clubs'), why: time };
    }
    return { title: '', why: time };
  };
}
