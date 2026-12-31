import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addMonths } from '@/lib/dateUtils';
import { matchingMonths, type ExpiryAnswer } from '@/lib/expiryAnswer';
import { ChoiceChips } from './ChoiceChips';
import { FieldLabel } from './FormStep';
import { FormSwitch } from './FormSwitch';
import { StepDatePicker } from './StepDatePicker';

export type QuickMonths = 3 | 6 | 12 | 24 | 36 | 60 | 120;

interface Props {
  value: ExpiryAnswer;
  onChange: (value: ExpiryAnswer) => void;
  /** What a screen reader says for the date field. */
  label: string;
  /** Common periods for this kind of item, in months from today. None: no quick choices. */
  quickMonths: QuickMonths[];
  /** It may turn out to have expired already (a document that is still kept). */
  allowPast?: boolean;
}

/** Until when something is valid: a date, a common period from today, or no end at all. */
export function ExpiryField({ value, onChange, label, quickMonths, allowPast = false }: Props) {
  const { t } = useTranslation();
  const setNoExpiry = (noExpiry: boolean) => onChange({ ...value, noExpiry });
  return (
    <View>
      {!value.noExpiry && (
        <>
          <StepDatePicker
            value={value.date}
            onChange={(date) => onChange({ date, noExpiry: false })}
            onClear={() => onChange({ date: null, noExpiry: false })}
            label={label}
            minimumDate={allowPast ? undefined : new Date()}
          />
          {quickMonths.length > 0 && (
            <>
              <FieldLabel>{t('expiryField.quick')}</FieldLabel>
              <ChoiceChips
                label={t('expiryField.quick')}
                options={quickMonths.map((months) => ({ value: months, label: t(`expiryField.m${months}`) }))}
                selected={matchingMonths(value.date, quickMonths) as QuickMonths | null}
                onSelect={(months) => onChange({ date: addMonths(new Date(), months), noExpiry: false })}
                wrap
              />
            </>
          )}
        </>
      )}
      <FormSwitch label={t('expiryField.noExpiry')} value={value.noExpiry} onChange={setNoExpiry} />
    </View>
  );
}
