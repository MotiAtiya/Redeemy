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
import { Ionicons } from '@expo/vector-icons';
import type { DocumentImage } from '@/lib/imageUpload';
import type { AppColors } from '@/constants/colors';
import { useContentWidth } from '@/hooks/useContentWidth';

const SIDE_MARGINS = 32;
const IS_WEB = Platform.OS === 'web';

interface ImageCarouselProps {
  images: DocumentImage[];
  /** Called with the tapped image index; use to open the fullscreen viewer. */
  onImagePress: (index: number) => void;
  imageHeight?: number;
  /** Ionicons icon name to show when images is empty. Omit to hide the placeholder. */
  emptyIcon?: string;
  colors: AppColors;
}

export function ImageCarousel({
  images,
  onImagePress,
  imageHeight = 220,
  emptyIcon,
  colors,
}: ImageCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const isRTL = I18nManager.isRTL;
  const imageWidth = useContentWidth() - SIDE_MARGINS;
  const styles = makeStyles(colors, imageHeight, imageWidth);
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

  if (images.length === 0) {
    if (!emptyIcon) return null;
    return (
      <View style={styles.placeholder}>
        <Ionicons name={emptyIcon as any} size={40} color={colors.textTertiary} />
      </View>
    );
  }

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
              style={[styles.dot, i === activeIndex && styles.dotActive]}
              onPress={() => showImage(i)}
              disabled={!IS_WEB}
              hitSlop={8}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function makeStyles(colors: AppColors, imageHeight: number, imageWidth: number) {
  return StyleSheet.create({
    carouselContainer: { borderRadius: 14, overflow: 'hidden' },
    image: { width: imageWidth, height: imageHeight, backgroundColor: colors.separator },
    placeholder: {
      width: '100%',
      height: imageHeight,
      borderRadius: 14,
      backgroundColor: colors.separator,
      justifyContent: 'center',
      alignItems: 'center',
    },
    dotRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 8 },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      // On web the dots are buttons, so they must be easy to see.
      backgroundColor: IS_WEB ? colors.textTertiary : colors.separator,
    },
    dotActive: { backgroundColor: colors.primary, width: 18 },
  });
}
