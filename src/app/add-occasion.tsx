import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams } from 'expo-router';
import { ChoiceCards } from '@/components/redeemy/ChoiceCards';
import { ChoiceChips } from '@/components/redeemy/ChoiceChips';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { FormField } from '@/components/redeemy/FormField';
import { FieldLabel, FormStep } from '@/components/redeemy/FormStep';
import { FormSwitch } from '@/components/redeemy/FormSwitch';
import { HebrewDatePicker } from '@/components/redeemy/HebrewDatePicker';
import { MissingItem } from '@/components/redeemy/MissingItem';
import { StepDatePicker } from '@/components/redeemy/StepDatePicker';
import { StepFormScreen } from '@/components/redeemy/StepFormScreen';
import { SummaryStep } from '@/components/redeemy/SummaryStep';
import { OCCASION_TYPES, OCCASION_TYPE_ICONS } from '@/constants/occasionTypeIcons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useItemSave } from '@/hooks/useItemSave';
import { useStepForm } from '@/hooks/useStepForm';
import { createOccasion, updateOccasion } from '@/lib/firestoreOccasions';
import { formatDate } from '@/lib/formatDate';
import {
  dependsOnAdarCustom,
  formatHebrewDate,
  formatHebrewDayMonth,
  getNextOccasionDate,
  movesToAdarII,
} from '@/lib/hebrewDate';
import { resolveHebrewDate, type HebrewDateFields } from '@/lib/hebrewDateInput';
import {
  asksSunset,
  markingOf,
  newOccasionDateAnswers,
  occasionDate,
  occasionDateAnswers,
  switchEntry,
  type Calendar,
  type OccasionDate,
  type OccasionDateAnswers,
} from '@/lib/occasionForm';
import { relativeWordIn } from '@/lib/occasionLists';
import { formatGregorianDayMonth } from '@/lib/occasionTitle';
import { saveItem } from '@/lib/saveItem';
import { textStart } from '@/lib/textStart';
import { useAuthStore } from '@/stores/authStore';
import { useFamilyStore } from '@/stores/familyStore';
import { useOccasionListsStore } from '@/stores/occasionListsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import type { AdarCustom, Occasion, OccasionType } from '@/types/occasionTypes';

type StepId = 'type' | 'label' | 'name' | 'date' | 'marking' | 'list' | 'summary';
/** Where the occasion is kept: at home (the user's own, or the household's) or a shared list's id. */
const HOME = 'home';

const FALLBACK = '/(tabs)/occasions';

export default function AddOccasionScreen() {
  const { t } = useTranslation();
  const { occasionId, listId } = useLocalSearchParams<{ occasionId?: string; listId?: string }>();
  const ready = useOccasionsStore((s) => !occasionId || s.occasions.some((item) => item.id === occasionId));
  // The form is filled once, when it opens, so an edit must wait for its item
  if (!ready) return <MissingItem feature="occasions" message={t('occasion.notFound')} />;
  return <AddOccasionForm occasionId={occasionId} listId={listId} />;
}

