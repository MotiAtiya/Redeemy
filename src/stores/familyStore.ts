import { create } from 'zustand';
import type { Family } from '@/types/familyTypes';

interface FamilyState {
  family: Family | null;
  /**
   * Set once the server — not the local cache or the saved familyId — has said
   * that this user is a member of this family. Only then may their items be
   * shared with it.
   */
  confirmedMembership: { userId: string; familyId: string } | null;
  isLoading: boolean;
  error: string | null;
}

interface FamilyActions {
  /** Passing null also drops the confirmed membership. */
  setFamily: (family: Family | null) => void;
  confirmMembership: (userId: string, familyId: string) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
}

type FamilyStore = FamilyState & FamilyActions;

export const useFamilyStore = create<FamilyStore>()((set) => ({
  family: null,
  confirmedMembership: null,
  isLoading: false,
  error: null,
  setFamily: (family) => set(family ? { family } : { family, confirmedMembership: null }),
  confirmMembership: (userId, familyId) => set({ confirmedMembership: { userId, familyId } }),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),
}));
