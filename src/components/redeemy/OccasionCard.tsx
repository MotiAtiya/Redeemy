import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { OCCASION_TYPE_ICONS } from '@/constants/occasionTypeIcons';
import { daysUntilOccasion, getOccasionYears } from '@/lib/hebrewDate';
import { getOccasionTitle } from '@/lib/occasionTitle';
import { formatTimeUntil } from '@/lib/timeLeft';
import { occasionTone } from '@/lib/urgency';
import type { Occasion } from '@/types/occasionTypes';
import { ItemCard } from './ItemCard';

interface Props {
  occasion: Occasion;
  /** The shared list it is in, when the screen shows occasions from several places. */
  listTag?: { label: string; color: string } | null;
  onPress: () => void;
}

export function OccasionCard({ occasion, listTag, onPress }: Props) {
  const { t } = useTranslation();
  const days = useMemo(() => daysUntilOccasion(occasion), [occasion]);
  const years = useMemo(() => getOccasionYears(occasion), [occasion]);

  return (
    <ItemCard
      item={occasion}
      icon={OCCASION_TYPE_ICONS[occasion.type]}
      title={getOccasionTitle(occasion, t)}
      subtitle={years > 0 ? t('occasions.yearsCount', { count: years }) : undefined}
      badge={{
        text: days === 0 ? t('occasions.today') : formatTimeUntil(days, t, { capitalize: true }),
        tone: occasionTone(days),
      }}
      tag={listTag}
      onPress={onPress}
    />
  );
}
