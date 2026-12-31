import { useTranslation } from 'react-i18next';
import { CATEGORIES } from '@/constants/categories';
import { expiryBadge } from '@/lib/expiryBadge';
import { formatCurrency } from '@/lib/formatCurrency';
import { formatDate } from '@/lib/formatDate';
import { CURRENCY_SYMBOLS, useSettingsStore } from '@/stores/settingsStore';
import type { Credit } from '@/types/creditTypes';
import { ItemCard } from './ItemCard';

interface Props {
  credit: Credit;
  onPress: () => void;
  variant?: 'active' | 'redeemed' | 'expired';
}

export function CreditCard({ credit, onPress, variant = 'active' }: Props) {
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const category = CATEGORIES.find((c) => c.id === credit.category);
  const endedAt = variant === 'redeemed' ? credit.redeemedAt : credit.expiredAt;

  return (
    <ItemCard
      item={credit}
      icon={category?.icon ?? 'wallet-outline'}
      photoUrl={credit.images?.[0]?.thumbnailUrl ?? credit.thumbnailUrl}
      title={credit.storeName}
      subtitle={t('category.' + (category?.id ?? 'other'))}
      badge={variant === 'active'
        ? expiryBadge(credit.expirationDate, t, credit.dateMissing)
        : endedAt && { text: t(`creditCard.${variant}`, { date: formatDate(new Date(endedAt as Date), dateFormat) }), tone: 'neutral' }}
      amount={formatCurrency(credit.amount, CURRENCY_SYMBOLS[credit.currency ?? 'ILS'])}
      isPast={variant !== 'active'}
      onPress={onPress}
    />
  );
}
