import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useCanDelete } from '@/hooks/useCanDelete';
import { useItemAction } from '@/hooks/useItemAction';
import { confirmDocumentRenewal, deleteDocument } from '@/lib/firestoreDocuments';
import { blockedOffline } from '@/lib/itemDialogs';
import { useDocumentsStore } from '@/stores/documentsStore';
import { showToast } from '@/stores/toastStore';
import type { Document } from '@/types/documentTypes';
import { RenewalPrompt } from './RenewalPrompt';

interface Props {
  document: Document;
  /** Leaves the screen after a successful action. */
  onResolved: () => void;
}

/** Shown on an expired document: it was renewed (until when?), or is not needed any more. */
export function DocumentRenewalPrompt({ document, onResolved }: Props) {
  const { t } = useTranslation();
  const canDelete = useCanDelete(document);
  const { busy, run } = useItemAction();
  const { updateDocument, removeDocument } = useDocumentsStore.getState();

  function renew(expirationDate: Date) {
    void run({
      apply: () => updateDocument(document.id, { expirationDate }),
      save: () => confirmDocumentRenewal(document.id, expirationDate),
      undo: () => updateDocument(document.id, { expirationDate: document.expirationDate }),
      toast: t('toasts.documentRenewed'),
      error: t('common.saveFailed'),
      onDone: onResolved,
    });
  }

  function discard() {
    if (blockedOffline()) return;
    Alert.alert(t('document.renewalPrompt.confirmDiscardTitle'), t('document.renewalPrompt.confirmDiscardMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('document.renewalPrompt.discardConfirm'),
        style: 'destructive',
        onPress: async () => {
          // Leave first, so the screen doesn't flash "not found" meanwhile
          onResolved();
          showToast(t('toasts.documentDiscarded'));
          try {
            removeDocument(document.id);
            await deleteDocument(document.id);
          } catch {
            Alert.alert(t('common.error'), t('document.delete.error'));
          }
        },
      },
    ]);
  }

  return (
    <RenewalPrompt
      title={t('document.renewalPrompt.title')}
      body={t('document.renewalPrompt.body')}
      renewLabel={t('document.renewalPrompt.renew')}
      declineLabel={t('document.renewalPrompt.discard')}
      dateTitle={t('document.renewalPrompt.pickDateTitle')}
      suggestedDate={null}
      quickMonths={[
        { months: 12, label: t('expiryField.m12') },
        { months: 60, label: t('expiryField.m60') },
        { months: 120, label: t('expiryField.m120') },
      ]}
      busy={busy}
      onRenew={renew}
      onDecline={canDelete ? discard : undefined}
    />
  );
}
