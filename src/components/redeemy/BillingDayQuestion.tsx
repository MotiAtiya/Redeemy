import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useItemAction } from '@/hooks/useItemAction';
import { updateSubscription } from '@/lib/firestoreSubscriptions';
import { billingDayKey } from '@/lib/homeNudge';
import { textStart } from '@/lib/textStart';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import type { Subscription } from '@/types/subscriptionTypes';
import { BottomSheet } from './BottomSheet';
import { ChoiceChips } from './ChoiceChips';

/** The days most Israeli bills are charged on. */
const COMMON_DAYS = [1, 2, 10, 15];
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const OTHER = 0;

/** Quick add doesn't ask for the billing day; the subscription's screen does, once, and takes "I don't mind". */
export function BillingDayQuestion({ subscription }: { subscription: Subscription }) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const { busy, run } = useItemAction();
  const [choosing, setChoosing] = useState(false);
  const key = billingDayKey(subscription.id);
  const dismissed = useSettingsStore((s) => s.dismissedSuggestions.includes(key));
  const question = t('subscription.billingDay.question');
  if (dismissed) return null;

  function save(day: number) {
    const { updateSubscription: updateInStore } = useSubscriptionsStore.getState();
    setChoosing(false);
    if (busy) return;
    void run({
      apply: () => updateInStore(subscription.id, { billingDayOfMonth: day }),
      save: () => updateSubscription(subscription.id, { billingDayOfMonth: day }),
      undo: () => updateInStore(subscription.id, { billingDayOfMonth: undefined }),
      toast: t('subscription.billingDay.saved'),
      error: t('subscription.billingDay.error'),
    });
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.head}>
        <Ionicons name="calendar-outline" size={21} color={colors.primary} />
        <Text style={[styles.question, { color: colors.textPrimary }]}>{question}</Text>
      </View>
      <ChoiceChips
        label={question}
        options={[...COMMON_DAYS.map((day) => ({ value: day, label: String(day) })), { value: OTHER, label: t('subscription.billingDay.other') }]}
        selected={null}
        onSelect={(day) => (day === OTHER ? setChoosing(true) : save(day))}
        wrap
      />
      <TouchableOpacity
        style={styles.skip}
        onPress={() => useSettingsStore.getState().dismissSuggestion(key)}
        accessibilityRole="button"
      >
        <Text style={[styles.skipText, { color: colors.textSecondary }]}>{t('subscription.billingDay.skip')}</Text>
      </TouchableOpacity>

      <BottomSheet visible={choosing} title={question} onClose={() => setChoosing(false)}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.grid}>
          {DAYS.map((day) => (
            <View key={day} style={styles.cell}>
              <TouchableOpacity
                style={[styles.day, { borderColor: colors.border, backgroundColor: colors.surface }]}
                onPress={() => save(day)}
                accessibilityRole="button"
              >
                <Text style={[styles.dayText, { color: colors.textPrimary }]}>{day}</Text>
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 14, paddingBottom: 4, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  question: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '700', ...textStart },
  skip: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  skipText: { fontSize: 14, fontWeight: '500' },
  scroll: { flexGrow: 0, maxHeight: 360 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, padding: 3 },
  day: { minHeight: 44, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
