import { useState } from 'react';
import { QuickAdd } from '@/components/redeemy/quickAdd/QuickAdd';
import { exitScreen } from '@/lib/exitScreen';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';

/** "כמה דברים בבת אחת", from the + of the home screen. With nothing saved yet, it speaks as to someone new. */
export default function QuickAddScreen() {
  // Read once: the first save fills the lists
  const [isEmpty] = useState(() =>
    !useDocumentsStore.getState().documents.length
    && !useSubscriptionsStore.getState().subscriptions.length
    && !useCreditsStore.getState().credits.length
    && !useWarrantiesStore.getState().warranties.length
    && !useOccasionsStore.getState().occasions.length
    && !useDocumentsStore.getState().isLoading,
  );
  return <QuickAdd firstTime={isEmpty} onLeave={() => exitScreen()} onFinish={() => exitScreen()} />;
}
