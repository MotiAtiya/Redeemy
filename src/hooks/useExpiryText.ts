import { useTranslation } from 'react-i18next';
import { expiryBadge } from '@/lib/expiryBadge';
import { isExpiryAnswered, type ExpiryAnswer } from '@/lib/expiryAnswer';
import { formatDate } from '@/lib/formatDate';
import { useSettingsStore } from '@/stores/settingsStore';

/** The expiry answer in words, with the time left. Empty when it is missing. */
export function useExpiryText() {
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  return (answer: ExpiryAnswer, stored?: Date): string => {
    if (!isExpiryAnswered(answer, stored)) return '';
    if (answer.noExpiry || !answer.date) return t('badge.noExpiry');
    return t('expiryField.value', { date: formatDate(answer.date, dateFormat), timeLeft: expiryBadge(answer.date, t).text });
  };
}
