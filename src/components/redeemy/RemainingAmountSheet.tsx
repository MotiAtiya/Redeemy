import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formatCurrency, parseAmountToAgot } from '@/lib/formatCurrency';
import { AmountInput } from './AmountInput';
import { BottomSheet } from './BottomSheet';
import { PrimaryButton } from './PrimaryButton';

interface Props {
  visible: boolean;
  /** Agorot left in the credit until now. */
  amount: number;
  symbol: string;
  onSave: (remaining: number) => void;
  onClose: () => void;
}

/** After a purchase that used only part of a credit: how much is left in it? */
export function RemainingAmountSheet({ visible, amount, symbol, onSave, onClose }: Props) {
  const { t } = useTranslation();
  const [input, setInput] = useState('');
  const remaining = parseAmountToAgot(input);
  const tooMuch = remaining >= amount;

  function close() {
    setInput('');
    onClose();
  }

  return (
    <BottomSheet visible={visible} title={t('credit.remaining.title')} onClose={close}>
      <View style={styles.content}>
        <AmountInput
          value={input}
          onChange={setInput}
          symbol={symbol}
          label={t('credit.remaining.title')}
          error={tooMuch ? t('credit.remaining.invalid', { amount: formatCurrency(amount, symbol) }) : null}
          autoFocus
        />
        <PrimaryButton
          label={t('credit.remaining.save')}
          disabled={!(remaining > 0) || tooMuch}
          onPress={() => { close(); onSave(remaining); }}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ content: { gap: 20 } });
