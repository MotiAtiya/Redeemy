import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { HomeNudge as Nudge } from '@/lib/homeNudge';
import { textStart } from '@/lib/textStart';
import { useSettingsStore } from '@/stores/settingsStore';
import { MissingDateSheet } from '../MissingDateSheet';
import { useDateQuestion, useTheDocument } from '../useDateQuestion';

/** The one thing home suggests completing (lib/homeNudge). */
export function HomeNudge({ nudge }: { nudge: Nudge }) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const dateQuestion = useDateQuestion();
  const theDocument = useTheDocument();
  const [asking, setAsking] = useState(false);
  const isDate = nudge.kind === 'date';

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: colors.primarySurface }]}>
          <Ionicons name={isDate ? 'calendar-outline' : 'camera-outline'} size={21} color={colors.primary} />
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {isDate ? dateQuestion(nudge.item) : t('document.photo.title', { name: theDocument(nudge.document) })}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>{t(isDate ? 'home.nudge.dateBody' : 'document.photo.body')}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.action, { backgroundColor: colors.primarySurface }]}
          onPress={() => (nudge.kind === 'date' ? setAsking(true) : router.push(`/add-document?documentId=${nudge.document.id}&step=photo`))}
          accessibilityRole="button"
        >
          <Text style={[styles.actionText, { color: colors.primary }]}>{t(isDate ? 'home.nudge.addDate' : 'home.nudge.addPhoto')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.action}
          onPress={() => useSettingsStore.getState().dismissSuggestion(nudge.key)}
          accessibilityRole="button"
        >
          <Text style={[styles.notNow, { color: colors.textSecondary }]}>{t('home.nudge.notNow')}</Text>
        </TouchableOpacity>
      </View>
      {asking && nudge.kind === 'date' && <MissingDateSheet target={nudge.item} onClose={() => setAsking(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 14, padding: 14, paddingBottom: 10, borderRadius: 16, borderWidth: 1, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '700', ...textStart },
  body: { fontSize: 14, lineHeight: 20, ...textStart },
  actions: { flexDirection: 'row', gap: 4, paddingStart: 52 },
  action: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 14, fontWeight: '700' },
  notNow: { fontSize: 14, fontWeight: '500' },
});
