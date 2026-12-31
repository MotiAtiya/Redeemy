import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { formatFileSize, type FormFile } from '@/lib/fileUpload';
import { textStart } from '@/lib/textStart';
import { IconButton } from './IconButton';
import { RenamePdfField } from './RenamePdfField';
import { UnlockPdfField } from './UnlockPdfField';

interface Props {
  files: FormFile[];
  /** Detail screen: opens the PDF. */
  onOpen?: (index: number) => void;
  /** Form: takes the PDF off. */
  onRemove?: (index: number) => void;
  /** Form: gives the PDF another name. */
  onRename?: (index: number, name: string) => void;
  /** Form: takes the password off a picked, locked PDF. */
  onUnlock?: (index: number, password: string) => Promise<'ok' | 'wrongPassword' | 'failed'>;
}

/** PDFs as rows: first page, name, pages and size. */
export function FileList({ files, onOpen, onRemove, onRename, onUnlock }: Props) {
  const colors = useAppTheme();
  const { t, i18n } = useTranslation();
  /** The key of the PDF whose name is being changed. */
  const [renaming, setRenaming] = useState<string | null>(null);
  if (files.length === 0) return null;

  return (
    <View style={styles.list}>
      {files.map((item, index) => {
        const file = item.type === 'existing' ? item.file : item;
        const thumbnail = item.type === 'existing' ? item.file.thumbnailUrl : item.thumbnailUri;
        const facts = [
          'PDF',
          file.pages ? t('files.pages', { count: file.pages }) : null,
          formatFileSize(file.size, i18n.language),
        ].filter((part): part is string => !!part);
        const content = (
          <>
            <View style={[styles.thumb, { backgroundColor: colors.separator, borderColor: colors.border }]}>
              {thumbnail ? (
                <Image source={{ uri: thumbnail }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" />
              ) : (
                <Ionicons name="document-text-outline" size={26} color={colors.textSecondary} />
              )}
            </View>
            <View style={styles.texts}>
              <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>{file.name}</Text>
              {/* Each part on its own: in one line "3 עמודים" next to "3 KB" mixes up */}
              <View style={styles.factsRow} accessible accessibilityLabel={facts.join(', ')}>
                {facts.flatMap((fact, i) => [
                  ...(i > 0 ? [<Text key={`dot${i}`} style={[styles.facts, { color: colors.textSecondary }]}>·</Text>] : []),
                  <Text key={fact} style={[styles.facts, { color: colors.textSecondary }]}>{fact}</Text>,
                ])}
              </View>
              {item.type === 'local' && item.unlocked && (
                <View style={styles.locked}>
                  <Ionicons name="lock-open-outline" size={13} color={colors.primary} />
                  <Text style={[styles.facts, { color: colors.primary }]}>{t('files.unlock.done')}</Text>
                </View>
              )}
              {file.encrypted && (
                <View style={styles.locked}>
                  <Ionicons name="lock-closed-outline" size={13} color={colors.textSecondary} />
                  <Text style={[styles.facts, { color: colors.textSecondary }]}>{t('files.encrypted')}</Text>
                </View>
              )}
            </View>
          </>
        );
        const key = item.type === 'existing' ? item.file.url : item.uri;
        const rowStyle = [styles.row, { backgroundColor: colors.surface, borderColor: colors.border }];

        if (onOpen) {
          return (
            <TouchableOpacity
              key={key}
              style={rowStyle}
              onPress={() => onOpen(index)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={t('files.open', { name: file.name })}
            >
              {content}
              <Ionicons name="open-outline" size={20} color={colors.primary} />
            </TouchableOpacity>
          );
        }
        const canUnlock = !!onUnlock && item.type === 'local' && item.encrypted;
        return (
          <View key={key} style={[rowStyle, styles.formCard]}>
            <View style={styles.formRow}>
              {content}
              {onRename && (
                <IconButton
                  icon={renaming === key ? 'checkmark' : 'pencil-outline'}
                  size={20}
                  label={t(renaming === key ? 'files.rename.done' : 'files.rename.button', { name: file.name })}
                  onPress={() => setRenaming(renaming === key ? null : key)}
                  color={renaming === key ? colors.primary : colors.textSecondary}
                  aria-expanded={renaming === key}
                  style={styles.rename}
                />
              )}
              {onRemove && (
                <IconButton icon="close-circle-outline" label={t('files.remove', { name: file.name })} onPress={() => onRemove(index)} color={colors.textSecondary} />
              )}
            </View>
            {onRename && renaming === key && (
              <RenamePdfField fileName={file.name} onRename={(name) => onRename(index, name)} onDone={() => setRenaming(null)} />
            )}
            {canUnlock && <UnlockPdfField fileName={file.name} onUnlock={(password) => onUnlock(index, password)} />}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, borderWidth: 1 },
  // In a form the row can grow a password field under it
  formCard: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
  formRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // Keeps the 44px targets of the two buttons apart
  rename: { marginEnd: -2 },
  // A page is taller than wide
  thumb: { width: 44, height: 58, borderRadius: 6, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, gap: 3 },
  name: { fontSize: 15, fontWeight: '600', ...textStart },
  factsRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 4, alignSelf: 'flex-start' },
  facts: { fontSize: 13 },
  locked: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
});
