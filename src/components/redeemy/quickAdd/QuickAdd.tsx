import { useCallback, useEffect, useState, type RefObject } from 'react';
import { Alert, BackHandler } from 'react-native';
import { useTranslation } from 'react-i18next';
import { documentTypeInfo } from '@/constants/documentTypes';
import { useFormExitConfirmation } from '@/hooks/useFormExitConfirmation';
import { guessCreditCategory } from '@/lib/creditUtils';
import { createCredit, updateCredit } from '@/lib/firestoreCredits';
import { createDocument, updateDocument } from '@/lib/firestoreDocuments';
import { createOccasion, updateOccasion } from '@/lib/firestoreOccasions';
import { createSubscription, updateSubscription } from '@/lib/firestoreSubscriptions';
import { parseAmountToAgot } from '@/lib/formatCurrency';
import { blockedOffline } from '@/lib/itemDialogs';
import {
  canSaveQuick,
  EMPTY_ANSWER,
  QUICK_ITEMS,
  quickBirthdayDetails,
  quickCreditDetails,
  quickDocumentDetails,
  quickMissing,
  quickSubscriptionDetails,
  type QuickAnswer,
  type QuickItem,
} from '@/lib/quickStart';
import { leavePermissionToScreen } from '@/lib/reminders/deliverReminders';
import { saveItem } from '@/lib/saveItem';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useFamilyStore } from '@/stores/familyStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import type { Credit } from '@/types/creditTypes';
import type { Document } from '@/types/documentTypes';
import type { Occasion } from '@/types/occasionTypes';
import type { Subscription } from '@/types/subscriptionTypes';
import { QuickDone } from './QuickDone';
import { QuickFill } from './QuickFill';
import { QuickPick } from './QuickPick';
import type { Saved } from './useSavedItems';
import { useFirstName } from './useReminderWords';
import { useQuickNames } from './useQuickNames';

/** What was ticked and answered, not saved yet. */
export interface QuickDraft {
  picked: string[];
  answers: Record<string, QuickAnswer>;
}

interface Props {
  /** Keeps the answers while the first page is shown again. */
  draft?: RefObject<QuickDraft | null>;
  /** Someone new: their own papers, and the words of a beginning. */
  firstTime: boolean;
  /** Back from the first step. */
  onLeave: () => void;
  /** As soon as something is saved, before the question about reminders. */
  onSaved?: () => void;
  onFinish: () => void;
}

const isPersonal = (item: QuickItem) => item.kind === 'document' && documentTypeInfo(item.type).owner !== 'vehicle';

