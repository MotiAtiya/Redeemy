import type { ComponentProps } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { BottomSheet } from './BottomSheet';

interface Props<T extends string | number> {
  visible: boolean;
  title: string;
  options: { value: T; label: string; icon?: ComponentProps<typeof Ionicons>['name'] }[];
  selected: T;
  onSelect: (value: T) => void;
  onClose: () => void;
}

/** A bottom sheet for choosing one option. Choosing closes it. */
export function ChoiceSheet<T extends string | number>({ visible, title, options, selected, onSelect, onClose }: Props<T>) {
  const colors = useAppTheme();
  return (
    <BottomSheet visible={visible} title={title} onClose={onClose}>
      <View accessibilityRole="radiogroup" aria-label={title}>
        {options.map(({ value, label, icon }, index) => (
          <TouchableOpacity
            key={value}
            style={[styles.option, index > 0 && { borderTopWidth: 1, borderTopColor: colors.separator }]}
            onPress={() => { onClose(); onSelect(value); }}
            accessibilityRole="radio"
            accessibilityLabel={label}
            aria-checked={value === selected}
          >
            {icon && <Ionicons name={icon} size={20} color={colors.textSecondary} />}
            <View style={styles.fill}>
              <Text style={[styles.label, { color: colors.textPrimary }]}>{label}</Text>
            </View>
            {value === selected && <Ionicons name="checkmark" size={20} color={colors.primary} />}
          </TouchableOpacity>
        ))}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 12, gap: 14 },
  label: { fontSize: 16, alignSelf: 'flex-start' },
});
