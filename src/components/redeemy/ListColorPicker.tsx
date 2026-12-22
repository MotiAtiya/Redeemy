import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LIST_COLOR_KEYS, LIST_COLORS, listColor, type ListColor } from '@/constants/listColors';
import { useAppTheme } from '@/hooks/useAppTheme';

/** The coloured dot of a shared list, beside its name. */
export function ListDot({ color, size = 10 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: listColor(color) }} />;
}

interface Props {
  value: string;
  onChange: (color: ListColor) => void;
}

/** Choosing a shared list's colour. */
export function ListColorPicker({ value, onChange }: Props) {
  const { t } = useTranslation();
  const colors = useAppTheme();
  return (
    <View style={styles.row} role="radiogroup" aria-label={t('occasionLists.create.color')}>
      {LIST_COLOR_KEYS.map((key) => {
        const selected = key === value;
        return (
          <TouchableOpacity
            key={key}
            style={[styles.target, selected && { borderColor: LIST_COLORS[key] }, !selected && { borderColor: colors.background }]}
            onPress={() => onChange(key)}
            accessibilityRole="radio"
            accessibilityLabel={t(`occasionLists.colors.${key}`)}
            aria-checked={selected}
          >
            <View style={[styles.swatch, { backgroundColor: LIST_COLORS[key] }]} />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  target: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
  swatch: { width: 30, height: 30, borderRadius: 15 },
});