/** Several items in one go: tick, answer a question or two about each, and see when they will be reminded of. */
export function QuickAdd({ draft, firstTime, onLeave, onSaved, onFinish }: Props) {
  const { t } = useTranslation();
  const { serviceName } = useQuickNames();
  const me = useFirstName();
  const members = useFamilyStore((s) => s.family?.memberList);
  const documents = useDocumentsStore((s) => s.documents);

  const [step, setStep] = useState<'pick' | 'fill' | 'done'>('pick');
  const [picked, setPicked] = useState<string[]>(() => draft?.current?.picked ?? []);
  const [answers, setAnswers] = useState<Record<string, QuickAnswer>>(() => draft?.current?.answers ?? {});
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Record<string, Saved>>({});

  useEffect(() => {
    if (draft) draft.current = { picked, answers };
  }, [draft, picked, answers]);

  const items = QUICK_ITEMS.filter((item) => picked.includes(item.id));
  const unsaved = items.filter((item) => !saved[item.id]);

  // The people of the household: the user, the family, and whoever already has papers here.
  // Someone new is not asked: the papers are theirs, unless we don't know their name
  const household = firstTime && me ? null : [...new Set([
    me,
    ...(members ?? []).map((member) => member.displayName.split(' ')[0]),
    ...documents.filter((d) => (documentTypeInfo(d.type).owner ?? 'person') === 'person').map((d) => d.ownerName.trim()),
  ].filter(Boolean))];

  useFormExitConfirmation(step !== 'done' && !saving && picked.length > 0);

  // Not while saving: leaving then would forget what was saved, and a second try would add it twice
  const goBack = useCallback(() => {
    if (!saving) setStep(Object.keys(saved).length > 0 ? 'done' : 'pick');
  }, [saved, saving]);

  // Android's back button goes a step back, like the arrow
  useEffect(() => {
    if (step !== 'fill') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { goBack(); return true; });
    return () => subscription.remove();
  }, [step, goBack]);

  function toggle(item: QuickItem) {
    setPicked((ids) => (ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id]));
    setAnswers((all) => {
      if (all[item.id]) return all; // Ticked again: what was already answered stays
      if (!household || !isPersonal(item)) return { ...all, [item.id]: EMPTY_ANSWER };
      const name = likelyOwner(item);
      return { ...all, [item.id]: { ...EMPTY_ANSWER, name, otherName: !name } };
    });
  }

  /** The first in the household who has no such paper yet; empty when everyone does. */
  function likelyOwner(item: QuickItem): string {
    const owners = documents.filter((d) => item.kind === 'document' && d.type === item.type).map((d) => d.ownerName.trim());
    return household?.find((name) => !owners.includes(name)) ?? '';
  }

  const answer = (id: string, change: Partial<QuickAnswer>) =>
    setAnswers((all) => ({ ...all, [id]: { ...all[id], ...change } }));

  function fill(id?: string) {
    setOpen(id ?? unsaved.find((item) => quickMissing(item, answers[item.id]) !== null)?.id ?? null);
    setStep('fill');
  }

  async function create(item: QuickItem): Promise<Saved> {
    const given = answers[item.id];
    const settings = useSettingsStore.getState();
    switch (item.kind) {
      case 'document': {
        const store = useDocumentsStore.getState();
        const owner = given.name.trim() || (isPersonal(item) ? me : t('quickAdd.myCar'));
        const id = await saveItem<Document>({
          existing: undefined,
          details: quickDocumentDetails(item.type, given.date, owner),
          store: { add: store.addDocument, update: store.updateDocument, remove: store.removeDocument },
          create: createDocument,
          update: updateDocument,
        });
        return { kind: 'document', id };
      }
      case 'group':
      case 'service': {
        const store = useSubscriptionsStore.getState();
        const id = await saveItem<Subscription>({
          existing: undefined,
          details: quickSubscriptionDetails(
            serviceName(item, given)!,
            parseAmountToAgot(given.price),
            settings.currency,
            settings.subscriptionReminderDays,
            item.kind === 'group' ? item.group.category : undefined,
          ),
          store: { add: store.addSubscription, update: store.updateSubscription, remove: store.removeSubscription },
          create: createSubscription,
          update: updateSubscription,
        });
        return { kind: 'subscription', id };
      }
      case 'birthday': {
        const store = useOccasionsStore.getState();
        const id = await saveItem<Occasion>({
          existing: undefined,
          details: quickBirthdayDetails(given),
          store: { add: store.addOccasion, update: store.updateOccasion, remove: store.removeOccasion },
          create: createOccasion,
          update: updateOccasion,
        });
        return { kind: 'occasion', id };
      }
      case 'credit': {
        const store = useCreditsStore.getState();
        const id = await saveItem<Credit>({
          existing: undefined,
          details: quickCreditDetails(given, settings.currency, settings.creditReminderDays, guessCreditCategory(given.name, store.credits)),
          store: { add: store.addCredit, update: store.updateCredit, remove: store.removeCredit },
          create: createCredit,
          update: updateCredit,
        });
        return { kind: 'credit', id };
      }
    }
  }

  /** Saves whatever can be saved and was not yet, so a second try never adds an item twice. */
  async function save() {
    if (saving || blockedOffline()) return;
    // The items reach the reminders before the last step does, and that step is the one to ask
    leavePermissionToScreen(true);
    setSaving(true);
    const ready = unsaved.filter((item) => canSaveQuick(item, answers[item.id]));
    const results = await Promise.allSettled(ready.map(create));
    const added: Record<string, Saved> = {};
    let failed = 0;
    results.forEach((result, i) => {
      if (result.status === 'fulfilled') added[ready[i].id] = result.value;
      else {
        failed++;
        console.error('Quick add save failed:', result.reason);
      }
    });
    const all = { ...saved, ...added };
    setSaved(all);
    setSaving(false);
    if (Object.keys(added).length > 0) onSaved?.();
    if (failed > 0) Alert.alert(t('common.error'), t('quickAdd.failed', { count: failed }));
    if (Object.keys(all).length > 0) setStep('done');
  }

  switch (step) {
    case 'pick':
      return (
        <QuickPick
          firstTime={firstTime}
          picked={picked}
          onToggle={toggle}
          onContinue={() => fill()}
          onLeave={onLeave}
          onSkip={onFinish}
        />
      );
    case 'fill':
      return (
        <QuickFill
          items={unsaved}
          answers={answers}
          onAnswer={answer}
          open={open}
          onOpen={setOpen}
          household={household}
          onBack={goBack}
          onSave={save}
          saving={saving}
        />
      );
    case 'done':
      return (
        <QuickDone
          firstTime={firstTime}
          items={items}
          answers={answers}
          saved={saved}
          onComplete={fill}
          onFinish={onFinish}
        />
      );
  }
}
