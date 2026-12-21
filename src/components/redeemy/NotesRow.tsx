import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { showToast } from '@/stores/toastStore';
import { DetailRow } from './DetailRow';
import { IconButton } from './IconButton';
import { LinkedText } from './LinkedText';

/** The notes of an item, with a copy button: they often hold a voucher code or a policy number. Links in them open. */
export function NotesRow({ label, notes }: { label: string; notes: string }) {
  const colors = useAppTheme();
  const { t } = useTranslation();

  async function copy() {
    await Clipboard.setStringAsync(notes);
    showToast(t('common.copied'));
  }

  return (
    <DetailRow
      icon="document-text-outline"
      label={label}
      value={<LinkedText text={notes} />}
      action={<IconButton icon="copy-outline" label={t('common.copy')} size={20} color={colors.primary} onPress={copy} />}
    />
  );
}
