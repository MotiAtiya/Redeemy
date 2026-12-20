import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';

interface Props {
  categories: { id: string; icon: ComponentProps<typeof Ionicons>['name'] }[];
  selected: string;
  onSelect: (id: string) => void;
  labelFor: (id: string) => string;
}

/** A grid of categories, one of them chosen. */
export function CategorySelector({ categories, selected, onSelect, labelFor }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  return (
    <View style={styles.grid} accessibilityRole="radiogroup" aria-label={t('common.category')}>
      {categories.map(({ id, icon }) => {
        const isSelected = id === selected;
        return (
          <View key={id} style={styles.cell}>
            <Pressable
              style={[
                styles.card,
                isSelected
                  ? { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primarySurface }
                  : { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
              ]}
              onPress={() => onSelect(id)}
              accessibilityRole="radio"
              aria-checked={isSelected}
            >
              <Ionicons name={icon} size={26} color={isSelected ? colors.primary : colors.textSecondary} />
              <Text
                style={[styles.label, { color: isSelected ? colors.primary : colors.textPrimary }, isSelected && styles.labelSelected]}
                numberOfLines={2}
              >
                {labelFor(id)}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -5 },
  cell: { width: `${100 / 3}%`, padding: 5 },
  card: { height: 96, borderRadius: 14, justifyContent: 'center', alignItems: 'center', gap: 6, padding: 4 },
  label: { fontSize: 12, fontWeight: '500', textAlign: 'center' },
  labelSelected: { fontWeight: '700' },
});
