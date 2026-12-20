import { ChoiceSheet } from './ChoiceSheet';

export interface DaysOption {
  /** The numeric value stored in settings (e.g. 0 for "none", 7 for "1 week"). */
  days: number;
  /** Already-translated label (e.g. "1 week", "אין", "3 ימים"). */
  label: string;
}

interface Props {
  visible: boolean;
  title: string;
  options: DaysOption[];
  selected: number;
  onSelect: (days: number) => void;
  onClose: () => void;
}

/** Picker for "how many days before" a reminder comes. */
export function DaysPickerSheet({ options, ...props }: Props) {
  return <ChoiceSheet {...props} options={options.map(({ days, label }) => ({ value: days, label }))} />;
}
