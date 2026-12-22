import { create } from 'zustand';

type TabName = 'credits' | 'stores' | 'history' | 'more';

interface UIState {
  activeTab: TabName;
  offlineMode: boolean;
  /** True while a Firestore snapshot is in flight (used by SyncIndicator) */
  isSyncing: boolean;
  /** The code of a list invite opened while signed out: opened again after signing in. */
  pendingInvite: string | null;
}

interface UIActions {
  setActiveTab: (tab: TabName) => void;
  setOfflineMode: (offline: boolean) => void;
  setIsSyncing: (syncing: boolean) => void;
  setPendingInvite: (code: string | null) => void;
}

type UIStore = UIState & UIActions;

export const useUIStore = create<UIStore>()((set) => ({
  // State
  activeTab: 'credits',
  offlineMode: false,
  isSyncing: false,
  pendingInvite: null,

  // Actions
  setActiveTab: (activeTab) => set({ activeTab }),
  setOfflineMode: (offlineMode) => set({ offlineMode }),
  setIsSyncing: (isSyncing) => set({ isSyncing }),
  setPendingInvite: (pendingInvite) => set({ pendingInvite }),
}));
