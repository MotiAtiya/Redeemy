import { ScrollView, Text, View } from 'react-native';
import type { AppColors } from '@/constants/colors';

const DAY_ITEM_H = 52;
const DAY_VISIBLE = 5;

export interface MonthWheelPickerProps {
  value: number;
  onChange: (month: number) => void;
  max?: number;
  visibleItems?: number;
  colors: AppColors;
  labelFn: (n: number) => string;
}

/** Scroll wheel for picking a number from 1 to `max` (months or days). */
export function MonthWheelPicker({ value, onChange, max = 36, visibleItems = DAY_VISIBLE, colors, labelFn }: MonthWheelPickerProps) {
  const months = Array.from({ length: max }, (_, i) => i + 1);
  const center = Math.floor(visibleItems / 2);

  function handleScrollEnd(e: { nativeEvent: { contentOffset: { y: number } } }) {
    const index = Math.round(e.nativeEvent.contentOffset.y / DAY_ITEM_H);
    const clamped = Math.max(0, Math.min(max - 1, index));
    onChange(clamped + 1);
  }

  return (
    <View style={{ height: DAY_ITEM_H * visibleItems, overflow: 'hidden', borderRadius: 14, backgroundColor: colors.surface }}>
      <View
        style={{
          position: 'absolute', left: 32, right: 32,
          top: DAY_ITEM_H * center, height: DAY_ITEM_H,
          backgroundColor: colors.primarySurface, borderRadius: 10,
        }}
        pointerEvents="none"
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        snapToInterval={DAY_ITEM_H}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: (value - 1) * DAY_ITEM_H }}
        onMomentumScrollEnd={handleScrollEnd}
        onScrollEndDrag={handleScrollEnd}
        contentContainerStyle={{ paddingVertical: DAY_ITEM_H * center }}
      >
        {months.map((m) => {
          const sel = m === value;
          return (
            <View key={m} style={{ height: DAY_ITEM_H, justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ fontSize: sel ? 24 : 17, fontWeight: sel ? '700' : '400', color: sel ? colors.primary : colors.textTertiary }}>
                {labelFn(m)}
              </Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
