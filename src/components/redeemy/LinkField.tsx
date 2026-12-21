import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isLinkValid } from '@/lib/links';
import { FormField } from './FormField';
import { FieldLabel } from './FormStep';

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  first?: boolean;
}

/** An optional web link. Says so once the user leaves the field with something that isn't an address. */
export function LinkField({ label, value, onChange, first }: Props) {
  const { t } = useTranslation();
  const [left, setLeft] = useState(false);
  return (
    <>
      <FieldLabel first={first}>{label}</FieldLabel>
      <FormField
        label={label}
        placeholder={t('common.linkPlaceholder')}
        value={value}
        onChangeText={onChange}
        onBlur={() => setLeft(true)}
        error={left && !isLinkValid(value) ? t('common.invalidLink') : null}
        keyboardType="url"
        inputMode="url"
        textContentType="URL"
        autoCapitalize="none"
        autoCorrect={false}
      />
    </>
  );
}
