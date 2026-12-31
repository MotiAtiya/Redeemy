import type { ComponentProps } from 'react';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { documentTypeInfo } from '@/constants/documentTypes';
import { OCCASION_TYPE_ICONS } from '@/constants/occasionTypeIcons';
import { getDocumentTypeLabel } from '@/lib/documentUtils';
import { useRemindersOn } from '@/hooks/useReminderPermission';
import { formatDate } from '@/lib/formatDate';
import { formatCurrencyCompact } from '@/lib/formatCurrency';
import { getOccasionYears } from '@/lib/hebrewDate';
import type { HomeEntry } from '@/lib/homeTimeline';
import { getOccasionTitle } from '@/lib/occasionTitle';
import { openLink } from '@/lib/openLink';
import { getRegularAmountAgorot, type ReminderType } from '@/lib/subscriptionUtils';
import { formatTimeUntil } from '@/lib/timeLeft';
import { getWarrantyDisplayName } from '@/lib/warrantyUtils';
import { CURRENCY_SYMBOLS, useSettingsStore } from '@/stores/settingsStore';

type IconName = ComponentProps<typeof Ionicons>['name'];

export interface HomeAction {
  key: string;
  label: string;
  icon: IconName;
  onPress: () => void;
}

export interface HomeEntryView {
  title: string;
  detail: string;
  icon: IconName;
  amount?: string;
  /** The first one opens the item. A row with more than one action opens to show them. */
  actions: HomeAction[];
}

const SUBSCRIPTION_KEYS: Record<ReminderType, string> = {
  trial: 'badgeTrialEnds',
  discounted: 'badgeDiscountEnds',
  review: 'badgeReview',
  commitment: 'badgeCommitmentEnds',
  renews: 'badgeRenews',
  expires: 'badgeExpires',
};

const KIND_ICONS: Record<'credit' | 'subscription' | 'warranty', IconName> = {
  credit: 'pricetag-outline',
  subscription: 'repeat-outline',
  warranty: 'shield-checkmark-outline',
};

/** How a home entry reads, and what can be done from it. */
export function useHomeEntry() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const remindersOn = useRemindersOn();
  const dateFormat = useSettingsStore((s) => s.dateFormat);

  /** "היום", "מחר", "בעוד 5 ימים", "בעוד כמעט שנתיים". `alone` when it starts the text. */
  const when = (days: number, alone = false) => formatTimeUntil(days, t, { capitalize: alone });
  /** When something stops being valid. It still is on its last day, as its badge says. */
  const ends = (key: string, days: number) => (days === 0 ? t('badge.today') : t(key, { when: when(days) }));

  function money(agorot: number, currency: string | undefined): string | undefined {
    if (agorot <= 0) return undefined;
    const code = currency ?? 'ILS';
    return formatCurrencyCompact(agorot, CURRENCY_SYMBOLS[code as keyof typeof CURRENCY_SYMBOLS] ?? code);
  }

  function open(href: Href): HomeAction {
    return { key: 'open', label: t('home.action.open'), icon: 'document-text-outline', onPress: () => router.push(href) };
  }

  function link(key: string, label: string, url: string | undefined, icon: IconName): HomeAction[] {
    return url ? [{ key, label, icon, onPress: () => void openLink(url) }] : [];
  }

  return (entry: HomeEntry): HomeEntryView => {
    switch (entry.kind) {
      case 'credit': {
        const c = entry.item;
        return {
          title: c.storeName,
          detail: ends('home.detail.credit', entry.days),
          icon: KIND_ICONS.credit,
          amount: money(c.amount, c.currency),
          actions: [
            open(`/credit/${c.id}`),
            ...link('link', t('home.action.voucher'), c.link, 'open-outline'),
          ],
        };
      }
      case 'subscription': {
        const s = entry.item;
        const isPerk = entry.reason === 'perk';
        return {
          title: s.serviceName,
          detail: entry.reason === 'perk'
            ? t(`home.detail.perk_${s.perkType}`)
            : t(`subscriptionCard.${SUBSCRIPTION_KEYS[entry.reason]}`, { time: when(entry.days) }),
          icon: isPerk ? 'gift-outline' : KIND_ICONS.subscription,
          amount: isPerk ? undefined : money(getRegularAmountAgorot(s), s.currency),
          actions: [
            open(`/subscription/${s.id}`),
            ...link('manage', t('home.action.manage'), s.link, 'open-outline'),
          ],
        };
      }
      case 'warranty': {
        const w = entry.item;
        const product = getWarrantyDisplayName(w, i18n.language);
        return {
          title: product || w.storeName,
          detail: ends('home.detail.warranty', entry.days),
          icon: KIND_ICONS.warranty,
          actions: [
            open(`/warranty/${w.id}`),
            { key: 'broke', label: t('warrantyClaim.button'), icon: 'construct-outline', onPress: () => router.push(`/warranty/${w.id}?claim=1`) },
            ...link('receipt', t('home.action.receipt'), w.link, 'receipt-outline'),
          ],
        };
      }
      case 'document': {
        const d = entry.item;
        const type = getDocumentTypeLabel(d, t);
        return {
          title: d.ownerName ? `${type} · ${d.ownerName}` : type,
          detail: entry.days < 0 ? t('home.detail.documentExpired') : entry.remindOn && remindersOn
              ? t('home.detail.documentRemind', { when: when(entry.days), date: formatDate(entry.remindOn, dateFormat) })
              : ends('home.detail.document', entry.days),
          icon: documentTypeInfo(d.type).icon,
          actions: [
            open(`/document/${d.id}`),
            ...link('renew', t('home.action.renew'), documentTypeInfo(d.type).renewalUrl, 'open-outline'),
          ],
        };
      }
      case 'occasion': {
        const o = entry.item;
        const years = getOccasionYears(o);
        return {
          title: getOccasionTitle(o, t),
          detail: years > 0 ? `${when(entry.days, true)} · ${t('occasions.yearsCount', { count: years })}` : when(entry.days, true),
          icon: OCCASION_TYPE_ICONS[o.type],
          actions: [open(`/occasion/${o.id}`)],
        };
      }
    }
  };
}
