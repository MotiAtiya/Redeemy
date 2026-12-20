import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CURRENCY_SYMBOLS, type CurrencyCode } from '@/stores/settingsStore';
import { ChoiceChips } from './ChoiceChips';

const CURRENCIES: CurrencyCode[] = ['ILS', 'USD', 'EUR', 'GBP'];

interface Props {
  value: CurrencyCode;
  onChange: (code: CurrencyCode) => void;
}

export function CurrencyPicker({ value, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <ChoiceChips
        label={t('common.currency')}
        options={CURRENCIES.map((code) => ({ value: code, label: `${CURRENCY_SYMBOLS[code]} ${code}` }))}
        selected={value}
        onSelect={onChange}
      />
    </View>
  );
}

const styles = StyleSheet.create({ container: { marginTop: 16 } });
