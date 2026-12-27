import { useCallback } from 'react';
import { create } from 'zustand';

/**
 * How each list is being looked at (search, sort, chips) while the app is open.
 * On a wide window the list beside an item is drawn again for every item opened
 * (MasterDetail), and the list behind it on the tab stays: kept here, all of
 * them show the same and none starts over. Not saved: a new visit starts clean.
 */
interface ListViewState {
  values: Record<string, unknown>;
  set: (key: string, value: unknown) => void;
}

export const useListViewStore = create<ListViewState>()((set) => ({
  values: {},
  set: (key, value) => set((state) => ({ values: { ...state.values, [key]: value } })),
}));

/** Where each list was scrolled to, so the list beside an item opens where it was left. */
export const listScrollOffsets = new Map<string, number>();

/** On sign-out: the next person starts with clean lists. */
export function resetListViews(): void {
  useListViewStore.setState({ values: {} });
  listScrollOffsets.clear();
}

/** Like useState, shared by every copy of a list under the same key. */
export function useListViewState<T>(key: string, initial: T): [T, (value: T) => void] {
  const stored = useListViewStore((s) => s.values[key]) as T | undefined;
  const setValue = useListViewStore((s) => s.set);
  const update = useCallback((value: T) => setValue(key, value), [key, setValue]);
  return [stored === undefined ? initial : stored, update];
}
