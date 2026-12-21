import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { buildExportCsv, exportFileName } from '@/lib/exportData';
import { saveTextFile } from '@/lib/saveTextFile';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';

/** Downloads every item the user can see (theirs, or the family's) as one CSV file. */
export function useExportData() {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState(false);

  async function exportAll() {
    setBusy(true);
    try {
      const csv = buildExportCsv(
        {
          credits: useCreditsStore.getState().credits,
          subscriptions: useSubscriptionsStore.getState().subscriptions,
          warranties: useWarrantiesStore.getState().warranties,
          documents: useDocumentsStore.getState().documents,
          occasions: useOccasionsStore.getState().occasions,
        },
        t,
        i18n.language,
      );
      await saveTextFile(exportFileName(), csv, 'text/csv');
    } catch (cause) {
      console.error('Export failed:', cause);
      Alert.alert(t('common.error'), t('export.failed'));
    } finally {
      setBusy(false);
    }
  }

  return { busy, exportAll };
}
