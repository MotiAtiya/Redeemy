import { StyleSheet, Text } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';

/** Title of a group of cards inside a list, e.g. "זיכויים שמומשו (3)". */
export function ListSectionTitle({ title, count }: { title: string; count: number }) {
  const colors = useAppTheme();
  return (
    <Text style={[styles.title, { color: colors.textSecondary }]} accessibilityRole="header">{`${title} (${count})`}</Text>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 13, fontWeight: '600', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, ...textStart },
});
