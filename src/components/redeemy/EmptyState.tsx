import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { PrimaryButton } from './PrimaryButton';
import { Illustration, type IllustrationName } from './brand/Illustration';

interface Props {
  /** A list that is empty because nothing was added yet gets its drawing; other messages (no results, errors) an icon. */
  illustration?: IllustrationName;
  icon?: ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ illustration, icon = 'search-outline', title, subtitle, actionLabel, onAction }: Props) {
  const colors = useAppTheme();
  return (
    <View style={styles.container}>
      {illustration ? (
        <Illustration name={illustration} />
      ) : (
        <View style={[styles.circle, { backgroundColor: colors.primarySurface }]}>
          <Ionicons name={icon} size={32} color={colors.primary} />
        </View>
      )}
      <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      {!!subtitle && <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>}
      {actionLabel && onAction && <PrimaryButton label={actionLabel} onPress={onAction} style={styles.action} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40, gap: 12 },
  circle: { width: 80, height: 80, borderRadius: 40, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  subtitle: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  action: { marginTop: 8, paddingHorizontal: 28 },
});
