import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import type { OccasionType } from '@/types/occasionTypes';

type IoniconsName = ComponentProps<typeof Ionicons>['name'];

/** In the order they are offered and filtered. */
export const OCCASION_TYPES: OccasionType[] = ['birthday', 'anniversary', 'yahrzeit', 'other'];

export const OCCASION_TYPE_ICONS: Record<OccasionType, IoniconsName> = {
  birthday: 'gift-outline',
  anniversary: 'heart-outline',
  yahrzeit: 'flame-outline',
  other: 'star-outline',
};
