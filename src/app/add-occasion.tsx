import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams } from 'expo-router';
import { ChoiceCards } from '@/components/redeemy/ChoiceCards';
import { ChoiceChips } from '@/components/redeemy/ChoiceChips';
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
import { normalizeTimestampOrNow } from '@/lib/dateUtils';
import { createOccasion, updateOccasion } from '@/lib/firestoreOccasions';
import { formatDate } from '@/lib/formatDate';
import { dependsOnAdarCustom, formatHebrewDate, toHebrewDate } from '@/lib/hebrewDate';
import { hebrewDateFields, resolveHebrewDate, type HebrewDateFields } from '@/lib/hebrewDateInput';
import { saveItem } from '@/lib/saveItem';
import { textStart } from '@/lib/textStart';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import type { AdarCustom, Occasion, OccasionType } from '@/types/occasionTypes';

type StepId = 'type' | 'label' | 'name' | 'date' | 'summary';
type Calendar = 'gregorian' | 'hebrew';

const FALLBACK = '/(tabs)/occasions';

export default function AddOccasionScreen() {
  const { t } = useTranslation();
  const { occasionId } = useLocalSearchParams<{ occasionId?: string }>();
  const ready = useOccasionsStore((s) => !occasionId || s.occasions.some((item) => item.id === occasionId));
  // The form is filled once, when it opens, so an edit must wait for its item
  if (!ready) return <MissingItem feature="occasions" message={t('occasion.notFound')} />;
  return <AddOccasionForm occasionId={occasionId} />;
}

function AddOccasionForm({ occasionId }: { occasionId?: string }) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const [existing] = useState(() => useOccasionsStore.getState().occasions.find((o) => o.id === occasionId));

  const [type, setType] = useState<OccasionType>(existing?.type ?? 'birthday');
  const [customLabel, setCustomLabel] = useState(existing?.customLabel ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [nameNote, setNameNote] = useState(existing?.nameNote ?? '');
  const [eventDate, setEventDate] = useState<Date | null>(() => existing ? normalizeTimestampOrNow(existing.eventDate) : null);
  const [afterSunset, setAfterSunset] = useState(existing?.afterSunset ?? false);
  // Which calendar the date is entered in. The Hebrew fields are used only for 'hebrew'.
  const [calendar, setCalendar] = useState<Calendar>('gregorian');
  const [hebrewFields, setHebrewFields] = useState<HebrewDateFields>({});
  const [remindByHebrewDate, setRemindByHebrewDate] = useState(existing?.useHebrewDate ?? false);
  const [adarCustom, setAdarCustom] = useState<AdarCustom>(existing?.adarCustom ?? 'both');
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const isOther = type === 'other';
  // A date entered in Hebrew is also kept by the Hebrew calendar
  const useHebrewDate = calendar === 'hebrew' || remindByHebrewDate;
  const dateAnswered = !!eventDate && (calendar === 'gregorian' || !!resolveHebrewDate(hebrewFields).date);
  const hebrewDate = useHebrewDate && eventDate && dateAnswered ? toHebrewDate(eventDate, afterSunset) : null;
  const hebrewDateText = hebrewDate ? formatHebrewDate(hebrewDate) : '';
  const asksAdarCustom = !!hebrewDate && dependsOnAdarCustom(type, hebrewDate);

  const { saving, save } = useItemSave('occasion', !!existing, FALLBACK);
  const form = useStepForm<StepId>({
    steps: ['type', ...(isOther ? (['label'] as const) : []), 'name', 'date', 'summary'],
    isEditing: !!existing,
    values: [type, customLabel, name, nameNote, eventDate, afterSunset, hebrewFields, useHebrewDate, adarCustom, notes],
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
    summary: hasLabel && hasName && dateAnswered,
  };

  function chooseType(next: OccasionType) {
    setType(next);
    // A yahrzeit is kept by the Hebrew date, so a new one is entered that way unless the user already chose
    if (!existing && !eventDate) setCalendar(next === 'yahrzeit' ? 'hebrew' : 'gregorian');
  }

  function changeCalendar(next: Calendar) {
    if (next === 'hebrew' && eventDate) setHebrewFields(hebrewDateFields(toHebrewDate(eventDate, afterSunset)));
    setCalendar(next);
  }

  function changeHebrewDate(fields: HebrewDateFields) {
    setHebrewFields(fields);
    const { date } = resolveHebrewDate(fields);
    if (!date) return;
    setEventDate(date.greg());
    setAfterSunset(false); // The Hebrew date is already exact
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
          hebrewDateStr: hebrewDateText || undefined,
          hebrewDay: hebrewDate?.getDate(),
          hebrewMonth: hebrewDate?.getMonth(),
          adarCustom: asksAdarCustom ? adarCustom : undefined,
          notes: notes.trim() || undefined,
        },
        store: { add: store.addOccasion, update: store.updateOccasion, remove: store.removeOccasion },
        create: createOccasion,
        update: updateOccasion,
      }),
    );
  }

  const noteLabel = t('common.optional', { label: t('addOccasion.nameNote.label') });
  const secondary = [styles.text, { color: colors.textSecondary }];

  function renderDateStep() {
    return (
      <FormStep title={t('addOccasion.step.date')}>
        <View style={styles.calendar}>
          <ChoiceChips<Calendar>
            label={t('addOccasion.step.date')}
            options={[
              { value: 'gregorian', label: t('addOccasion.calendarGregorian') },
              { value: 'hebrew', label: t('addOccasion.calendarHebrew') },
            ]}
            selected={calendar}
            onSelect={changeCalendar}
          />
        </View>

        {calendar === 'hebrew' ? (
          <>
            <HebrewDatePicker value={hebrewFields} onChange={changeHebrewDate} />
            {dateAnswered && eventDate && (
              <Text style={[secondary, styles.gregorian]}>
                {t('addOccasion.hebrewInput.gregorian', { date: formatDate(eventDate, dateFormat) })}
              </Text>
            )}
          </>
        ) : (
          <>
            <StepDatePicker value={eventDate} onChange={setEventDate} label={t('addOccasion.step.date')} maximumDate={new Date()} />
            <FormSwitch label={t('addOccasion.useHebrewDate')} value={remindByHebrewDate} onChange={setRemindByHebrewDate} />
            {remindByHebrewDate && (
              <FormSwitch label={t('addOccasion.afterSunset')} value={afterSunset} onChange={setAfterSunset} />
            )}
            {!!hebrewDateText && (
              <View style={[styles.hebrewDate, { backgroundColor: colors.primarySurface }]}>
                <Text style={[styles.text, { color: colors.textSecondary }]}>{t('addOccasion.hebrewDateConfirm')}</Text>
                <Text style={[styles.hebrewDateText, { color: colors.primary }]}>{hebrewDateText}</Text>
              </View>
            )}
          </>
        )}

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
              { label: t('addOccasion.summary.date'), value: dateAnswered && eventDate ? formatDate(eventDate, dateFormat) : '', onEdit: editDate },
              dateAnswered
                ? {
                    label: t('addOccasion.summary.reminder'),
                    value: hebrewDateText
                      ? t('addOccasion.summary.hebrewReminder', { date: hebrewDateText })
                      : t('addOccasion.summary.gregorianReminder'),
                    onEdit: editDate,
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
  hebrewDate: { marginTop: 12, padding: 16, borderRadius: 14, gap: 4 },
  hebrewDateText: { fontSize: 20, fontWeight: '700', ...textStart },
  adarNote: { marginTop: 10 },
});
