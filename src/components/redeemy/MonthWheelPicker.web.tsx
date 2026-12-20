import { useRef } from 'react';
import {
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
} from 'react-native';
import type { MonthWheelPickerProps } from './MonthWheelPicker';

export type { MonthWheelPickerProps };

const ITEM_HEIGHT = 52;

// CSS scroll snapping, which React Native's style types do not list.
const SNAP_CONTAINER = { scrollSnapType: 'y mandatory' } as unknown as ViewStyle;
const SNAP_ITEM = { scrollSnapAlign: 'center' } as unknown as ViewStyle;

/**
 * Web version of the wheel: browsers have neither an initial scroll offset nor a
 * "scroll ended" event, so position it by hand and report the value while it turns.
 */
export function MonthWheelPicker({
  value,
  onChange,
  max = 36,
  visibleItems = 5,
  colors,
  labelFn,
}: MonthWheelPickerProps) {
  const scrollRef = useRef<ScrollView>(null);
  const center = Math.floor(visibleItems / 2);

  function scrollToValue(month: number) {
    scrollRef.current?.scrollTo({ y: (month - 1) * ITEM_HEIGHT, animated: false });
  }

  function handleScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, layoutMeasurement } = e.nativeEvent;
    if (layoutMeasurement.height === 0) return; // Hidden step, not a real scroll.
    const month = Math.max(1, Math.min(max, Math.round(contentOffset.y / ITEM_HEIGHT) + 1));
    if (month !== value) onChange(month);
  }

  return (
    <View
      style={{ height: ITEM_HEIGHT * visibleItems, overflow: 'hidden', borderRadius: 14, backgroundColor: colors.surface }}
      // Also runs when a hidden step becomes visible, which resets the scroll position.
      onLayout={(e) => {
        if (e.nativeEvent.layout.height > 0) scrollToValue(value);
      }}
    >
      <View
        style={{
          position: 'absolute', start: 32, end: 32,
          top: ITEM_HEIGHT * center, height: ITEM_HEIGHT,
          backgroundColor: colors.primarySurface, borderRadius: 10,
        }}
        pointerEvents="none"
      />
      <ScrollView
        ref={scrollRef}
        style={SNAP_CONTAINER}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingVertical: ITEM_HEIGHT * center }}
      >
        {Array.from({ length: max }, (_, i) => i + 1).map((m) => {
          const sel = m === value;
          return (
            <TouchableOpacity
              key={m}
              style={[{ height: ITEM_HEIGHT, justifyContent: 'center', alignItems: 'center' }, SNAP_ITEM]}
              onPress={() => scrollToValue(m)}
              accessibilityRole="radio"
              accessibilityState={{ checked: sel }}
            >
              <Text style={{ fontSize: sel ? 24 : 17, fontWeight: sel ? '700' : '400', color: sel ? colors.primary : colors.textTertiary }}>
                {labelFn(m)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}
