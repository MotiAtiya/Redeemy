import type { ComponentProps } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useExportData } from '@/hooks/useExportData';
import { exitScreen } from '@/lib/exitScreen';
import { textStart } from '@/lib/textStart';

const POINTS: { key: string; icon: ComponentProps<typeof Ionicons>['name'] }[] = [
  { key: 'where', icon: 'cloud-outline' },
  { key: 'who', icon: 'people-outline' },
  { key: 'operator', icon: 'construct-outline' },
  { key: 'pdf', icon: 'key-outline' },
  { key: 'lock', icon: 'lock-closed-outline' },
  { key: 'yours', icon: 'download-outline' },
];

/** "How your data is protected": what is kept where, who can see it, and how to take it all out. */
export default function PrivacyScreen() {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const { busy, progress, exportAll, isArchive } = useExportData();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <ScreenHeader title={t('privacy.title')} onBack={() => exitScreen('/settings')} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {POINTS.map(({ key, icon }) => (
          <View key={key} style={[styles.point, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
            <View style={[styles.icon, { backgroundColor: colors.primarySurface }]}>
              <Ionicons name={icon} size={20} color={colors.primary} />
            </View>
            <View style={styles.fill}>
              <Text style={[styles.pointTitle, { color: colors.textPrimary }]} accessibilityRole="header">
                {t(`privacy.${key}.title`)}
              </Text>
              <Text style={[styles.pointBody, { color: colors.textSecondary }]}>{t(`privacy.${key}.body`)}</Text>
            </View>
          </View>
        ))}
        <PrimaryButton label={t('export.button')} icon="download-outline" onPress={exportAll} loading={busy} style={styles.button} />
        <Text style={[styles.hint, { color: colors.textTertiary }]} aria-live="polite">
          {progress ? t('export.progress', progress) : t(isArchive ? 'export.hintZip' : 'export.hint')}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1, gap: 4 },
  pointTitle: { fontSize: 16, fontWeight: '700', alignSelf: 'flex-start' },
  pointBody: { fontSize: 14, lineHeight: 20, ...textStart },
  button: { marginTop: 8 },
  hint: { fontSize: 13, textAlign: 'center' },
});
