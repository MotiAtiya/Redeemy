import { Children, Fragment, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';

/** Holds the rows of a detail screen, with a line between them. */
export function DetailCard({ children }: { children: ReactNode }) {
  const colors = useAppTheme();
  const isDark = useIsDark();
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: isDark ? colors.separator : 'transparent' }]}>
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 && <View style={[styles.separator, { backgroundColor: colors.separator }]} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

interface Props {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  /** Text, or text with links in it (nested Text). */
  value: ReactNode;
  /** Shown at the end of the row, e.g. a copy button. */
  action?: ReactNode;
}

/** One fact about an item: icon, label and value. */
export function DetailRow({ icon, label, value, action }: Props) {
  const colors = useAppTheme();
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={20} color={colors.textSecondary} />
      <View style={styles.content}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
        <Text style={[styles.value, { color: colors.textPrimary }]}>{value}</Text>
      </View>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  content: { flex: 1, gap: 2 },
  label: { fontSize: 13, fontWeight: '500', alignSelf: 'flex-start' },
  value: { fontSize: 16, lineHeight: 22, ...textStart },
  separator: { height: 1, marginStart: 46 },
});
