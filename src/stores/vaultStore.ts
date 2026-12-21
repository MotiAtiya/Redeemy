import { create } from 'zustand';

/** Whether the vault is open right now. Never saved: it starts locked. */
export const useVaultOpen = create<{ open: boolean; setOpen: (open: boolean) => void }>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

export function lockVault(): void {
  useVaultOpen.getState().setOpen(false);
}
