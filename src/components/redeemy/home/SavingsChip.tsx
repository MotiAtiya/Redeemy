import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { formatMultiCurrencyTotal } from '@/lib/formatCurrency';
import type { Savings } from '@/lib/savings';
import { textStart } from '@/lib/textStart';
import { CURRENCY_SYMBOLS } from '@/stores/settingsStore';

/** "₪1,240 נחסכו השנה". A tap shows where it came from. Nothing is shown before there is something. */
export function SavingsChip({ savings }: { savings: Savings }) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const total = formatMultiCurrencyTotal(savings.total, CURRENCY_SYMBOLS);
  if (!total) return null;
  const credits = formatMultiCurrencyTotal(savings.credits, CURRENCY_SYMBOLS);
  const subscriptions = formatMultiCurrencyTotal(savings.subscriptions, CURRENCY_SYMBOLS);

  return (
    <View style={styles.wrap}>
      <TouchableOpacity
        style={[styles.chip, { backgroundColor: colors.urgencyGreenSurface }]}
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel={t('home.savings.chip', { amount: total })}
      >
        <Ionicons name="trending-up" size={16} color={colors.urgencyGreen} />
        <Text style={[styles.chipText, { color: colors.urgencyGreen }]}>{t('home.savings.chip', { amount: total })}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={colors.urgencyGreen} />
      </TouchableOpacity>
      {open && (
        <View style={[styles.breakdown, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
          {!!credits && <Line label={t('home.savings.credits')} value={credits} />}
          {!!subscriptions && <Line label={t('home.savings.subscriptions')} value={subscriptions} />}
          <Text style={[styles.note, { color: colors.textSecondary }]}>{t('home.savings.note')}</Text>
        </View>
      )}
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  const colors = useAppTheme();
  return (
    <View style={styles.line}>
      <View style={styles.fill}>
        <Text style={[styles.lineLabel, { color: colors.textPrimary }]}>{label}</Text>
      </View>
      <Text style={[styles.lineValue, { color: colors.textPrimary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, marginBottom: 12, alignItems: 'flex-start' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 44, borderRadius: 22 },
  chipText: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  breakdown: { alignSelf: 'stretch', marginTop: 8, borderRadius: 14, borderWidth: 1, padding: 12, gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  lineLabel: { fontSize: 14, alignSelf: 'flex-start' },
  lineValue: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  note: { fontSize: 12, ...textStart },
});
