import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';
import { toneColors, type Tone } from '@/lib/urgency';

export interface Badge {
  text: string;
  tone: Tone;
}

interface Props extends Badge {
  /** On a detail screen, under the main fact. */
  large?: boolean;
}

export function StatusBadge({ text, tone, large = false }: Props) {
  const { color, bgColor } = toneColors(tone, useAppTheme());
  return (
    <View style={[styles.badge, large && styles.badgeLarge, { backgroundColor: bgColor }]}>
      <Text style={[styles.text, large && styles.textLarge, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeLarge: { paddingHorizontal: 12, paddingVertical: 6 },
  text: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  textLarge: { fontSize: 14 },
});
