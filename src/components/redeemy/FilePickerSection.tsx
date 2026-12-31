import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { FormFiles } from '@/hooks/useFormFiles';
import { FieldLabel } from './FormStep';
import { FileList } from './FileList';
import { TicketLoader } from './brand/TicketLoader';

/** The PDFs of a form, under its photos: the chosen ones, and a button to add one. */
export function FilePickerSection({ files }: { files: FormFiles }) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  // Nothing to show on a phone that cannot pick a PDF, unless the item already has some
  if (!files.canAdd && files.items.length === 0) return null;

  return (
    <View>
      <FieldLabel>{t('files.title')}</FieldLabel>
      <FileList files={files.items} onRemove={files.remove} onRename={files.rename} onUnlock={files.unlock} />
      {files.canAdd && (
        <TouchableOpacity
          style={[styles.add, { borderColor: colors.border, backgroundColor: colors.surface }, files.items.length > 0 && styles.addAfterList]}
          onPress={() => void files.add()}
          disabled={files.reading}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t('files.add')}
          accessibilityHint={t('files.hint')}
        >
          {files.reading ? (
            <TicketLoader size="small" />
          ) : (
            <Ionicons name="document-attach-outline" size={22} color={colors.primary} />
          )}
          <View style={styles.texts}>
            <Text style={[styles.addText, { color: colors.primary }]}>{t('files.add')}</Text>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('files.hint')}</Text>
          </View>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  add: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14 },
  addAfterList: { marginTop: 8 },
  texts: { flex: 1, gap: 2 },
  addText: { fontSize: 16, fontWeight: '600', alignSelf: 'flex-start' },
  hint: { fontSize: 13, alignSelf: 'flex-start' },
});
