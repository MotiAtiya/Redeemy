import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { canExportArchive, downloadArchive } from '@/lib/exportArchive';
import { buildExportCsv, exportFileName, planExportArchive } from '@/lib/exportData';
import type { HomeLists } from '@/lib/homeTimeline';
import { saveTextFile } from '@/lib/saveTextFile';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { showToast } from '@/stores/toastStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';

/**
 * Downloads every item the user can see (theirs, or the family's). In the
 * browser: one ZIP with the photos, the PDFs and the table. On a phone: the table.
 */
export function useExportData() {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState(false);
  /** Files fetched so far, while a ZIP is being made. */
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  async function exportAll() {
    setBusy(true);
    try {
      const lists: HomeLists = {
        credits: useCreditsStore.getState().credits,
        subscriptions: useSubscriptionsStore.getState().subscriptions,
        warranties: useWarrantiesStore.getState().warranties,
        documents: useDocumentsStore.getState().documents,
        occasions: useOccasionsStore.getState().occasions,
      };
      if (canExportArchive) {
        const now = new Date();
        const plan = planExportArchive(lists, t, i18n.language);
        const missing = await downloadArchive(exportFileName(now, 'zip'), exportFileName(now), plan, (done, total) =>
          setProgress({ done, total }),
        );
        if (missing > 0) showToast(t('export.missing', { count: missing }), 'info');
      } else {
        await saveTextFile(exportFileName(), buildExportCsv(lists, t, i18n.language), 'text/csv');
      }
    } catch (cause) {
      console.error('Export failed:', cause);
      Alert.alert(t('common.error'), t('export.failed'));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return { busy, progress, exportAll, isArchive: canExportArchive };
}
