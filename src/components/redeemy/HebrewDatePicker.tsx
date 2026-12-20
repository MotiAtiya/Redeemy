import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { sheetWidth } from '@/constants/layout';
import { textStart } from '@/lib/textStart';
import {
  hebrewDayLabel,
  hebrewMonthLabel,
  hebrewMonthOptions,
  hebrewYearLabel,
  hebrewYearOptions,
  resolveHebrewDate,
  type HebrewDateFields,
} from '@/lib/hebrewDateInput';

type Field = 'day' | 'month' | 'year';

interface Option {
  key: string;
  label: string;
  note?: string;
  selected: boolean;
  fields: HebrewDateFields;
}

const FIELDS: Field[] = ['day', 'month', 'year'];
const COLUMNS: Record<Field, number> = { day: 6, month: 3, year: 4 };
const DAYS = Array.from({ length: 30 }, (_, i) => i + 1);

interface Props {
  value: HebrewDateFields;
  onChange: (value: HebrewDateFields) => void;
}

/** Day, month and year of a Hebrew date, each chosen from a sheet. Choosing one opens the next empty one. */
export function HebrewDatePicker({ value, onChange }: Props) {
  const { t } = useTranslation();
  const colors = useAppTheme();
  const [open, setOpen] = useState<Field | null>(null);
  const { problem } = resolveHebrewDate(value);

  const labels: Record<Field, string | undefined> = {
    day: value.day === undefined ? undefined : hebrewDayLabel(value.day),
    month: value.month === undefined ? undefined : hebrewMonthLabel(value.month),
    year: value.year === undefined ? undefined : hebrewYearLabel(value.year),
  };

  function options(field: Field): Option[] {
    switch (field) {
      case 'day':
        return DAYS.map((day) => ({
          key: String(day), label: hebrewDayLabel(day), selected: day === value.day, fields: { ...value, day },
        }));
      case 'month':
        return hebrewMonthOptions(value.year).map((month) => ({
          key: String(month), label: hebrewMonthLabel(month), selected: month === value.month, fields: { ...value, month },
        }));
      case 'year':
        return hebrewYearOptions().map((year) => ({
          key: String(year),
          label: hebrewYearLabel(year),
          // A Hebrew year starts in the autumn of the Gregorian year before
          note: `${year - 3761}–${String((year - 3760) % 100).padStart(2, '0')}`,
          selected: year === value.year,
          fields: { ...value, year },
        }));
    }
  }

  function choose(fields: HebrewDateFields) {
    onChange(fields);
    setOpen(FIELDS.find((field) => fields[field] === undefined) ?? null);
  }

  return (
    <View>
      <View style={styles.row}>
        {FIELDS.map((field) => (
          <TouchableOpacity
            key={field}
            style={[
              styles.field,
              { borderColor: problem ? colors.danger : colors.separator, backgroundColor: colors.background },
            ]}
            onPress={() => setOpen(field)}
            accessibilityRole="button"
            accessibilityLabel={`${t(`addOccasion.hebrewInput.${field}`)}: ${labels[field] ?? t('addOccasion.hebrewInput.empty')}`}
          >
            <Text style={[styles.fieldName, { color: colors.textTertiary }]}>{t(`addOccasion.hebrewInput.${field}`)}</Text>
            <Text style={[styles.fieldValue, { color: labels[field] ? colors.textPrimary : colors.textTertiary }]}>
              {labels[field] ?? '—'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {problem && (
        <Text style={[styles.problem, { color: colors.danger }]} accessibilityRole="alert">
          {t(`addOccasion.hebrewInput.problem.${problem}`, { month: labels.month, year: labels.year })}
        </Text>
      )}

      <Modal visible={open !== null} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setOpen(null)}
          accessibilityLabel={t('common.cancel')}
        />
        <View style={[styles.sheet, sheetWidth, { backgroundColor: colors.surface }]}>
          {open && (
            <>
              <Text style={[styles.title, { color: colors.textPrimary }]}>{t(`addOccasion.hebrewInput.${open}`)}</Text>
              {/* A new list for each field, so it starts from the top */}
              <ScrollView key={open} style={styles.scroll} contentContainerStyle={styles.grid}>
                {options(open).map((option) => (
                  <View key={option.key} style={[styles.cell, { width: `${100 / COLUMNS[open]}%` }]}>
                    <TouchableOpacity
                      style={[
                        styles.option,
                        {
                          borderColor: option.selected ? colors.primary : colors.separator,
                          backgroundColor: option.selected ? colors.primarySurface : colors.background,
                        },
                      ]}
                      onPress={() => choose(option.fields)}
                      accessibilityRole="radio"
                      aria-checked={option.selected}
                    >
                      <Text style={[styles.optionLabel, { color: option.selected ? colors.primary : colors.textPrimary }]}>
                        {option.label}
                      </Text>
                      {option.note && <Text style={[styles.optionNote, { color: colors.textTertiary }]}>{option.note}</Text>}
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            </>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  field: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center', gap: 2 },
  fieldName: { fontSize: 12, fontWeight: '500' },
  fieldValue: { fontSize: 18, fontWeight: '600' },
  problem: { fontSize: 14, lineHeight: 20, marginTop: 10, ...textStart },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    maxHeight: '70%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  title: { fontSize: 17, fontWeight: '700', marginBottom: 12, marginHorizontal: 4, alignSelf: 'flex-start' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 40 },
  cell: { padding: 4 },
  option: { minHeight: 48, borderWidth: 1.5, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  optionLabel: { fontSize: 16, fontWeight: '600' },
  optionNote: { fontSize: 11 },
});
