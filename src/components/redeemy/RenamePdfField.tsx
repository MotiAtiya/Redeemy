import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MAX_PDF_NAME, pdfBaseName, pdfNameFrom } from '@/lib/pdfName';
import { FormField } from './FormField';

interface Props {
  /** The file's name when the field opened; it comes back when the field is left empty. */
  fileName: string;
  /** With every letter, so moving on without closing the field keeps what was typed. */
  onRename: (name: string) => void;
  onDone: () => void;
}

/** Under a PDF in a form: its name, without the ".pdf". */
export function RenamePdfField({ fileName, onRename, onDone }: Props) {
  const { t } = useTranslation();
  const [original] = useState(fileName);
  const [text, setText] = useState(() => pdfBaseName(fileName));

  return (
    <FormField
      style={styles.field}
      value={text}
      onChangeText={(value) => { setText(value); onRename(pdfNameFrom(value, original)); }}
      label={t('files.rename.label')}
      placeholder={pdfBaseName(original)}
      maxLength={MAX_PDF_NAME}
      autoFocus
      selectTextOnFocus
      autoCapitalize="sentences"
      returnKeyType="done"
      onSubmitEditing={onDone}
    />
  );
}

const styles = StyleSheet.create({
  field: { paddingTop: 12 },
});
