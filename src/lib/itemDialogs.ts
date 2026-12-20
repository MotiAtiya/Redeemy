import { Alert } from 'react-native';
import type { Href } from 'expo-router';
import i18n from '@/lib/i18n';
import { exitScreen } from '@/lib/exitScreen';
import { showToast } from '@/stores/toastStore';
import { useUIStore } from '@/stores/uiStore';

export type ItemKind = 'credit' | 'warranty' | 'subscription' | 'occasion' | 'document';

interface Options {
  /** Also the prefix of the texts: `credit.delete.title`, … */
  kind: ItemKind;
  message: string;
  /** The list to land on when the screen was opened from a link. */
  fallback: Href;
  removeFromStore: () => void;
  deleteFromServer: () => Promise<void>;
}

/** Asks, then deletes an item and leaves its detail screen. */
export function confirmDelete({ kind, message, fallback, removeFromStore, deleteFromServer }: Options): void {
  const { t } = i18n;
  if (useUIStore.getState().offlineMode) {
    Alert.alert(t('offline.title'), t(`${kind}.delete.offlineMessage`));
    return;
  }
  Alert.alert(t(`${kind}.delete.title`), message, [
    { text: t('common.cancel'), style: 'cancel' },
    {
      text: t(`${kind}.delete.button`),
      style: 'destructive',
      onPress: async () => {
        // Leave first, so the screen doesn't flash "not found" meanwhile
        exitScreen(fallback);
        showToast(t(`toasts.deleted.${kind}`));
        try {
          removeFromStore();
          await deleteFromServer();
        } catch {
          Alert.alert(t('common.error'), t(`${kind}.delete.error`));
        }
      },
    },
  ]);
}

/** True, after telling the user, when there is no connection to save with. */
export function blockedOffline(): boolean {
  if (!useUIStore.getState().offlineMode) return false;
  Alert.alert(i18n.t('offline.title'), i18n.t('common.mustBeOnline'));
  return true;
}
