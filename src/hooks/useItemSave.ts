import { useState } from 'react';
import { Alert } from 'react-native';
import type { Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { exitScreen } from '@/lib/exitScreen';
import type { ItemKind } from '@/lib/itemDialogs';
import { showToast } from '@/stores/toastStore';
import { useUIStore } from '@/stores/uiStore';

/** Saves a form, says so and leaves it. A failure keeps the form open with everything in it. */
export function useItemSave(kind: ItemKind, isEditing: boolean, fallback: Href) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);

  async function save(work: () => Promise<unknown>) {
    if (useUIStore.getState().offlineMode) {
      Alert.alert(t('offline.title'), t('offline.cannotSave'));
      return;
    }
    setSaving(true);
    try {
      await work();
      showToast(t(`toasts.${isEditing ? 'updated' : 'created'}.${kind}`));
      exitScreen(fallback);
    } catch (error) {
      console.error('Saving failed:', error);
      setSaving(false);
      Alert.alert(t('common.error'), t('common.saveFailed'));
    }
  }

  return { saving, save };
}
