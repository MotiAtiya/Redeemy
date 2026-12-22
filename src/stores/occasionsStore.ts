import { create } from 'zustand';
import { type Occasion } from '@/types/occasionTypes';

/** The user's own (or their family's) occasions. Each shared list is a source of its own: `list:{id}`. */
export const OWN_SOURCE = 'own';

interface OccasionsState {
  /** Everything the user sees, from all sources. */
  occasions: Occasion[];
  /** What each listener last delivered. */
  sources: Record<string, Occasion[]>;
  isLoading: boolean;
  error: string | null;
}

interface OccasionsActions {
  /** Replaces one source's occasions (by default the user's own). */
  setOccasions: (occasions: Occasion[], source?: string) => void;
  /** Forgets every source (sign-out). */
  clear: () => void;
  /** Drops a source whose listener stopped (a list the user left). */
  removeSource: (source: string) => void;
  setLoading: (isLoading: boolean) => void;
  setError: (error: string | null) => void;
  addOccasion: (occasion: Occasion) => void;
  removeOccasion: (occasionId: string) => void;
  updateOccasion: (occasionId: string, changes: Partial<Occasion>) => void;
}

type OccasionsStore = OccasionsState & OccasionsActions;

/** All sources in one list. An occasion moving between sources may be in two for a moment. */
function merge(sources: Record<string, Occasion[]>): Occasion[] {
  const byId = new Map<string, Occasion>();
  for (const list of Object.values(sources)) for (const o of list) byId.set(o.id, o);
  return [...byId.values()];
}

export const useOccasionsStore = create<OccasionsStore>()((set) => ({
  occasions: [],
  sources: {},
  isLoading: false,
  error: null,

  setOccasions: (occasions, source = OWN_SOURCE) =>
    set((state) => {
      const sources = { ...state.sources, [source]: occasions };
      return { sources, occasions: merge(sources) };
    }),

  clear: () => set({ sources: {}, occasions: [] }),

  removeSource: (source) =>
    set((state) => {
      if (!(source in state.sources)) return state;
      const sources = { ...state.sources };
      delete sources[source];
      return { sources, occasions: merge(sources) };
    }),

  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),

  addOccasion: (occasion) =>
    set((state) => ({ occasions: [occasion, ...state.occasions] })),

  removeOccasion: (occasionId) =>
    set((state) => {
      const sources = Object.fromEntries(
        Object.entries(state.sources).map(([key, list]) => [key, list.filter((o) => o.id !== occasionId)]),
      );
      return { sources, occasions: state.occasions.filter((o) => o.id !== occasionId) };
    }),

  updateOccasion: (occasionId, changes) =>
    set((state) => {
      const apply = (o: Occasion) => (o.id === occasionId ? { ...o, ...changes } : o);
      const sources = Object.fromEntries(Object.entries(state.sources).map(([key, list]) => [key, list.map(apply)]));
      return { sources, occasions: state.occasions.map(apply) };
    }),
}));
