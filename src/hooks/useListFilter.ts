import { useState } from 'react';

/**
 * Single-choice filter for a list's chips. `available` holds the values that
 * exist in the list right now: when the last item of the selected value is gone
 * its chip disappears too, so the filter resets instead of leaving an empty
 * list that can't be cleared.
 *
 * Returns the selected value (null = all) and a function that selects a value,
 * or clears the filter when the value is already selected.
 */
export function useListFilter<T extends string>(
  available: readonly T[],
): [T | null, (value: T | null) => void] {
  const [selected, setSelected] = useState<T | null>(null);
  const isStale = selected !== null && !available.includes(selected);
  if (isStale) setSelected(null);

  return [
    isStale ? null : selected,
    (value) => setSelected((current) => (current === value ? null : value)),
  ];
}
