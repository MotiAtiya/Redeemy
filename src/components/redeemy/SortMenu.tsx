import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface SortOption<K extends string> {
  key: K;
  label: string;
}

interface Props<K extends string> {
  options: SortOption<K>[];
  selected: K;
  onSelect: (key: K) => void;
  onClose: () => void;
}

/**
 * Drop-down under the sort icon. Render it as the last child of the screen, only
 * while open: it covers the whole screen, so the list can't be drawn over it and
 * a tap anywhere else closes it.
 */
export function SortMenu<K extends string>({ options, selected, onSelect, onClose }: Props<K>) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const { top } = useSafeAreaInsets();
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
      />
      <View
        style={[styles.menu, { top: top + 52, backgroundColor: colors.surfaceElevated, borderColor: colors.separator }]}
        accessibilityRole="radiogroup"
        accessibilityLabel={t('common.sort')}
      >
        {options.map(({ key, label }) => {
          const isSelected = key === selected;
          return (
            <TouchableOpacity
              key={key}
              style={[styles.option, isSelected && { backgroundColor: colors.primarySurface }]}
              onPress={() => { onSelect(key); onClose(); }}
              accessibilityRole="radio"
              aria-checked={isSelected}
            >
              <Text style={[styles.label, { color: isSelected ? colors.primary : colors.textPrimary }, isSelected && styles.labelSelected]}>
                {label}
              </Text>
              {isSelected && <Ionicons name="checkmark" size={18} color={colors.primary} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    end: 16,
    minWidth: 190,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 6,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 16,
  },
  label: { fontSize: 15 },
  labelSelected: { fontWeight: '600' },
});
