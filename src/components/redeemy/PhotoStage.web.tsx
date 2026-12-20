import { useEffect, useRef, useState } from 'react';
import { I18nManager, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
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
 * Browser version: pointer events and CSS transforms, written straight to the
 * elements so that a pinch follows the fingers without re-rendering React.
 * Works with touch (iPhone, Android), a mouse (drag, double click, wheel) and a pen.
 */

const TAP_SLOP = 10;
const DOUBLE_TAP_MS = 300;
const EASE = 'transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1)';

type Mode = 'idle' | 'pending' | 'pan' | 'pinch' | 'swipe' | 'dismiss' | 'none';

const element = (ref: { current: unknown }) => ref.current as HTMLElement | null;

export function PhotoStage({ images, index, onIndexChange, rotation, onTap, onDismiss, onZoomChange }: PhotoStageProps) {
  const { t } = useTranslation();
  const windowSize = useWindowDimensions();
  // The space between the header and the panel below, once known
  const [measured, setMeasured] = useState<Size | null>(null);
  const { width, height } = measured ?? windowSize;
  const isRTL = I18nManager.isRTL;
  const [natural, setNatural] = useState<Record<string, Size>>({});

  const stageRef = useRef<View>(null);
  const stripRef = useRef<View>(null);
  const photoRefs = useRef<(View | null)[]>([]);

  // Everything a gesture needs, kept out of React state
  const live = useRef({
    zoom: NO_ZOOM as Zoom,
    mode: 'idle' as Mode,
    pointers: new Map<number, Point>(),
    start: { x: 0, y: 0, time: 0 },
    startZoom: NO_ZOOM as Zoom,
    startDistance: 1,
    startMiddle: { x: 0, y: 0 },
    drag: { x: 0, y: 0 },
    lastTap: { x: 0, y: 0, time: 0 },
    tapTimer: 0 as ReturnType<typeof setTimeout> | 0,
    zoomed: false,
  });
  // The latest props, for the listeners that are attached once
  const props = useRef({ index, count: images.length, rotation, width, height, isRTL, onIndexChange, onTap, onDismiss, onZoomChange, natural, images });
  props.current = { index, count: images.length, rotation, width, height, isRTL, onIndexChange, onTap, onDismiss, onZoomChange, natural, images };

  const box = (): Size => ({ width: props.current.width, height: props.current.height });
  const fit = () => {
    const { images: list, index: i, natural: sizes, rotation: turn } = props.current;
    return fitPhoto(sizes[list[i]?.url], box(), turn);
  };

  function drawPhoto(animated: boolean) {
    const node = element({ current: photoRefs.current[props.current.index] });
    if (!node) return;
    const { zoom } = live.current;
    const { base } = fit();
    node.style.transition = animated ? EASE : 'none';
    node.style.transform = `translate(${zoom.x}px, ${zoom.y}px) scale(${base * zoom.scale}) rotate(${props.current.rotation}deg)`;
    const zoomed = isZoomed(zoom);
    if (zoomed !== live.current.zoomed) {
      live.current.zoomed = zoomed;
      props.current.onZoomChange?.(zoomed);
    }
  }

  function drawStrip(animated: boolean) {
    const node = element(stripRef);
    if (!node) return;
    const { index: i, isRTL: rtl, width: w } = props.current;
    const { drag } = live.current;
    node.style.transition = animated ? `${EASE}, opacity 240ms` : 'none';
    node.style.transform = `translate(${-stripPosition(i, rtl) * w + drag.x}px, ${drag.y}px)`;
    // Pulling down fades the photo, so it is clear that letting go closes it
    node.style.opacity = String(1 - Math.min(0.6, Math.max(0, drag.y) / (props.current.height * 0.8)));
  }

  function setZoom(zoom: Zoom, animated: boolean) {
    live.current.zoom = clampZoom(zoom, fit().size, box());
    drawPhoto(animated);
  }

  // A new photo, a turn or a new window size starts from the whole photo
  useEffect(() => {
    live.current.zoom = NO_ZOOM;
    live.current.drag = { x: 0, y: 0 };
    photoRefs.current.forEach((_, i) => {
      const node = element({ current: photoRefs.current[i] });
      if (node && i !== index) node.style.transform = 'none';
    });
    drawPhoto(true);
    drawStrip(true);
  }, [index, rotation, width, height]);
  // The size of a photo is known only once it has loaded
  useEffect(() => drawPhoto(false), [natural]);

  useEffect(() => {
    const stage = element(stageRef);
    if (!stage) return;
    const state = live.current;

    const relative = (point: Point): Point => {
      const rect = stage.getBoundingClientRect();
      return { x: point.x - rect.left - rect.width / 2, y: point.y - rect.top - rect.height / 2 };
    };
    const twoFingers = () => {
      const [a, b] = [...state.pointers.values()];
      return { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    };
    const startOneFinger = (point: Point, mode: Mode) => {
      state.mode = mode;
      state.start = { ...point, time: performance.now() };
      state.startZoom = state.zoom;
    };

    function down(event: PointerEvent) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      stage!.setPointerCapture?.(event.pointerId);
      state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (state.pointers.size === 1) {
        startOneFinger({ x: event.clientX, y: event.clientY }, 'pending');
      } else if (state.pointers.size === 2) {
        const { distance, middle } = twoFingers();
        state.mode = 'pinch';
        state.startDistance = distance;
        state.startMiddle = middle;
        state.startZoom = state.zoom;
        // A pinch that starts mid-swipe keeps the current photo
        state.drag = { x: 0, y: 0 };
        drawStrip(true);
      }
    }

    function move(event: PointerEvent) {
      if (!state.pointers.has(event.pointerId)) return;
      state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (state.mode === 'pinch' && state.pointers.size >= 2) {
        const { distance, middle } = twoFingers();
        const scale = Math.min(MAX_SCALE * 1.2, Math.max(0.7, state.startZoom.scale * (distance / state.startDistance)));
        const zoomed = zoomAt(state.startZoom, scale, relative(state.startMiddle));
        // Two fingers moving together also move the photo
        live.current.zoom = {
          scale,
          x: zoomed.x + middle.x - state.startMiddle.x,
          y: zoomed.y + middle.y - state.startMiddle.y,
        };
        drawPhoto(false);
        return;
      }
      const dx = event.clientX - state.start.x;
      const dy = event.clientY - state.start.y;
      if (state.mode === 'pending' && Math.hypot(dx, dy) > TAP_SLOP) {
        if (isZoomed(state.zoom)) state.mode = 'pan';
        else if (Math.abs(dx) >= Math.abs(dy)) state.mode = 'swipe';
        else state.mode = dy > 0 ? 'dismiss' : 'none';
      }
      if (state.mode === 'pan') {
        setZoom({ ...state.startZoom, x: state.startZoom.x + dx, y: state.startZoom.y + dy }, false);
      } else if (state.mode === 'swipe') {
        const { index: i, count, isRTL: rtl } = props.current;
        const towardsNone = swipeTarget(i, count, dx, 0, 1, rtl) === null && Math.abs(dx) > 0;
        // The first and last photos resist, as a sign that there is nothing beyond
        state.drag = { x: towardsNone ? dx / 3 : dx, y: 0 };
        drawStrip(false);
      } else if (state.mode === 'dismiss') {
        state.drag = { x: 0, y: Math.max(0, dy) };
        drawStrip(false);
      }
    }

    function up(event: PointerEvent) {
      if (!state.pointers.has(event.pointerId)) return;
      const point = { x: event.clientX, y: event.clientY };
      state.pointers.delete(event.pointerId);
      const elapsed = performance.now() - state.start.time;
      const dx = point.x - state.start.x;
      const dy = point.y - state.start.y;

      if (state.mode === 'pinch') {
        if (state.pointers.size === 1) {
          // One finger is still down: it carries on moving the photo
          const [rest] = [...state.pointers.values()];
          startOneFinger(rest, 'pan');
        } else {
          setZoom(state.zoom, true);
          state.mode = 'idle';
        }
        return;
      }
      if (state.pointers.size > 0) return;

      const { index: i, count, isRTL: rtl, width: w, height: h } = props.current;
      if (state.mode === 'swipe') {
        const target = swipeTarget(i, count, dx, dx / Math.max(elapsed, 1), w, rtl);
        state.drag = { x: 0, y: 0 };
        if (target === null) drawStrip(true);
        else props.current.onIndexChange(target);
      } else if (state.mode === 'dismiss') {
        if (dy > h * 0.15 || dy / Math.max(elapsed, 1) > 0.6) {
          props.current.onDismiss();
        } else {
          state.drag = { x: 0, y: 0 };
          drawStrip(true);
        }
      } else if (state.mode === 'pending' && elapsed < 500) {
        tap(point);
      }
      state.mode = 'idle';
    }

    function tap(point: Point) {
      const last = state.lastTap;
      const now = performance.now();
      if (now - last.time < DOUBLE_TAP_MS && Math.hypot(point.x - last.x, point.y - last.y) < 40) {
        if (state.tapTimer) clearTimeout(state.tapTimer);
        state.tapTimer = 0;
        state.lastTap = { x: 0, y: 0, time: 0 };
        live.current.zoom = toggleZoom(state.zoom, relative(point), fit().size, box());
        drawPhoto(true);
        return;
      }
      state.lastTap = { ...point, time: now };
      // Wait to see whether a second tap follows before showing or hiding the buttons
      state.tapTimer = setTimeout(() => {
        state.tapTimer = 0;
        props.current.onTap?.();
      }, DOUBLE_TAP_MS);
    }

    function cancel(event: PointerEvent) {
      state.pointers.delete(event.pointerId);
      if (state.pointers.size > 0) return;
      state.mode = 'idle';
      state.drag = { x: 0, y: 0 };
      drawStrip(true);
      setZoom(state.zoom, true);
    }

    // A mouse wheel or a trackpad pinch zooms where the pointer is
    function wheel(event: WheelEvent) {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.002));
      const scale = Math.min(MAX_SCALE, Math.max(1, state.zoom.scale * factor));
      setZoom(zoomAt(state.zoom, scale, relative({ x: event.clientX, y: event.clientY })), false);
    }

    // Safari sends its own pinch events as well; without this the whole page zooms
    const blockGesture = (event: Event) => event.preventDefault();

    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', cancel);
    stage.addEventListener('wheel', wheel, { passive: false });
    stage.addEventListener('gesturestart', blockGesture);
    stage.addEventListener('gesturechange', blockGesture);
    return () => {
      if (state.tapTimer) clearTimeout(state.tapTimer);
      stage.removeEventListener('pointerdown', down);
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerup', up);
      stage.removeEventListener('pointercancel', cancel);
      stage.removeEventListener('wheel', wheel);
      stage.removeEventListener('gesturestart', blockGesture);
      stage.removeEventListener('gesturechange', blockGesture);
    };
  }, []);

  return (
    <View
      ref={stageRef}
      onLayout={({ nativeEvent }: LayoutChangeEvent) => setMeasured({ width: nativeEvent.layout.width, height: nativeEvent.layout.height })}
      style={[styles.stage, { touchAction: 'none', userSelect: 'none' } as object]}
      aria-roledescription={t('photoViewer.roleDescription')}
    >
      <View ref={stripRef} style={StyleSheet.absoluteFill}>
        {images.map((image, i) => (
          <View
            key={image.url}
            style={[styles.page, { width, height, left: stripPosition(i, isRTL) * width }]}
            aria-hidden={i !== index}
          >
            <View ref={(node) => { photoRefs.current[i] = node; }} style={StyleSheet.absoluteFill}>
              <Image
                source={{ uri: image.url }}
                placeholder={{ uri: image.thumbnailUrl }}
                style={StyleSheet.absoluteFill}
                contentFit="contain"
                accessibilityLabel={t('common.photoNumber', { number: i + 1, total: images.length })}
                // Only the photo on screen and its neighbours are needed now
                priority={Math.abs(i - index) <= 1 ? 'high' : 'low'}
                onLoad={({ source }) =>
                  setNatural((sizes) => ({ ...sizes, [image.url]: { width: source.width, height: source.height } }))
                }
                draggable={false}
              />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  page: { position: 'absolute', top: 0 },
});
