import { useEffect } from 'react';
import { subscribeToConnectivity } from '@/lib/connectivity';
import { useUIStore } from '@/stores/uiStore';

/**
 * Subscribes to network connectivity changes and syncs the result into
 * uiStore.offlineMode.
 *
 * When reconnecting (offline → online):
 * - Sets isSyncing = true briefly so SyncIndicator shows the "syncing" pulse.
 * - Firestore's offline persistence automatically flushes queued writes.
 *
 * Mount once in AuthGate (_layout.tsx).
 */
export function useNetworkMonitor() {
  useEffect(() => {
    const unsubscribe = subscribeToConnectivity((isOnline) => {
      const { setOfflineMode, setIsSyncing } = useUIStore.getState();
      const wasOffline = useUIStore.getState().offlineMode;

      if (!isOnline) {
        setOfflineMode(true);
        setIsSyncing(false);
      } else {
        setOfflineMode(false);
        if (wasOffline) {
          // Just reconnected — show syncing pulse; clears when next snapshot fires
          setIsSyncing(true);
          setTimeout(() => {
            useUIStore.getState().setIsSyncing(false);
          }, 3000);
        }
      }
    });

    return unsubscribe;
  }, []);
}
