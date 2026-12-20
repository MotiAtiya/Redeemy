import type { ReactNode, Ref } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';

interface Props {
  ref?: Ref<ScrollView>;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

/** One question of a form: its title and, under it, the answer. */
export function FormStep({ ref, title, subtitle, children }: Props) {
  const colors = useAppTheme();
  return (
    <ScrollView ref={ref} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">{title}</Text>
      {!!subtitle && <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>}
      {children}
    </ScrollView>
  );
}

/** The name of a field, above it. */
export function FieldLabel({ children, first = false }: { children: string; first?: boolean }) {
  const colors = useAppTheme();
  return <Text style={[styles.label, first && styles.firstLabel, { color: colors.textSecondary }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 24, paddingBottom: 16, flexGrow: 1 },
  title: { fontSize: 26, fontWeight: '700', marginBottom: 16, ...textStart },
  subtitle: { fontSize: 15, lineHeight: 22, marginTop: -8, marginBottom: 20, ...textStart },
  label: { fontSize: 14, fontWeight: '600', marginTop: 20, marginBottom: 8, ...textStart },
  firstLabel: { marginTop: 4 },
});
