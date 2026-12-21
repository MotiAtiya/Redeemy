import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { linkHost } from '@/lib/links';
import { openLink } from '@/lib/openLink';
import { showToast } from '@/stores/toastStore';
import { DetailRow } from './DetailRow';
import { IconButton } from './IconButton';

interface Props {
  /** What the link is for: "manage the subscription", "the voucher". */
  label: string;
  url: string;
}

/** A saved web link on a detail screen: the site's name, a button that opens it, and one that copies it. */
export function LinkRow({ label, url }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const open = () => void openLink(url);

  async function copy() {
    await Clipboard.setStringAsync(url);
    showToast(t('common.copied'));
  }

  return (
    <DetailRow
      icon="link-outline"
      label={label}
      value={
        <Text style={{ color: colors.primary }} accessibilityRole="link" onPress={open}>
          {linkHost(url)}
        </Text>
      }
      action={
        <View style={styles.actions}>
          <IconButton icon="copy-outline" label={t('common.copyLink')} size={20} color={colors.primary} onPress={copy} />
          <IconButton icon="open-outline" label={t('common.openLink')} size={20} color={colors.primary} onPress={open} />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row' } });
