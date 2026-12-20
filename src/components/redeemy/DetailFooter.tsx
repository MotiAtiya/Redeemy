import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';

/** The bar with the main action at the bottom of a detail screen. */
export function DetailFooter({ children }: { children: ReactNode }) {
  const colors = useAppTheme();
  return (
    <View style={[styles.footer, { backgroundColor: colors.surface, borderTopColor: colors.separator }]}>{children}</View>
  );
}

/** Says how the item ended, above the button that brings it back. */
export function EndedNote({ text }: { text: string }) {
  const colors = useAppTheme();
  return (
    <View style={styles.note}>
      <Ionicons name="time-outline" size={18} color={colors.textSecondary} />
      <Text style={[styles.noteText, { color: colors.textSecondary }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { padding: 16, paddingBottom: 8, borderTopWidth: 1, gap: 10 },
  note: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  noteText: { fontSize: 15, fontWeight: '500' },
});
