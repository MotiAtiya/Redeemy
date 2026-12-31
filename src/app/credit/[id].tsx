import { useRef, useState } from 'react';
import { Alert, I18nManager } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DetailCard, DetailRow } from '@/components/redeemy/DetailRow';
import { DetailScreen } from '@/components/redeemy/DetailScreen';
import { HeroCard } from '@/components/redeemy/HeroCard';
import { IconButton } from '@/components/redeemy/IconButton';
import { LinkRow } from '@/components/redeemy/LinkRow';
import { MissingDateCard } from '@/components/redeemy/SuggestionCard';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { NotesRow } from '@/components/redeemy/NotesRow';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { RemainingAmountSheet } from '@/components/redeemy/RemainingAmountSheet';
import { RedeemAnimation } from '@/components/redeemy/brand/RedeemAnimation';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useItemAction } from '@/hooks/useItemAction';
import { findClubForStore, isPerkMonth, perkMonth } from '@/lib/clubs';
import { hasDayPassed, normalizeTimestamp } from '@/lib/dateUtils';
import { logEvent } from '@/lib/eventLog';
import { exitScreen } from '@/lib/exitScreen';
import { expiryBadge } from '@/lib/expiryBadge';
import { deleteCredit, updateCredit } from '@/lib/firestoreCredits';
import { formatCurrency } from '@/lib/formatCurrency';
import { amountForName } from '@/lib/photoFileName';
import { formatDate } from '@/lib/formatDate';
import { useCreditsStore } from '@/stores/creditsStore';
import { CURRENCY_SYMBOLS, useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { CreditStatus } from '@/types/creditTypes';

export default function CreditDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const colors = useAppTheme();
  const credit = useCreditsStore((s) => s.credits.find((c) => c.id === id));
  const subscriptions = useSubscriptionsStore((s) => s.subscriptions);
  const { removeCredit, updateCredit: updateInStore } = useCreditsStore.getState();
  const { busy, run } = useItemAction();
  const [askingRemaining, setAskingRemaining] = useState(false);
  // Marking as used plays the tear-off while it saves; the screen closes when both are over
  const [celebrating, setCelebrating] = useState(false);
  const redeemSteps = useRef({ animated: false, saved: false });

  if (!credit) return <MissingItem feature="credits" message={t('credit.notFound')} />;
  const c = credit;
  const symbol = CURRENCY_SYMBOLS[c.currency ?? 'ILS'];
  const expirationDate = normalizeTimestamp(c.expirationDate);
  const hasExpired = c.status === CreditStatus.EXPIRED || (!!expirationDate && hasDayPassed(expirationDate));
  const isRedeemed = c.status === CreditStatus.REDEEMED;
  // The user's club at this store: worth knowing at the till
  const club = findClubForStore(subscriptions, c.storeName);
  const clubPerk = club && perkMonth(club);

  function editForm() {
    router.push(`/add-credit?creditId=${c.id}`);
  }

  function closeAfterRedeem(step: 'animated' | 'saved') {
    redeemSteps.current[step] = true;
    if (redeemSteps.current.animated && redeemSteps.current.saved) exitScreen('/(tabs)/credits');
  }

  function setRedeemed(redeemed: boolean) {
    const patch = redeemed
      ? { status: CreditStatus.REDEEMED, redeemedAt: new Date() }
      : { status: CreditStatus.ACTIVE, redeemedAt: undefined };
    void run({
      apply: () => {
        // Here, not before run: offline it stops before apply, and the animation would wait for a save forever
        if (redeemed) {
          redeemSteps.current = { animated: false, saved: false };
          setCelebrating(true);
        }
        updateInStore(c.id, patch);
      },
      save: async () => {
        await updateCredit(c.id, patch, { silent: true });
        void logEvent(redeemed ? 'credit_redeemed' : 'credit_unredeemed', { itemCategory: 'credit', itemId: c.id });
      },
      undo: () => updateInStore(c.id, { status: c.status, redeemedAt: c.redeemedAt }),
      toast: t(redeemed ? 'toasts.creditRedeemed' : 'toasts.creditRestored'),
      error: t(redeemed ? 'credit.markRedeemed.error' : 'credit.restore.error'),
      onDone: () => (redeemed ? closeAfterRedeem('saved') : exitScreen('/(tabs)/credits')),
      onFail: () => setCelebrating(false),
    });
  }

  function saveRemaining(amount: number) {
    void run({
      apply: () => updateInStore(c.id, { amount }),
      save: () => updateCredit(c.id, { amount }),
      undo: () => updateInStore(c.id, { amount: c.amount }),
      toast: t('toasts.creditAmountUpdated'),
      error: t('credit.markRedeemed.error'),
    });
  }

  function askHowMuchWasUsed() {
    Alert.alert(t('credit.markRedeemed.title'), t('credit.markRedeemed.message'), [
      { text: t('credit.markRedeemed.confirm'), onPress: () => setRedeemed(true) },
      { text: t('credit.markRedeemed.partial'), onPress: () => setAskingRemaining(true) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }

  function endedNote(): string {
    const endedAt = normalizeTimestamp(c.redeemedAt);
    if (!isRedeemed) return t('badge.expired');
    return endedAt ? t('credit.redeemedOn', { date: formatDate(endedAt, dateFormat) }) : t('credit.redeemed');
  }

  return (
    <>
      <DetailScreen
        feature="credits"
        kind="credit"
        item={c}
        images={c.images}
        photoCaption={{
          title: c.storeName,
          detail: [formatCurrency(c.amount, symbol), expirationDate ? t('photoViewer.validUntil', { date: formatDate(expirationDate, dateFormat) }) : t(c.dateMissing ? 'badge.dateMissing' : 'badge.noExpiry')].join(' · '),
          code: c.notes?.trim() || undefined,
          fileName: t('photoName.credit', { store: c.storeName, amount: amountForName(c.amount, symbol) }),
        }}
        onEdit={editForm}
        ended={isRedeemed || hasExpired
          ? {
              note: endedNote(),
              // An expired credit needs a new date, which only the form can ask for
              onRestore: hasExpired ? editForm : () => setRedeemed(false),
              restoring: busy,
            }
          : null}
        deletion={{
          message: t('credit.delete.message', { storeName: c.storeName }),
          removeFromStore: () => removeCredit(c.id),
          deleteFromServer: () => deleteCredit(c.id),
        }}
        footer={
          <PrimaryButton label={t('credit.markRedeemed.button')} icon="checkmark-circle-outline" onPress={askHowMuchWasUsed} loading={busy} />
        }
      >
        <HeroCard
          name={c.storeName}
          main={formatCurrency(c.amount, symbol)}
          isAmount
          badge={isRedeemed ? { text: t('credit.redeemed'), tone: 'neutral' } : expiryBadge(expirationDate, t, c.dateMissing)}
        />
        {c.dateMissing && !isRedeemed && <MissingDateCard target={{ kind: 'credit', item: c }} />}
        <DetailCard>
          <DetailRow
            icon="calendar-outline"
            label={t('credit.detail.expires')}
            value={expirationDate ? formatDate(expirationDate, dateFormat) : t(c.dateMissing ? 'badge.dateMissing' : 'credit.detail.noExpiry')}
          />
          {club && (
            <DetailRow
              icon="pricetag-outline"
              label={t('club.memberHere')}
              value={clubPerk
                ? t(isPerkMonth(club) ? `club.memberPerkNow_${club.perkType}` : `club.memberPerk_${club.perkType}`, {
                    name: club.serviceName,
                    month: t(`home.month.${clubPerk - 1}`),
                  })
                : club.serviceName}
              action={
                <IconButton
                  icon={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
                  label={t('club.open')}
                  size={20}
                  color={colors.textTertiary}
                  onPress={() => router.push(`/subscription/${club.id}`)}
                />
              }
            />
          )}
          {!!c.notes && <NotesRow label={t('credit.detail.notes')} notes={c.notes} />}
          {!!c.link && <LinkRow label={t('credit.detail.link')} url={c.link} />}
        </DetailCard>
      </DetailScreen>
      {celebrating && <RedeemAnimation onDone={() => closeAfterRedeem('animated')} />}
      <RemainingAmountSheet
        visible={askingRemaining}
        amount={c.amount}
        symbol={symbol}
        onSave={saveRemaining}
        onClose={() => setAskingRemaining(false)}
      />
    </>
  );
}
