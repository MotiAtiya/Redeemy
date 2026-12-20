import { useTranslation } from 'react-i18next';
import { CATEGORIES } from '@/constants/categories';
import { expiryBadge } from '@/lib/expiryBadge';
import { formatDate } from '@/lib/formatDate';
import { getWarrantyDisplayName } from '@/lib/warrantyUtils';
import { useSettingsStore } from '@/stores/settingsStore';
import type { Warranty } from '@/types/warrantyTypes';
import { ItemCard } from './ItemCard';

interface Props {
  warranty: Warranty;
  onPress: () => void;
  variant?: 'active' | 'closed' | 'expired';
}

export function WarrantyCard({ warranty, onPress, variant = 'active' }: Props) {
  const { t, i18n } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const endedAt = variant === 'closed' ? warranty.closedAt : warranty.expirationDate;
  const product = getWarrantyDisplayName(warranty, i18n.language);

  return (
    <ItemCard
      item={warranty}
      icon={CATEGORIES.find((c) => c.id === warranty.category)?.icon ?? 'shield-checkmark-outline'}
      photoUrl={warranty.images?.[0]?.thumbnailUrl ?? warranty.thumbnailUrl}
      title={product || warranty.storeName}
      subtitle={product ? warranty.storeName : undefined}
      badge={variant === 'active'
        ? expiryBadge(warranty.noExpiry ? undefined : warranty.expirationDate, t)
        : endedAt && {
            text: t(variant === 'closed' ? 'warrantyCard.redeemed' : 'warrantyCard.expired', { date: formatDate(new Date(endedAt), dateFormat) }),
            tone: 'neutral',
          }}
      isPast={variant !== 'active'}
      onPress={onPress}
    />
  );
}
