import { useState } from 'react';
import { Alert } from 'react-native';
import { VaultGate } from '@/components/redeemy/vault/VaultGate';
import { WarrantyClaimSheet } from '@/components/redeemy/WarrantyClaimSheet';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DetailCard, DetailRow } from '@/components/redeemy/DetailRow';
import { DetailScreen } from '@/components/redeemy/DetailScreen';
import { HeroCard } from '@/components/redeemy/HeroCard';
import { LinkRow } from '@/components/redeemy/LinkRow';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { NotesRow } from '@/components/redeemy/NotesRow';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { useItemAction } from '@/hooks/useItemAction';
import { hasDayPassed, normalizeTimestamp } from '@/lib/dateUtils';
import { logEvent } from '@/lib/eventLog';
import { exitScreen } from '@/lib/exitScreen';
import { expiryBadge } from '@/lib/expiryBadge';
import { deleteWarranty, updateWarranty } from '@/lib/firestoreWarranties';
import { formatDate } from '@/lib/formatDate';
import { getWarrantyDisplayName } from '@/lib/warrantyUtils';
import { useSettingsStore } from '@/stores/settingsStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { WarrantyStatus } from '@/types/warrantyTypes';

export default function GatedWarrantyDetailScreen() {
  return (
    <VaultGate>
      <WarrantyDetailScreen />
    </VaultGate>
  );
}

function WarrantyDetailScreen() {
  const router = useRouter();
  // `claim` opens "something broke" right away (from the home screen)
  const { id, claim } = useLocalSearchParams<{ id: string; claim?: string }>();
  const [claimOpen, setClaimOpen] = useState(claim === '1');
  const { t, i18n } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const warranty = useWarrantiesStore((s) => s.warranties.find((w) => w.id === id));
  const { removeWarranty, updateWarranty: updateInStore } = useWarrantiesStore.getState();
  const { busy, run } = useItemAction();

  if (!warranty) return <MissingItem feature="warranties" message={t('warranty.notFound')} />;
  const w = warranty;
  const product = getWarrantyDisplayName(w, i18n.language);
  const expirationDate = w.noExpiry ? undefined : normalizeTimestamp(w.expirationDate);
  const hasExpired = w.status === WarrantyStatus.EXPIRED || (!!expirationDate && hasDayPassed(expirationDate));
  const isClosed = w.status === WarrantyStatus.CLOSED;

  function editForm() {
    router.push(`/add-warranty?warrantyId=${w.id}`);
  }

  function setClosed(closed: boolean) {
    const patch = closed
      ? { status: WarrantyStatus.CLOSED, closedAt: new Date() }
      : { status: WarrantyStatus.ACTIVE, closedAt: undefined };
    void run({
      apply: () => updateInStore(w.id, patch),
      save: async () => {
        // Closing has an event of its own; bringing back is logged as an ordinary update
        await updateWarranty(w.id, patch, { silent: closed });
        if (closed) void logEvent('warranty_closed', { itemCategory: 'warranty', itemId: w.id });
      },
      undo: () => updateInStore(w.id, { status: w.status, closedAt: w.closedAt }),
      toast: t(closed ? 'toasts.warrantyClosed' : 'toasts.warrantyRestored'),
      error: t(closed ? 'warranty.markClosed.error' : 'warranty.restore.error'),
      onDone: () => exitScreen('/(tabs)/vault?show=warranties'),
    });
  }

  function confirmClose() {
    Alert.alert(t('warranties.closedConfirm.title'), t('warranties.closedConfirm.message'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('warranties.closedConfirm.confirm'), onPress: () => setClosed(true) },
    ]);
  }

  const closedAt = normalizeTimestamp(w.closedAt);
  const endedNote = !isClosed
    ? t('badge.expired')
    : closedAt ? t('warranty.closedOn', { date: formatDate(closedAt, dateFormat) }) : t('warranties.closedToast');

  return (
    <DetailScreen
      feature="warranties"
      kind="warranty"
      item={w}
      images={w.images ?? (w.imageUrl ? [{ url: w.imageUrl, thumbnailUrl: w.thumbnailUrl ?? w.imageUrl }] : [])}
      photoCaption={{
        title: product || w.storeName,
        detail: [product ? w.storeName : '', expirationDate ? t('photoViewer.validUntil', { date: formatDate(expirationDate, dateFormat) }) : t('badge.noExpiry')].filter(Boolean).join(' · '),
        code: w.notes?.trim() || undefined,
        fileName: t('photoName.warranty', { name: [product, w.storeName].filter(Boolean).join(' - ') }),
      }}
      onEdit={editForm}
      ended={isClosed || hasExpired
        ? {
            note: endedNote,
            // An expired warranty needs a new date, which only the form can ask for
            onRestore: hasExpired ? editForm : () => setClosed(false),
            restoring: busy,
          }
        : null}
      deletion={{
        message: t('warranty.delete.message', { productName: product || w.storeName }),
        removeFromStore: () => removeWarranty(w.id),
        deleteFromServer: () => deleteWarranty(w.id),
      }}
      footer={
        <>
          <PrimaryButton label={t('warrantyClaim.button')} icon="construct-outline" onPress={() => setClaimOpen(true)} />
          <PrimaryButton
            label={t('warranties.markClosed')}
            icon="checkmark-circle-outline"
            variant="outline"
            onPress={confirmClose}
            loading={busy}
          />
        </>
      }
    >
      <HeroCard
        name={product ? w.storeName : undefined}
        main={product || w.storeName}
        detail={[w.brand, w.model].filter(Boolean).join(' · ')}
        badge={expiryBadge(expirationDate, t)}
      />
      <DetailCard>
        <DetailRow
          icon="calendar-outline"
          label={t('warranty.detail.expires')}
          value={expirationDate ? formatDate(expirationDate, dateFormat) : t('warranty.detail.noExpiry')}
        />
        {!!w.notes && <NotesRow label={t('warranty.detail.notes')} notes={w.notes} />}
        {!!w.link && <LinkRow label={t('warranty.detail.link')} url={w.link} />}
      </DetailCard>
      <WarrantyClaimSheet warranty={w} visible={claimOpen} onClose={() => setClaimOpen(false)} />
    </DetailScreen>
  );
}
