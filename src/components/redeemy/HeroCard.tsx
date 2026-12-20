import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';
import { StatusBadge, type Badge } from './StatusBadge';

interface Props {
  icon?: ComponentProps<typeof Ionicons>['name'];
  /** Who or what it is about, above the main fact. */
  name?: string;
  /** The one thing people open the screen for: the amount, the product, the event. */
  main: string;
  /** Larger, for amounts. */
  isAmount?: boolean;
  mainNote?: string;
  detail?: string;
  badge?: Badge | null;
}

/** The top card of a detail screen. */
export function HeroCard({ icon, name, main, isAmount = false, mainNote, detail, badge }: Props) {
  const colors = useAppTheme();
  const isDark = useIsDark();
  const secondary = { color: colors.textSecondary };
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: isDark ? colors.separator : 'transparent' }]}>
      {icon && (
        <View style={[styles.circle, { backgroundColor: colors.primarySurface }]}>
          <Ionicons name={icon} size={26} color={colors.primary} />
        </View>
      )}
      {!!name && <Text style={[styles.name, secondary]}>{name}</Text>}
      <Text style={[styles.main, isAmount && styles.amount, { color: colors.textPrimary }]} accessibilityRole="header">
        {main}
        {!!mainNote && <Text style={[styles.mainNote, secondary]}> {mainNote}</Text>}
      </Text>
      {!!detail && <Text style={[styles.name, secondary]}>{detail}</Text>}
      {badge && <StatusBadge {...badge} large />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: 1, padding: 20, alignItems: 'center', gap: 8 },
  circle: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  main: { fontSize: 26, fontWeight: '700', textAlign: 'center' },
  amount: { fontSize: 34, fontWeight: '800' },
  mainNote: { fontSize: 15, fontWeight: '500' },
});
