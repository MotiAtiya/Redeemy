import { useState, type ComponentProps } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';
import { IconButton } from './IconButton';
import { MissingDateSheet, type UndatedItem } from './MissingDateSheet';
import { useDateQuestion } from './useDateQuestion';

interface Props {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  action: string;
  onPress: () => void;
  /** Never suggested again for this item. Without it the card stays until it is answered. */
  onDismiss?: () => void;
}

/** On an item's screen: something worth adding to it. */
export function SuggestionCard({ icon, title, body, action, onPress, onDismiss }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  return (
    <View style={[styles.card, { borderColor: colors.border }]}>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: colors.primarySurface }]}>
          <Ionicons name={icon} size={21} color={colors.primary} />
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>{body}</Text>
        </View>
        {onDismiss && (
          <IconButton icon="close" label={t('common.dontSuggest')} size={18} color={colors.textSecondary} onPress={onDismiss} style={styles.close} />
        )}
      </View>
      <TouchableOpacity
        style={[styles.action, { backgroundColor: colors.primarySurface }]}
        onPress={onPress}
        accessibilityRole="button"
      >
        <Text style={[styles.actionText, { color: colors.primary }]}>{action}</Text>
      </TouchableOpacity>
    </View>
  );
}

/** On the screen of an item that was added without its date. */
export function MissingDateCard({ target }: { target: UndatedItem }) {
  const { t } = useTranslation();
  const question = useDateQuestion()(target);
  const [asking, setAsking] = useState(false);
  return (
    <>
      <SuggestionCard
        icon="calendar-outline"
        title={question}
        body={t('home.nudge.dateBody')}
        action={t('home.nudge.addDate')}
        onPress={() => setAsking(true)}
      />
      {asking && <MissingDateSheet target={target} onClose={() => setAsking(false)} />}
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, padding: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '700', ...textStart },
  body: { fontSize: 14, lineHeight: 20, ...textStart },
  close: { margin: 0, marginTop: -10, marginEnd: -10 },
  action: { minHeight: 44, borderRadius: 22, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start', marginStart: 52 },
  actionText: { fontSize: 14, fontWeight: '700' },
});
