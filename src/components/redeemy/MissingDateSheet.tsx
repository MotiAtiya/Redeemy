import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useItemAction } from '@/hooks/useItemAction';
import { isExpiryAnswered, type ExpiryAnswer } from '@/lib/expiryAnswer';
import { NO_EXPIRY_DATE } from '@/lib/documentUtils';
import { updateCredit } from '@/lib/firestoreCredits';
import { updateDocument } from '@/lib/firestoreDocuments';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import type { Credit } from '@/types/creditTypes';
import type { Document } from '@/types/documentTypes';
import { BottomSheet } from './BottomSheet';
import { ExpiryField } from './ExpiryField';
import { PrimaryButton } from './PrimaryButton';
import { useDateQuestion } from './useDateQuestion';

export type UndatedItem = { kind: 'document'; item: Document } | { kind: 'credit'; item: Credit };

/** Gives an item that was added without its date the date it is valid until, without opening its form. */
export function MissingDateSheet({ target, onClose }: { target: UndatedItem; onClose: () => void }) {
  const { t } = useTranslation();
  const [answer, setAnswer] = useState<ExpiryAnswer>({ date: null, noExpiry: false });
  const { busy, run } = useItemAction();
  const question = useDateQuestion()(target);
  const allowPast = target.kind === 'document';

  function save() {
    const { id } = target.item;
    const date = answer.noExpiry ? null : answer.date;
    const words = { toast: t('quickAdd.dateSheet.saved'), error: t('quickAdd.dateSheet.error'), onDone: onClose };
    if (target.kind === 'document') {
      const { updateDocument: updateInStore } = useDocumentsStore.getState();
      const { expirationDate, noExpiry, dateMissing } = target.item;
      const patch: Partial<Document> = {
        expirationDate: date ?? NO_EXPIRY_DATE,
        noExpiry: date ? undefined : true,
        dateMissing: undefined,
      };
      void run({
        ...words,
        apply: () => updateInStore(id, patch),
        save: () => updateDocument(id, patch),
        undo: () => updateInStore(id, { expirationDate, noExpiry, dateMissing }),
      });
      return;
    }
    const { updateCredit: updateInStore } = useCreditsStore.getState();
    const { expirationDate, dateMissing } = target.item;
    const patch: Partial<Credit> = { expirationDate: date ?? undefined, dateMissing: undefined };
    void run({
      ...words,
      apply: () => updateInStore(id, patch),
      save: () => updateCredit(id, patch),
      undo: () => updateInStore(id, { expirationDate, dateMissing }),
    });
  }

  return (
    <BottomSheet visible title={question} onClose={onClose}>
      <ExpiryField value={answer} onChange={setAnswer} label={question} quickMonths={[]} allowPast={allowPast} />
      <View style={styles.button}>
        <PrimaryButton label={t('common.save')} onPress={save} disabled={!isExpiryAnswered(answer) && !(allowPast && answer.date)} loading={busy} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ button: { marginTop: 16 } });
