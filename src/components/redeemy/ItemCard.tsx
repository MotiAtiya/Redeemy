import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { textStart } from '@/lib/textStart';
import { AmountText } from './AmountText';
import { BaseCard } from './BaseCard';
import { MemberAvatarOverlay } from './MemberAvatarOverlay';
import { StatusBadge, type Badge } from './StatusBadge';

interface Props {
  /** The item itself, to show who in the family added it. */
  item: ComponentProps<typeof MemberAvatarOverlay>['item'];
  /** Shown when there is no photo. */
  icon: ComponentProps<typeof Ionicons>['name'];
  photoUrl?: string;
  title: string;
  subtitle?: string;
  badge?: Badge | null;
  /** Formatted amount, or a word such as "free". */
  amount?: string;
  amountNote?: string;
  /** Redeemed, cancelled, expired: quieter, but still readable. */
  isPast?: boolean;
  /** Where the item is kept, e.g. a shared list: a coloured dot and its name. */
  tag?: { label: string; color: string } | null;
  onPress: () => void;
}

/** One card layout for all five features: photo or icon, two lines and a badge, amount. */
export function ItemCard({ item, icon, photoUrl, title, subtitle, badge, amount, amountNote, isPast = false, tag, onPress }: Props) {
  const colors = useAppTheme();
  const mainColor = isPast ? colors.textSecondary : colors.textPrimary;
  const spokenAmount = amount && [amount, amountNote].filter(Boolean).join(' ');
  return (
    <BaseCard onPress={onPress} accessibilityLabel={[title, subtitle, spokenAmount, badge?.text, tag?.label].filter(Boolean).join(', ')}>
      <MemberAvatarOverlay item={item}>
        {photoUrl ? (
          <Image
            source={{ uri: photoUrl }}
            style={[styles.leading, { backgroundColor: colors.separator }, isPast && styles.photoPast]}
            contentFit="cover"
            placeholder={{ blurhash: 'L6PZfSi_.AyE_3t7t7R**0o#DgR4' }}
            transition={200}
          />
        ) : (
          <View style={[styles.leading, { backgroundColor: isPast ? colors.neutralSurface : colors.primarySurface }]}>
            <Ionicons name={icon} size={24} color={isPast ? colors.textSecondary : colors.primary} />
          </View>
        )}
      </MemberAvatarOverlay>

      <View style={styles.content}>
        <Text style={[styles.title, { color: mainColor }]} numberOfLines={2}>{title}</Text>
        {!!subtitle && <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>{subtitle}</Text>}
        {badge && <StatusBadge {...badge} />}
        {tag && (
          <View style={styles.tag}>
            <View style={[styles.tagDot, { backgroundColor: tag.color }]} />
            <Text style={[styles.tagText, { color: colors.textSecondary }]} numberOfLines={1}>{tag.label}</Text>
          </View>
        )}
      </View>

      {!!amount && (
        <View style={styles.end}>
          <AmountText amount={amount} style={[styles.amount, { color: mainColor }]} centsStyle={styles.cents} />
          {!!amountNote && <Text style={[styles.amountNote, { color: colors.textSecondary }]}>{amountNote}</Text>}
        </View>
      )}
    </BaseCard>
  );
}

const styles = StyleSheet.create({
  leading: { width: 56, height: 56, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  photoPast: { opacity: 0.6 },
  content: { flex: 1, gap: 4, alignItems: 'flex-start' },
  title: { fontSize: 16, fontWeight: '700', ...textStart },
  subtitle: { fontSize: 13 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tagDot: { width: 8, height: 8, borderRadius: 4 },
  tagText: { fontSize: 12, fontWeight: '600' },
  end: { alignItems: 'flex-end', flexShrink: 0 },
  amount: { fontSize: 18, fontWeight: '700' },
  cents: { fontSize: 13, fontWeight: '600' },
  amountNote: { fontSize: 12 },
});
