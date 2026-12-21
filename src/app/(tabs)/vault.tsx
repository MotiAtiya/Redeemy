import { useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { DocumentsList } from '@/components/redeemy/vault/DocumentsList';
import { VaultGate } from '@/components/redeemy/vault/VaultGate';
import { VaultSwitch, type VaultPart } from '@/components/redeemy/vault/VaultSwitch';
import { WarrantiesList } from '@/components/redeemy/vault/WarrantiesList';
import { isWarrantyExpired } from '@/lib/warrantyUtils';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { WarrantyStatus } from '@/types/warrantyTypes';

/** Documents and warranties: the things kept to be shown or used one day. */
export default function VaultScreen() {
  const { t } = useTranslation();
  // Set by links into a half, such as "back to the warranties" after closing one
  const { show } = useLocalSearchParams<{ show?: string }>();
  const [part, setPart] = useState<VaultPart>(show === 'warranties' ? 'warranties' : 'documents');
  useEffect(() => {
    if (show === 'warranties' || show === 'documents') setPart(show);
  }, [show]);

  const documentCount = useDocumentsStore((s) => s.documents.length);
  const warrantyCount = useWarrantiesStore(
    (s) => s.warranties.filter((w) => w.status === WarrantyStatus.ACTIVE && !isWarrantyExpired(w)).length,
  );

  const parts = useMemo(() => [
    { value: 'documents' as const, label: t('vault.documents', { count: documentCount }) },
    { value: 'warranties' as const, label: t('vault.warranties', { count: warrantyCount }) },
  ], [t, documentCount, warrantyCount]);

  const top = <VaultSwitch label={t('vault.title')} parts={parts} selected={part} onSelect={setPart} />;
  return (
    <VaultGate>
      {part === 'documents'
        ? <DocumentsList title={t('vault.title')} top={top} />
        : <WarrantiesList title={t('vault.title')} top={top} />}
    </VaultGate>
  );
}
