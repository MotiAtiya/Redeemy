import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { DocumentImage } from '@/lib/imageUpload';

interface Props {
  images: DocumentImage[];
  /** Opens the photo full screen. */
  onImagePress: (index: number) => void;
}

/**
 * The photos on a detail screen: one large photo, and under it the others as
 * thumbnails. Swiping between photos is left to the full-screen viewer, where
 * there is room for it.
 */
export function ImageCarousel({ images, onImagePress }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const [shown, setShown] = useState(0);
  const current = Math.min(shown, images.length - 1);
  const label = (index: number) => t('common.photoNumber', { number: index + 1, total: images.length });

  return (
    <View style={styles.container}>
      <Pressable
        onPress={() => onImagePress(current)}
        style={[styles.main, { backgroundColor: colors.separator }]}
        accessibilityRole="button"
        accessibilityLabel={`${label(current)}, ${t('photoViewer.open')}`}
      >
        <Image
          source={{ uri: images[current].url }}
          placeholder={{ uri: images[current].thumbnailUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
        />
        {/* Says that the photo opens, and how many there are */}
        <View style={styles.badge}>
          <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
          {images.length > 1 && <Text style={styles.badgeText}>{`${current + 1}/${images.length}`}</Text>}
        </View>
      </Pressable>
      {images.length > 1 && (
        <View style={styles.thumbs}>
          {images.map((image, index) => (
            <Pressable
              key={image.url}
              onPress={() => setShown(index)}
              style={[styles.thumb, { borderColor: index === current ? colors.primary : 'transparent' }]}
              accessibilityRole="button"
              accessibilityLabel={label(index)}
              aria-current={index === current}
            >
              <Image
                source={{ uri: image.thumbnailUrl || image.url }}
                style={[styles.thumbImage, index !== current && styles.thumbOther]}
                contentFit="cover"
              />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  main: { height: 220, borderRadius: 14, overflow: 'hidden' },
  badge: {
    position: 'absolute',
    bottom: 10,
    end: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  thumbs: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  thumb: { width: 56, height: 56, borderRadius: 12, overflow: 'hidden', borderWidth: 2, padding: 2 },
  thumbImage: { flex: 1, borderRadius: 8 },
  thumbOther: { opacity: 0.6 },
});
