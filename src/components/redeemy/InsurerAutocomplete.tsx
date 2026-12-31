import { useMemo } from 'react';
import { AutocompleteInput, type AutocompleteItem } from '@/components/redeemy/AutocompleteInput';
import { HEALTH_FUNDS, INSURERS, TRAVEL_INSURERS } from '@/data/insurers';
import { useDocumentsStore } from '@/stores/documentsStore';
import type { DocumentType } from '@/types/documentTypes';

interface Props {
  type: DocumentType;
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
}

/** The insurance company: the ones already used first, then the known ones. */
export function InsurerAutocomplete({ type, value, onChange, label, placeholder }: Props) {
  const documents = useDocumentsStore((s) => s.documents);

  const suggestions = useMemo<AutocompleteItem[]>(() => {
    const typed = value.trim().toLowerCase();
    if (!typed) return [];
    const used = documents.flatMap((d) => (d.insurer ? [d.insurer] : []));
    const known = [
      ...(type === 'health_insurance' ? HEALTH_FUNDS : []),
      ...(type === 'travel_insurance' ? TRAVEL_INSURERS : []),
      ...INSURERS,
    ];
    return [...new Set([...used, ...known])]
      .filter((name) => name.toLowerCase().includes(typed) && name.toLowerCase() !== typed)
      .map((name) => ({ label: name, value: name, icon: 'shield-checkmark-outline' }));
  }, [documents, type, value]);

  return (
    <AutocompleteInput
      value={value}
      suggestions={suggestions}
      onChangeText={onChange}
      onSelect={(item) => onChange(item.value)}
      label={label}
      placeholder={placeholder}
      autoCapitalize="words"
    />
  );
}
