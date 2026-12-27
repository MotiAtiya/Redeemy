import { useEffect } from 'react';
import { useListViewState } from '@/stores/listViewStore';

/**
 * Single-choice filter for a list's chips. `available` holds the values that
 * exist in the list right now: when the last item of the selected value is gone
 * its chip disappears too, so the filter resets instead of leaving an empty
 * list that can't be cleared.
 *
 * `key` names the list: every copy of it shares the choice (listViewStore).
 *
 * Returns the selected value (null = all) and a function that selects a value,
 * or clears the filter when the value is already selected.
 */
export function useListFilter<T extends string>(
  key: string,
  available: readonly T[],
): [T | null, (value: T | null) => void] {
  const [stored, setStored] = useListViewState<T | null>(key, null);
  const isStale = stored !== null && !available.includes(stored);
  // Forgotten, so it does not come back with a new item of that kind
  useEffect(() => {
    if (isStale) setStored(null);
  }, [isStale, setStored]);

  const selected = isStale ? null : stored;
  return [selected, (value) => setStored(selected === value ? null : value)];
}
