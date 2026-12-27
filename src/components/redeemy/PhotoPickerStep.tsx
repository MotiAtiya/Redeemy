import type { ReactNode } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useCanHover } from '@/hooks/useCanHover';
import { isImageFile, isPdfFile, useFileDrop } from '@/hooks/useFileDrop';
import type { FormFiles } from '@/hooks/useFormFiles';
import { MAX_PHOTOS, type FormPhotos } from '@/hooks/useFormPhotos';
import { FormStep } from './FormStep';
import { IconButton } from './IconButton';

interface Props {
  title: string;
  /** From useFormPhotos. */
  photos: FormPhotos;
  /** From useFormFiles, when the step takes PDFs too: a dropped PDF goes there. */
  files?: FormFiles;
  children?: ReactNode;
}

export function PhotoPickerStep({ title, photos, files, children }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const { items, add, remove } = photos;
  const withMouse = useCanHover();

  // In the browser: a photo or PDF dragged onto the page, or pasted
  const dragging = useFileDrop((dropped) => {
    const image = dropped.find(isImageFile);
    const pdfs = dropped.filter(isPdfFile);
    const takesPdfs = !!files?.canAdd && pdfs.length > 0;
    if (image && photos.room > 0) void photos.addFile(image);
    if (takesPdfs) void files.addFiles(pdfs);
    if (!(image && photos.room > 0) && !takesPdfs) {
      Alert.alert(t('common.dropNotAdded'), t(files?.canAdd ? 'common.dropKindsFiles' : 'common.dropKinds'));
    }
  });
  const addArea = [
    styles.addArea,
    { borderColor: dragging ? colors.primary : colors.border, backgroundColor: dragging ? colors.primarySurface : colors.surface },
  ];

  return (
    <FormStep title={title}>
      {items.length === 0 ? (
        <TouchableOpacity
          style={[addArea, styles.emptyArea]}
          onPress={add}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t('common.addPhoto')}
          accessibilityHint={t('common.photosHint')}
        >
          <Ionicons name="camera-outline" size={36} color={colors.primary} />
          <Text style={[styles.addText, { color: colors.primary }]}>{t('common.addPhoto')}</Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            {dragging ? t('common.dropHere') : withMouse ? t('common.photosDropHint') : t('common.photosHint')}
          </Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.row}>
          {items.map((item, index) => (
            <View key={item.type === 'local' ? item.uri : item.image.url} style={[styles.slot, { backgroundColor: colors.separator }]}>
              <Image
                source={{ uri: item.type === 'local' ? item.uri : item.image.thumbnailUrl }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                transition={200}
                accessibilityLabel={t('common.photoNumber', { number: index + 1, total: items.length })}
              />
              <IconButton
                icon="close-circle"
                label={t('common.removePhoto', { number: index + 1 })}
                size={26}
                color="#FFFFFF"
                onPress={() => remove(index)}
                style={styles.remove}
              />
            </View>
          ))}
          {items.length < MAX_PHOTOS && (
            <TouchableOpacity
              style={[addArea, styles.slot]}
              onPress={add}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={t('common.addPhoto')}
            >
              <Ionicons name="add" size={28} color={colors.primary} />
            </TouchableOpacity>
          )}
          {/* Keeps a single photo from filling the whole width */}
          {items.length === 1 && <View style={styles.spacer} />}
        </View>
      )}
      {children}
    </FormStep>
  );
}

const styles = StyleSheet.create({
  addArea: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  emptyArea: { height: 170, gap: 6, paddingHorizontal: 24 },
  addText: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 13, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  slot: { flex: 1, aspectRatio: 1, borderRadius: 14, overflow: 'hidden' },
  spacer: { flex: 1 },
  // A dark circle behind the icon, so it shows on any photo
  remove: { position: 'absolute', top: 0, end: 0, margin: 0, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 22 },
});
