import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { calendarDaysUntil, splitDaysLeft } from '@/lib/dateUtils';
import type { AppColors } from '@/constants/colors';
import type { TFunction } from 'i18next';

interface Props {
  expirationDate?: Date;
}

export function computeExpiryBadge(
  expirationDate: Date | undefined,
  t: TFunction,
  colors: AppColors
): { text: string; color: string; bgColor: string } {
  if (!expirationDate) {
    return { text: t('badge.noExpiry'), color: colors.urgencyGreen, bgColor: colors.urgencyGreenSurface };
  }
  const days = calendarDaysUntil(expirationDate);

  let color: string;
  let bgColor: string;
  if (days < 7) {
    color = colors.urgencyRed;
    bgColor = colors.urgencyRedSurface;
  } else if (days <= 30) {
    color = colors.urgencyAmber;
    bgColor = colors.urgencyAmberSurface;
  } else {
    color = colors.urgencyGreen;
    bgColor = colors.urgencyGreenSurface;
  }

  return { text: getTimeLeftText(days, t), color, bgColor };
}

function getTimeLeftText(days: number, t: TFunction): string {
  if (days < 0) return t('badge.expired');
  if (days === 0) return t('badge.today');
  if (days < 7) return t('badge.days', { count: days });
  const { weeks, months } = splitDaysLeft(days);
  if (months === 0) return t('badge.weeks', { count: weeks });
  if (months < 12) return t('badge.months', { count: months });
  return t('badge.years', { count: Math.floor(months / 12) });
}

export function ExpirationBadge({ expirationDate }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const { text, color, bgColor } = computeExpiryBadge(expirationDate, t, colors);
  return (
    <View style={[styles.badge, { backgroundColor: bgColor, borderColor: color }]}>
      <Text style={[styles.text, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: { fontSize: 11, fontWeight: '600' },
});
