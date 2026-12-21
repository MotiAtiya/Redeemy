import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';
import { FormField } from './FormField';
import { PrimaryButton } from './PrimaryButton';

interface Props {
  fileName: string;
  /** Resolves with what happened; on 'ok' the file is open and this field goes away. */
  onUnlock: (password: string) => Promise<'ok' | 'wrongPassword' | 'failed'>;
}

/** Under a locked PDF in a form: its password, to store it open. Leaving it empty keeps it locked. */
export function UnlockPdfField({ fileName, onUnlock }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    const result = await onUnlock(password);
    // On success this field is gone, so only a failure updates it
    if (result !== 'ok') {
      setBusy(false);
      setError(t(result === 'wrongPassword' ? 'files.unlock.wrongPassword' : 'files.unlock.failed'));
    }
  }

  return (
    <View style={styles.box}>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('files.unlock.hint')}</Text>
      <FormField
        value={password}
        onChangeText={(value) => { setPassword(value); setError(null); }}
        label={t('files.unlock.label', { name: fileName })}
        placeholder={t('files.unlock.placeholder')}
        password
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
        error={error}
      />
      <PrimaryButton
        label={t('files.unlock.button')}
        icon="lock-open-outline"
        variant="outline"
        onPress={() => void submit()}
        disabled={!password}
        loading={busy}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10, paddingTop: 12 },
  hint: { fontSize: 13, lineHeight: 19, ...textStart },
});
