import { useRef, type ComponentProps, type ReactNode } from 'react';
import { I18nManager, Keyboard, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { FormPhoto } from '@/lib/imageUpload';
import { textStart } from '@/lib/textStart';
import { FormStep } from './FormStep';
import { LinkField } from './LinkField';
import { NotesField } from './NotesField';

export interface SummaryRow {
  label: string;
  /** Empty = a required answer that is missing, shown in red. */
  value: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  /** The main fact, larger. */
  emphasis?: boolean;
  /** Opens the step where it is answered. */
  onEdit: () => void;
}

interface Props {
  title: string;
  rows: (SummaryRow | null)[];
  photos?: FormPhoto[];
  /** An optional web link, asked here with the notes. */
  link?: { label: string; value: string; onChange: (value: string) => void };
  notes?: { placeholder: string; value: string; onChange: (value: string) => void };
  children?: ReactNode;
}

/** The last step of a form: every answer in one place. Tapping one opens its step. */
export function SummaryStep({ title, rows, photos = [], link, notes, children }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const scrollRef = useRef<ScrollView>(null);
  const shown = rows.filter((row) => row !== null);

  function keepNotesVisible() {
    const subscription = Keyboard.addListener('keyboardDidShow', () => {
      scrollRef.current?.scrollToEnd({ animated: true });
      subscription.remove();
    });
  }

  return (
    <FormStep ref={scrollRef} title={title} subtitle={t('common.tapToEdit')}>
      {photos.length > 0 && <SummaryPhoto photos={photos} />}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
        {shown.map(({ label, value, icon, emphasis, onEdit }, index) => (
          <TouchableOpacity
            key={label}
            style={[styles.row, index > 0 && { borderTopWidth: 1, borderTopColor: colors.separator }]}
            onPress={onEdit}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${value || t('common.missing')}`}
            accessibilityHint={t('common.edit')}
          >
            <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
            <View style={styles.valueBox}>
              {icon && <Ionicons name={icon} size={16} color={colors.textSecondary} />}
              <Text
                style={[
                  styles.value,
                  { color: colors.textPrimary },
                  emphasis && [styles.emphasis, { color: colors.primary }],
                  !value && { color: colors.danger },
                ]}
              >
                {value || t('common.missing')}
              </Text>
            </View>
            <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.textTertiary} />
          </TouchableOpacity>
        ))}
      </View>
      {children}
      {link && <LinkField {...link} />}
      {notes && <NotesField label={t('common.notes')} {...notes} onFocus={keepNotesVisible} />}
    </FormStep>
  );
}

function SummaryPhoto({ photos }: { photos: FormPhoto[] }) {
  const { t } = useTranslation();
  const colors = useAppTheme();
  const [first] = photos;
  return (
    <View style={styles.photoBox}>
      <Image
        source={{ uri: first.type === 'local' ? first.uri : first.image.url }}
        style={[styles.photo, { backgroundColor: colors.separator }]}
        contentFit="cover"
        accessibilityLabel={t('common.photo')}
      />
      {photos.length > 1 && (
        <View style={styles.photoCount}>
          <Ionicons name="images-outline" size={13} color="#FFFFFF" />
          <Text style={styles.photoCountText}>{photos.length}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingVertical: 12, paddingHorizontal: 16, gap: 12 },
  label: { width: 88, fontSize: 13, fontWeight: '500', ...textStart },
  valueBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  value: { flex: 1, fontSize: 15, fontWeight: '500', lineHeight: 21, ...textStart },
  emphasis: { fontSize: 20, fontWeight: '700', lineHeight: 26 },
  photoBox: { marginBottom: 16 },
  photo: { width: '100%', height: 160, borderRadius: 14 },
  photoCount: {
    position: 'absolute',
    bottom: 8,
    end: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  photoCountText: { fontSize: 13, color: '#FFFFFF', fontWeight: '600' },
});
