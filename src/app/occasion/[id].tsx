import { TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DetailCard, DetailRow } from '@/components/redeemy/DetailRow';
import { DetailScreen } from '@/components/redeemy/DetailScreen';
import { HeroCard } from '@/components/redeemy/HeroCard';
import { ListDot } from '@/components/redeemy/ListColorPicker';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { NotesRow } from '@/components/redeemy/NotesRow';
import { OCCASION_TYPE_ICONS } from '@/constants/occasionTypeIcons';
import { normalizeTimestampOrNow } from '@/lib/dateUtils';
import { deleteOccasion } from '@/lib/firestoreOccasions';
import { formatDate } from '@/lib/formatDate';
import {
  daysUntilOccasion,
  dependsOnAdarCustom,
  formatOccasionHebrewDate,
  getNextOccasionDate,
  getOccasionYears,
  getOriginalHebrewDate,
} from '@/lib/hebrewDate';
import { getOccasionTitle } from '@/lib/occasionTitle';
import { occasionTone } from '@/lib/urgency';
import { useOccasionList } from '@/stores/occasionListsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';

export default function OccasionDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const occasion = useOccasionsStore((s) => s.occasions.find((o) => o.id === id));
  const list = useOccasionList(occasion?.listId);

  if (!occasion) return <MissingItem feature="occasions" message={t('occasion.notFound')} />;

  const title = getOccasionTitle(occasion, t);
  const years = getOccasionYears(occasion);
  const days = daysUntilOccasion(occasion);
  const showsAdarCustom = occasion.useHebrewDate && dependsOnAdarCustom(occasion.type, getOriginalHebrewDate(occasion));

  return (
    <DetailScreen
      feature="occasions"
      kind="occasion"
      item={occasion}
      onEdit={() => router.push(`/add-occasion?occasionId=${occasion.id}`)}
      deletion={{
        // In a shared list it goes for everyone
        message: list
          ? t('occasion.delete.listMessage', { name: title, list: list.name })
          : t('occasion.delete.message', { name: title }),
        removeFromStore: () => useOccasionsStore.getState().removeOccasion(occasion.id),
        deleteFromServer: () => deleteOccasion(occasion.id),
      }}
    >
      <HeroCard
        icon={OCCASION_TYPE_ICONS[occasion.type]}
        main={title}
        detail={years > 0 ? t('occasions.yearsCount', { count: years }) : undefined}
        badge={{ text: days === 0 ? t('occasions.today') : t('occasions.daysUntil', { count: days }), tone: occasionTone(days) }}
      />
      <DetailCard>
        {days > 0 && (
          <DetailRow
            icon="notifications-outline"
            label={t('occasion.detail.next')}
            value={formatDate(getNextOccasionDate(occasion), dateFormat)}
          />
        )}
        <DetailRow
          icon="calendar-outline"
          label={t('occasion.detail.eventDate')}
          value={formatDate(normalizeTimestampOrNow(occasion.eventDate), dateFormat)}
        />
        {occasion.useHebrewDate && (
          <DetailRow icon="star-outline" label={t('occasion.detail.hebrewDate')} value={formatOccasionHebrewDate(occasion)} />
        )}
        {showsAdarCustom && (
          <DetailRow
            icon="moon-outline"
            label={t('occasion.detail.leapYear')}
            value={t(`occasions.adar.${occasion.adarCustom ?? 'both'}`)}
          />
        )}
        {list && (
          <TouchableOpacity
            onPress={() => router.push(`/occasion-lists/${list.id}`)}
            accessibilityRole="link"
            accessibilityLabel={`${t('occasion.detail.list')}: ${list.name}`}
          >
            <DetailRow
              icon="people-outline"
              label={t('occasion.detail.list')}
              value={list.name}
              action={<ListDot color={list.color} size={12} />}
            />
          </TouchableOpacity>
        )}
        {!!occasion.notes && <NotesRow label={t('occasion.detail.notes')} notes={occasion.notes} />}
      </DetailCard>
    </DetailScreen>
  );
}
