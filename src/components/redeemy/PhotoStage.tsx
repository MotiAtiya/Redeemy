import { useEffect, useRef, useState } from 'react';
import { Animated, I18nManager, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import {
  MAX_SCALE,
  NO_ZOOM,
  clampZoom,
  fitPhoto,
  isZoomed,
  stripPosition,
  swipeTarget,
  toggleZoom,
  zoomAt,
  type Point,
  type Size,
  type Zoom,
} from '@/lib/zoom';
import type { PhotoStageProps } from './photoStage.types';

/**
 * Phone version: react-native-gesture-handler with the gesture logic in JS
 * (the project has no Reanimated); the transforms run on the native driver.
 */

type Mode = 'idle' | 'pan' | 'swipe' | 'dismiss';

export function PhotoStage({ images, index, onIndexChange, rotation, onTap, onDismiss, onZoomChange }: PhotoStageProps) {
  const { t } = useTranslation();
  const windowSize = useWindowDimensions();
  // The space between the header and the panel below, once known
  const [measured, setMeasured] = useState<Size | null>(null);
  const { width, height } = measured ?? windowSize;
  const isRTL = I18nManager.isRTL;
  const [natural, setNatural] = useState<Record<string, Size>>({});

  const stripX = useRef(new Animated.Value(-stripPosition(index, isRTL) * width)).current;
  const stripY = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const moveX = useRef(new Animated.Value(0)).current;
  const moveY = useRef(new Animated.Value(0)).current;

  const live = useRef({ zoom: NO_ZOOM as Zoom, startZoom: NO_ZOOM as Zoom, mode: 'idle' as Mode, pinching: false, zoomed: false });
  const box: Size = { width, height };
  const { base, size: seen } = fitPhoto(natural[images[index]?.url], box, rotation);
  const homeX = -stripPosition(index, isRTL) * width;

  function show(zoom: Zoom, animated: boolean) {
    live.current.zoom = zoom;
    const targets: [Animated.Value, number][] = [[scale, zoom.scale], [moveX, zoom.x], [moveY, zoom.y]];
    for (const [value, to] of targets) {
      if (animated) Animated.spring(value, { toValue: to, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
      else value.setValue(to);
    }
    const zoomed = isZoomed(zoom);
    if (zoomed !== live.current.zoomed) {
      live.current.zoomed = zoomed;
      onZoomChange?.(zoomed);
    }
  }

  function settleStrip() {
    Animated.parallel([
      Animated.spring(stripX, { toValue: homeX, useNativeDriver: true, bounciness: 0, speed: 16 }),
      Animated.spring(stripY, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 16 }),
    ]).start();
  }

  useEffect(() => {
    show(NO_ZOOM, false);
    settleStrip();
  }, [index, rotation, width, height]);

  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onStart(() => {
      live.current.pinching = true;
      live.current.startZoom = live.current.zoom;
    })
    .onUpdate((event) => {
      const focus: Point = { x: event.focalX - width / 2, y: event.focalY - height / 2 };
      const to = Math.min(MAX_SCALE * 1.2, Math.max(0.7, live.current.startZoom.scale * event.scale));
      show(zoomAt(live.current.startZoom, to, focus), false);
    })
    .onEnd(() => {
      live.current.pinching = false;
      show(clampZoom(live.current.zoom, seen, box), true);
    });

  const pan = Gesture.Pan()
    .runOnJS(true)
    .averageTouches(true)
    .onStart(() => {
      const state = live.current;
      state.startZoom = state.zoom;
      state.mode = 'idle';
    })
    .onUpdate((event) => {
      const state = live.current;
      if (state.pinching) return;
      if (state.mode === 'idle') {
        if (isZoomed(state.zoom)) state.mode = 'pan';
        else if (Math.abs(event.translationX) >= Math.abs(event.translationY)) state.mode = 'swipe';
        else if (event.translationY > 0) state.mode = 'dismiss';
        else return;
      }
      if (state.mode === 'pan') {
        const { startZoom } = state;
        show(clampZoom({ ...startZoom, x: startZoom.x + event.translationX, y: startZoom.y + event.translationY }, seen, box), false);
      } else if (state.mode === 'swipe') {
        const edge = swipeTarget(index, images.length, event.translationX, 0, 1, isRTL) === null;
        stripX.setValue(homeX + (edge ? event.translationX / 3 : event.translationX));
      } else if (state.mode === 'dismiss') {
        stripY.setValue(Math.max(0, event.translationY));
      }
    })
    .onEnd((event) => {
      const { mode } = live.current;
      live.current.mode = 'idle';
      if (mode === 'swipe') {
        const target = swipeTarget(index, images.length, event.translationX, event.velocityX / 1000, width, isRTL);
        if (target === null) settleStrip();
        else onIndexChange(target);
      } else if (mode === 'dismiss') {
        if (event.translationY > height * 0.15 || event.velocityY > 600) onDismiss();
        else settleStrip();
      }
    });

  const doubleTap = Gesture.Tap()
    .runOnJS(true)
    .numberOfTaps(2)
    .onEnd((event) => {
      show(toggleZoom(live.current.zoom, { x: event.x - width / 2, y: event.y - height / 2 }, seen, box), true);
    });
  const singleTap = Gesture.Tap().runOnJS(true).requireExternalGestureToFail(doubleTap).onEnd(() => onTap?.());

  const gesture = Gesture.Simultaneous(pinch, pan, Gesture.Exclusive(doubleTap, singleTap));
  const fade = stripY.interpolate({ inputRange: [0, height * 0.8], outputRange: [1, 0.4], extrapolate: 'clamp' });

  return (
    <GestureHandlerRootView
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent }) => setMeasured({ width: nativeEvent.layout.width, height: nativeEvent.layout.height })}
    >
      <GestureDetector gesture={gesture}>
        <View style={styles.stage} collapsable={false}>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade, transform: [{ translateX: stripX }, { translateY: stripY }] }]}>
            {images.map((image, i) => (
              <View
                key={image.url}
                style={[styles.page, { width, height, left: stripPosition(i, isRTL) * width }]}
                importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}
                accessibilityElementsHidden={i !== index}
              >
                <Animated.View
                  style={[
                    StyleSheet.absoluteFill,
                    i === index && {
                      transform: [
                        { translateX: moveX },
                        { translateY: moveY },
                        { scale: Animated.multiply(scale, base) },
                        { rotate: `${rotation}deg` },
                      ],
                    },
                  ]}
                >
                  <Image
                    source={{ uri: image.url }}
                    placeholder={{ uri: image.thumbnailUrl }}
                    style={StyleSheet.absoluteFill}
                    contentFit="contain"
                    accessibilityLabel={t('common.photoNumber', { number: i + 1, total: images.length })}
                    onLoad={({ source }) =>
                      setNatural((sizes) => ({ ...sizes, [image.url]: { width: source.width, height: source.height } }))
                    }
                  />
                </Animated.View>
              </View>
            ))}
          </Animated.View>
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  stage: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  page: { position: 'absolute', top: 0 },
});