function AddOccasionForm({ occasionId, listId }: { occasionId?: string; listId?: string }) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const [existing] = useState(() => useOccasionsStore.getState().occasions.find((o) => o.id === occasionId));

  const [type, setType] = useState<OccasionType>(existing?.type ?? 'birthday');
  const [customLabel, setCustomLabel] = useState(existing?.customLabel ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [nameNote, setNameNote] = useState(existing?.nameNote ?? '');
  // The calendar the date is typed in, the one it is marked by, and the date itself (lib/occasionForm.ts)
  const [answers, setAnswers] = useState<OccasionDateAnswers>(() =>
    existing ? occasionDateAnswers(existing) : newOccasionDateAnswers('birthday'),
  );
  const [adarCustom, setAdarCustom] = useState<AdarCustom>(existing?.adarCustom ?? 'both');
  const [notes, setNotes] = useState(existing?.notes ?? '');

  // Shared lists: asked when the user is in one, and only of the occasion's owner (only they may move it)
  const user = useAuthStore((s) => s.currentUser);
  const family = useFamilyStore((s) => s.family);
  const familyId = useSettingsStore((s) => s.familyId);
  const lists = useOccasionListsStore((s) => s.lists);
  const asksList = lists.length > 0 && (!existing || existing.userId === user?.uid);
  const [place, setPlace] = useState<string>(() => {
    const start = existing ? existing.listId : listId;
    return start && useOccasionListsStore.getState().lists.some((l) => l.id === start) ? start : HOME;
  });
  const chosenList = lists.find((l) => l.id === place);
  const relativeWord = chosenList ? relativeWordIn(name) : null;

  const isOther = type === 'other';
  const marking = markingOf(answers, type);
  const useHebrewDate = marking === 'hebrew';
  const date = occasionDate(answers, marking);
  const { eventDate, afterSunset, hebrewDate } = date;
  const dateAnswered = !!eventDate;
  const asksAdarCustom = useHebrewDate && !!hebrewDate && dependsOnAdarCustom(type, hebrewDate);

  const { saving, save } = useItemSave('occasion', !!existing, FALLBACK);
  const form = useStepForm<StepId>({
    steps: [
      'type', ...(isOther ? (['label'] as const) : []), 'name', 'date', 'marking', ...(asksList ? (['list'] as const) : []), 'summary',
    ],
    isEditing: !!existing,
    // What would be saved, so looking at the other calendar is not a change
    values: [type, customLabel, name, nameNote, eventDate, afterSunset, useHebrewDate, adarCustom, notes, place],
    saving,
    fallback: FALLBACK,
  });

  const hasLabel = !isOther || customLabel.trim().length > 0;
  const hasName = name.trim().length > 0;
  const answered: Record<StepId, boolean> = {
    type: true,
    label: hasLabel,
    name: hasName,
    date: dateAnswered,
    marking: dateAnswered,
    list: true,
    summary: hasLabel && hasName && dateAnswered,
  };

  function chooseType(next: OccasionType) {
    setType(next);
    // A yahrzeit is kept by the Hebrew date, so a new one is entered that way unless the user already chose
    if (!existing && !eventDate) setAnswers(newOccasionDateAnswers(next));
  }

  const changeAnswers = (change: Partial<OccasionDateAnswers>) => setAnswers((current) => ({ ...current, ...change }));
  const changeEntry = (entry: Calendar) => setAnswers((current) => switchEntry(current, type, entry));

  /** "כל שנה בכ״א בכסלו": the date as it comes back each year in a calendar. */
  function yearlyText(calendar: Calendar, { eventDate: day, hebrewDate: hebrew }: OccasionDate): string {
    if (calendar === 'hebrew') return hebrew ? formatHebrewDayMonth(hebrew) : '';
    return day ? formatGregorianDayMonth(day, t) : '';
  }

  /** Where the occasion goes, when that changes. Only its owner ever sends these fields. */
  function placeFields(): Partial<Occasion> {
    const newListId = asksList && chosenList ? chosenList.id : undefined;
    if (!existing) return { listId: newListId };
    if (!asksList || newListId === existing.listId) return {};
    const creator = user
      ? { createdBy: user.uid, createdByName: user.displayName ?? user.email?.split('@')[0] ?? 'Member' }
      : {};
    // Into a list it leaves the household; out of one it comes back home
    return newListId
      ? { listId: newListId, familyId: undefined, ...creator }
      : { listId: undefined, familyId: familyId ?? undefined, ...(familyId ? creator : {}) };
  }

  function handleSave() {
    if (!eventDate) return;
    const store = useOccasionsStore.getState();
    void save(() =>
      saveItem<Occasion>({
        existing,
        details: {
          type,
          name: name.trim(),
          eventDate,
          afterSunset,
          useHebrewDate,
          customLabel: isOther ? customLabel.trim() : undefined,
          nameNote: nameNote.trim() || undefined,
          hebrewDateStr: useHebrewDate && hebrewDate ? formatHebrewDate(hebrewDate) : undefined,
          hebrewDay: useHebrewDate ? hebrewDate?.getDate() : undefined,
          hebrewMonth: useHebrewDate ? hebrewDate?.getMonth() : undefined,
          adarCustom: asksAdarCustom ? adarCustom : undefined,
          notes: notes.trim() || undefined,
          ...placeFields(),
        },
        store: { add: store.addOccasion, update: store.updateOccasion, remove: store.removeOccasion },
        create: createOccasion,
        update: updateOccasion,
      }),
    );
  }

  /** The date as it was typed, in its calendar. */
  function dateText(): string {
    if (!eventDate) return '';
    const typed = answers.entry === 'hebrew' && hebrewDate ? formatHebrewDate(hebrewDate) : formatDate(eventDate, dateFormat);
    return afterSunset ? t('addOccasion.summary.evening', { date: typed }) : typed;
  }

  const noteLabel = t('common.optional', { label: t('addOccasion.nameNote.label') });
  const secondary = [styles.text, { color: colors.textSecondary }];

  function renderDateStep() {
    const typedHebrew = answers.entry === 'hebrew' ? resolveHebrewDate(answers.hebrewFields).date : undefined;
    return (
      <FormStep title={t('addOccasion.step.date')} subtitle={t('addOccasion.dateSub')}>
        <View style={styles.calendar}>
          <ChoiceChips<Calendar>
            label={t('addOccasion.step.date')}
            options={[
              { value: 'gregorian', label: t('addOccasion.calendarGregorian') },
              { value: 'hebrew', label: t('addOccasion.calendarHebrew') },
            ]}
            selected={answers.entry}
            onSelect={changeEntry}
          />
        </View>

        {answers.entry === 'hebrew' ? (
          <>
            <HebrewDatePicker
              value={answers.hebrewFields}
              onChange={(hebrewFields: HebrewDateFields) => changeAnswers({ hebrewFields })}
            />
            {typedHebrew && (
              <Text style={[secondary, styles.gregorian]}>
                {t('addOccasion.hebrewInput.gregorian', { date: formatDate(typedHebrew.greg(), dateFormat) })}
              </Text>
            )}
          </>
        ) : (
          <StepDatePicker
            value={answers.gregorianDate}
            onChange={(gregorianDate) => changeAnswers({ gregorianDate })}
            label={t('addOccasion.step.date')}
            maximumDate={new Date()}
          />
        )}
      </FormStep>
    );
  }

  function renderMarkingStep() {
    const option = (calendar: Calendar) => {
      const shown = occasionDate(answers, calendar);
      const yearly = t(`addOccasion.marking.yearly.${calendar}`, { date: yearlyText(calendar, shown) });
      if (calendar === 'gregorian' || !shown.eventDate) return yearly;
      // The Hebrew date moves in the Gregorian calendar: say when it falls next
      const next = getNextOccasionDate({
        type, eventDate: shown.eventDate, afterSunset: shown.afterSunset, useHebrewDate: true, adarCustom,
        hebrewDay: shown.hebrewDate?.getDate(), hebrewMonth: shown.hebrewDate?.getMonth(),
      });
      return `${yearly}\n${t('addOccasion.marking.next', { date: formatDate(next, dateFormat) })}`;
    };

    const details = (calendar: Calendar) => {
      const sunset = asksSunset(answers.entry, calendar);
      const adarNote = calendar === 'hebrew' && !!hebrewDate && movesToAdarII(type, hebrewDate);
      // Its reminder comes when the Hebrew day begins, in the evening: not what anyone expects
      const reminderNote = calendar === 'hebrew';
      if (!sunset && !asksAdarCustom && !adarNote && !reminderNote) return null;
      return (
        <View>
          {sunset && (
            <>
              <FormSwitch
                label={t('addOccasion.afterSunset')}
                value={answers.afterSunset}
                onChange={(value) => changeAnswers({ afterSunset: value })}
              />
              <Text style={secondary}>{t(`addOccasion.sunsetNote.${calendar}`)}</Text>
            </>
          )}
          {adarNote && <Text style={[secondary, styles.adarNote]}>{t('addOccasion.adar.secondNote')}</Text>}
          {asksAdarCustom && (
            <>
              <FieldLabel>{t('addOccasion.adar.title')}</FieldLabel>
              <ChoiceChips<AdarCustom>
                label={t('addOccasion.adar.title')}
                options={(['first', 'second', 'both'] as const).map((value) => ({ value, label: t(`occasions.adar.${value}`) }))}
                selected={adarCustom}
                onSelect={setAdarCustom}
              />
              <Text style={[secondary, styles.adarNote]}>{t('addOccasion.adar.note')}</Text>
            </>
          )}
          {reminderNote && (
            <Text style={[secondary, (sunset || adarNote || asksAdarCustom) && styles.adarNote]}>
              {t('addOccasion.reminderNote')}
              {/* Never a memorial candle reminder on Shabbat or a festival */}
              {type === 'yahrzeit' && ` ${t('addOccasion.reminderNoteYahrzeit')}`}
            </Text>
          )}
        </View>
      );
    };

    return (
      <FormStep title={t('addOccasion.step.marking')} subtitle={t('addOccasion.markingSub')}>
        <ChoiceCards<Calendar>
          label={t('addOccasion.step.marking')}
          options={(['hebrew', 'gregorian'] as const).map((calendar) => ({
            value: calendar,
            title: t(`addOccasion.marking.${calendar}`),
            description: option(calendar),
            icon: calendar === 'hebrew' ? 'star-outline' : 'calendar-outline',
          }))}
          selected={marking}
          onSelect={(value) => changeAnswers({ marking: value })}
          renderDetails={details}
        />
      </FormStep>
    );
  }

  function renderStep() {
    switch (form.step) {
      case 'type':
        return (
          <FormStep title={t('addOccasion.step.type')}>
            <ChoiceCards
              label={t('addOccasion.step.type')}
              options={OCCASION_TYPES.map((value) => ({ value, title: t(`occasions.types.${value}`), icon: OCCASION_TYPE_ICONS[value] }))}
              selected={type}
              onSelect={chooseType}
            />
          </FormStep>
        );
      case 'label':
        return (
          <FormStep title={t('addOccasion.step.label')}>
            <FormField
              value={customLabel}
              onChangeText={setCustomLabel}
              label={t('addOccasion.step.label')}
              placeholder={t('addOccasion.customLabelPlaceholder')}
              autoFocus
              autoCapitalize="sentences"
              returnKeyType="next"
              onSubmitEditing={hasLabel ? form.goNext : undefined}
            />
          </FormStep>
        );
      case 'name':
        return (
          <FormStep title={t('addOccasion.step.name')}>
            <FormField
              value={name}
              onChangeText={setName}
              label={t('addOccasion.step.name')}
              placeholder={t('addOccasion.namePlaceholder')}
              autoFocus
              autoCapitalize="words"
              returnKeyType="next"
              onSubmitEditing={hasName ? form.goNext : undefined}
            />
            <FieldLabel>{noteLabel}</FieldLabel>
            <FormField
              value={nameNote}
              onChangeText={setNameNote}
              label={noteLabel}
              placeholder={t('addOccasion.nameNote.placeholder')}
              autoCapitalize="sentences"
              returnKeyType="done"
            />
          </FormStep>
        );
      case 'date':
        return renderDateStep();
      case 'marking':
        return renderMarkingStep();
      case 'list':
        return (
          <FormStep title={t('addOccasion.step.list')} subtitle={t('addOccasion.listSub')}>
            <ChoiceCards
              label={t('addOccasion.step.list')}
              options={[
                {
                  value: HOME,
                  title: t(family ? 'occasionLists.home' : 'occasionLists.mine'),
                  description: family
                    ? t('occasionLists.memberCount', { count: family.memberList.length })
                    : t('occasionLists.onlyYou'),
                  icon: family ? 'home-outline' : 'person-outline',
                },
                ...lists.map((list) => ({
                  value: list.id,
                  title: list.name,
                  description: t('occasionLists.memberCount', { count: list.memberIds.length }),
                  icon: 'people-outline' as const,
                })),
              ]}
              selected={place}
              onSelect={setPlace}
            />
            {!!relativeWord && (
              <View style={[styles.hint, { backgroundColor: colors.primarySurface }]}>
                <Text style={[styles.hintTitle, { color: colors.textPrimary }]}>{t('addOccasion.nameHint.title')}</Text>
                <Text style={[styles.text, { color: colors.textPrimary }]}>{t('addOccasion.nameHint.body', { word: relativeWord })}</Text>
                <PrimaryButton variant="outline" label={t('addOccasion.nameHint.action')} onPress={() => form.openStep('name')} />
              </View>
            )}
          </FormStep>
        );
      case 'summary': {
        const editDate = () => form.openStep('date');
        return (
          <SummaryStep
            title={t('addOccasion.step.summary')}
            rows={[
              {
                label: t('addOccasion.summary.type'),
                value: t(`occasions.types.${type}`),
                icon: OCCASION_TYPE_ICONS[type],
                onEdit: () => form.openStep('type'),
              },
              isOther
                ? { label: t('addOccasion.step.label'), value: customLabel.trim(), onEdit: () => form.openStep('label') }
                : null,
              {
                label: t('addOccasion.summary.name'),
                value: hasName && nameNote.trim() ? `${name.trim()} (${nameNote.trim()})` : name.trim(),
                onEdit: () => form.openStep('name'),
              },
              { label: t('addOccasion.summary.date'), value: dateText(), onEdit: editDate },
              dateAnswered
                ? {
                    label: t('addOccasion.summary.marking'),
                    value: t(`addOccasion.summary.markingValue.${marking}`, { date: yearlyText(marking, date) }),
                    onEdit: () => form.openStep('marking'),
                  }
                : null,
              asksAdarCustom
                ? {
                    label: t('occasion.detail.leapYear'),
                    value: t(`occasions.adar.${adarCustom}`),
                    onEdit: () => form.openStep('marking'),
                  }
                : null,
              asksList
                ? {
                    label: t('addOccasion.summary.list'),
                    value: chosenList?.name ?? t(family ? 'occasionLists.home' : 'occasionLists.mine'),
                    onEdit: () => form.openStep('list'),
                  }
                : null,
            ]}
            notes={{ placeholder: t('addOccasion.notesPlaceholder'), value: notes, onChange: setNotes }}
          />
        );
      }
    }
  }

  return (
    <StepFormScreen
      title={t(existing ? 'addOccasion.titleEdit' : 'addOccasion.title')}
      form={form}
      canContinue={answered[form.step]}
      saveLabel={t('common.save')}
      onSave={handleSave}
      saving={saving}
    >
      {renderStep()}
    </StepFormScreen>
  );
}

const styles = StyleSheet.create({
  calendar: { marginBottom: 20 },
  text: { fontSize: 14, lineHeight: 20, ...textStart },
  gregorian: { marginTop: 14 },
  adarNote: { marginTop: 10 },
  hint: { marginTop: 16, padding: 16, borderRadius: 14, gap: 8 },
  hintTitle: { fontSize: 16, fontWeight: '700', ...textStart },
});
