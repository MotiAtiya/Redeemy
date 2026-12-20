import { useRef, useState } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  I18nManager,
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Image } from 'expo-image';
import type { DocumentImage } from '@/lib/imageUpload';
import { useTranslation } from 'react-i18next';
import type { AppColors } from '@/constants/colors';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useContentWidth } from '@/hooks/useContentWidth';

const SIDE_MARGINS = 32;
const IS_WEB = Platform.OS === 'web';

interface ImageCarouselProps {
  images: DocumentImage[];
  /** Called with the tapped image index; use to open the fullscreen viewer. */
  onImagePress: (index: number) => void;
}

export function ImageCarousel({ images, onImagePress }: ImageCarouselProps) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const [activeIndex, setActiveIndex] = useState(0);
  const isRTL = I18nManager.isRTL;
  const imageWidth = useContentWidth() - SIDE_MARGINS;
  const styles = makeStyles(colors, imageWidth);
  const listRef = useRef<FlatList<DocumentImage>>(null);

  function handleScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const rawIdx = Math.round(e.nativeEvent.contentOffset.x / imageWidth);
    if (IS_WEB) {
      // Browsers count RTL scrolling from 0 down to negative numbers.
      setActiveIndex(Math.min(images.length - 1, Math.abs(rawIdx)));
    } else {
      setActiveIndex(isRTL ? images.length - 1 - rawIdx : rawIdx);
    }
  }

  // A mouse cannot swipe, so on web the dots are buttons.
  function showImage(index: number) {
    const offset = index * imageWidth;
    listRef.current?.scrollToOffset({ offset: isRTL ? -offset : offset, animated: true });
  }

  const photoLabel = (index: number) => t('common.photoNumber', { number: index + 1, total: images.length });

  return (
    <View>
      <View style={styles.carouselContainer}>
        <FlatList
          ref={listRef}
          data={images}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(_, i) => String(i)}
          // Browsers have no "momentum end" event.
          {...(IS_WEB
            ? { onScroll: handleScroll, scrollEventThrottle: 50 }
            : { onMomentumScrollEnd: handleScroll })}
          renderItem={({ item, index }) => (
            <TouchableOpacity
              onPress={() => onImagePress(index)}
              activeOpacity={0.9}
              accessibilityRole="button"
              accessibilityLabel={photoLabel(index)}
            >
              <Image
                source={{ uri: item.url }}
                style={styles.image}
                contentFit="cover"
                placeholder={{ blurhash: 'L6PZfSi_.AyE_3t7t7R**0o#DgR4' }}
                transition={300}
              />
            </TouchableOpacity>
          )}
        />
      </View>
      {images.length > 1 && (
        <View style={styles.dotRow}>
          {images.map((_, i) => (
            <TouchableOpacity
              key={i}
              style={IS_WEB && styles.dotButton}
              onPress={() => showImage(i)}
              disabled={!IS_WEB}
              accessibilityRole={IS_WEB ? 'button' : 'none'}
              accessibilityLabel={photoLabel(i)}
              aria-current={i === activeIndex}
            >
              <View style={[styles.dot, i === activeIndex && styles.dotActive]} />
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

function makeStyles(colors: AppColors, imageWidth: number) {
  return StyleSheet.create({
    carouselContainer: { borderRadius: 14, overflow: 'hidden' },
    image: { width: imageWidth, height: 220, backgroundColor: colors.separator },
    dotRow: { flexDirection: 'row', justifyContent: 'center', gap: IS_WEB ? 0 : 6, marginTop: IS_WEB ? 0 : 8 },
    dotButton: { minWidth: 28, height: 36, alignItems: 'center', justifyContent: 'center' },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.border,
    },
    dotActive: { backgroundColor: colors.primary, width: 18 },
  });
}
