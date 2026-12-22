import { Fragment } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface SummaryLine {
  /** One string per currency (formatTotalsShort). Empty for a line of words only. */
  amounts: string[];
  /** The words after the amounts: "לחודש", "בשנה", "ב-8 זיכויים". */
  label: string;
}

/**
 * The totals under a list's title: a main line, and optionally a smaller one under it.
 * Each amount is its own Text so that "₪6,186 + $100" keeps its order in RTL.
 */
export function ListSummary({ main, detail }: { main: SummaryLine; detail?: SummaryLine }) {
  const colors = useAppTheme();
  return (
    <View style={styles.wrap}>
      <Line line={main} amountStyle={[styles.mainAmount, { color: colors.primary }]} labelStyle={[styles.mainLabel, { color: colors.textSecondary }]} />
      {detail && (
        <Line line={detail} amountStyle={[styles.detail, { color: colors.textSecondary }]} labelStyle={[styles.detail, { color: colors.textSecondary }]} />
      )}
    </View>
  );
}

function Line({ line, amountStyle, labelStyle }: {
  line: SummaryLine;
  amountStyle: StyleProp<TextStyle>;
  labelStyle: StyleProp<TextStyle>;
}) {
  const text = [line.amounts.join(' + '), line.label].filter(Boolean).join(' ');
  return (
    <View style={styles.line} accessible accessibilityLabel={text}>
      {line.amounts.map((amount, i) => (
        <Fragment key={i}>
          {i > 0 && <Text style={labelStyle}>+</Text>}
          <Text style={amountStyle}>{amount}</Text>
        </Fragment>
      ))}
      <Text style={labelStyle}>{line.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, marginTop: -6, marginBottom: 10, gap: 2 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  mainAmount: { fontSize: 20, fontWeight: '700' },
  mainLabel: { fontSize: 15, fontWeight: '500' },
  detail: { fontSize: 14 },
});
