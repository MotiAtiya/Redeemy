import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { blockedOffline } from '@/lib/itemDialogs';
import { showToast } from '@/stores/toastStore';

interface Action {
  /** Shows the change right away. */
  apply: () => void;
  save: () => Promise<void>;
  /** Puts the item back as it was. */
  undo: () => void;
  toast: string;
  /** Already translated. */
  error: string;
  onDone?: () => void;
  /** After the change was put back. */
  onFail?: () => void;
}

/** Changes the status of an item: on screen first, then on the server, and back if that fails. */
export function useItemAction() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  async function run({ apply, save, undo, toast, error, onDone, onFail }: Action) {
    if (blockedOffline()) return;
    setBusy(true);
    try {
      apply();
      await save();
      showToast(toast);
      onDone?.();
    } catch (cause) {
      console.error('Item action failed:', cause);
      undo();
      onFail?.();
      Alert.alert(t('common.error'), error);
    } finally {
      setBusy(false);
    }
  }

  return { busy, run };
}
