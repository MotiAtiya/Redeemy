import { useState, useRef, useEffect } from 'react';
import {
  View,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Text,
  PanResponder,
  I18nManager,
  Platform,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Image } from 'expo-image';
import * as ImageManipulator from 'expo-image-manipulator';
import {
  calcDisplayRect,
  dragCorner,
  initialCropRect,
  moveRect,
  type Corner,
  type Rect,
  type Size,
} from '@/lib/cropGeometry';
import { IconButton } from './IconButton';
import { TicketLoader } from './brand/TicketLoader';

const HANDLE_SIZE = 30;
// On native RTL, screen coordinates and the drawn image are mirrored. Browsers
// keep `left`, gestures and the image physical, so nothing is mirrored there.
const IS_MIRRORED = I18nManager.isRTL && Platform.OS !== 'web';

// Without this a finger drag scrolls the page instead of reaching the crop box.
const DRAG_SURFACE = (
  Platform.OS === 'web' ? { touchAction: 'none', userSelect: 'none' } : {}
) as ViewStyle;

// Keeps the corner handles away from the screen edge, where iPhone browsers
// take a drag as "go back".
const IMAGE_AREA_INSET = Platform.OS === 'web' ? { marginHorizontal: 20 } : null;

interface Props {
  uri: string;
  /** Natural pixel size — provided by the picker, avoids a flaky Image.getSize call. */
  width: number;
  height: number;
  onCrop: (croppedUri: string) => void;
  onCancel: () => void;
}

export function CropModal({ uri, width, height, onCrop, onCancel }: Props) {
  const { t } = useTranslation();
  const [currentUri, setCurrentUri] = useState(uri);
  const [containerSize, setContainerSize] = useState<Size | null>(null);
  // Natural size starts from the picker-provided dimensions and is replaced
  // on rotation by the dimensions ImageManipulator returns. This keeps us off
  // Image.getSize entirely — its disk read raced the picker's cache write.
  const [naturalSize, setNaturalSize] = useState<Size>({ width, height });
  const [cropRect, setCropRect] = useState<Rect | null>(null);
  const [cropping, setCropping] = useState(false);
  const [rotating, setRotating] = useState(false);

  // Refs so PanResponder closures always see current values
  const cropRef = useRef<Rect | null>(null);
  const imageRectRef = useRef<Rect | null>(null);

  // Recalculate image display rect when inputs change
  const imageRect =
    containerSize && naturalSize ? calcDisplayRect(containerSize, naturalSize) : null;

  // Update imageRectRef whenever imageRect changes
  useEffect(() => {
    imageRectRef.current = imageRect;
  }, [imageRect]);

  // Initialise (or re-initialise after rotation) crop rect to image bounds with padding.
  // Triggers on first load and after every rotation. currentUri is needed because a
  // rotated square photo gives exactly the same imageRect as before.
  useEffect(() => {
    if (!imageRect) return;
    const r = initialCropRect(imageRect);
    cropRef.current = r;
    setCropRect(r);
  // imageRect is stable-by-value but object-by-reference; key fields drive the reset
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUri, imageRect?.x, imageRect?.y, imageRect?.width, imageRect?.height]);

  // In RTL mode PanResponder inverts both dx and dy — negate them back to physical coords
  function fixGesture(dx: number, dy: number) {
    return { dx: IS_MIRRORED ? -dx : dx, dy };
  }

  // Build PanResponder for a corner handle
  function makePan(corner: Corner) {
    let start: Rect = { x: 0, y: 0, width: 0, height: 0 };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        start = cropRef.current ?? start;
      },
      onPanResponderMove: (_, gesture) => {
        const bounds = imageRectRef.current;
        if (!bounds) return;
        const { dx, dy } = fixGesture(gesture.dx, gesture.dy);

        const clamped = dragCorner(start, corner, dx, dy, bounds);
        cropRef.current = clamped;
        setCropRect(clamped);
      },
    });
  }

  // Build PanResponder for moving the entire crop box
  function makeMovePan() {
    let start: Rect = { x: 0, y: 0, width: 0, height: 0 };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        start = cropRef.current ?? start;
      },
      onPanResponderMove: (_, gesture) => {
        const bounds = imageRectRef.current;
        if (!bounds) return;
        const { dx, dy } = fixGesture(gesture.dx, gesture.dy);
        const clamped = moveRect(start, dx, dy, bounds);
        cropRef.current = clamped;
        setCropRect(clamped);
      },
    });
  }

  // Create pan responders once
  const pans = useRef({
    tl: makePan('tl'),
    tr: makePan('tr'),
    bl: makePan('bl'),
    br: makePan('br'),
    move: makeMovePan(),
  }).current;

  async function handleRotate() {
    if (rotating) return;
    setRotating(true);
    try {
      const result = await ImageManipulator.manipulateAsync(
        currentUri,
        [{ rotate: 90 }],
        { compress: 1, format: ImageManipulator.SaveFormat.JPEG }
      );
      // Reset crop rect so it recalculates for the new orientation, and use
      // the dimensions ImageManipulator just gave us — no getSize round-trip.
      cropRef.current = null;
      setCurrentUri(result.uri);
      setNaturalSize({ width: result.width, height: result.height });
    } finally {
      setRotating(false);
    }
  }

  async function handleCrop() {
    const rect = cropRef.current;
    const imgRect = imageRectRef.current;
    if (!rect || !imgRect || !naturalSize) return;

    setCropping(true);
    const scaleX = naturalSize.width / imgRect.width;
    const scaleY = naturalSize.height / imgRect.height;

    // In native RTL the displayed image is mirrored relative to the physical coordinate
    // space used by the crop rect. Convert the physical left-offset to the
    // image's natural (LTR) x origin before passing to ImageManipulator.
    const physicalOffsetX = rect.x - imgRect.x;
    const nativeOriginX = IS_MIRRORED
      ? imgRect.width - physicalOffsetX - rect.width
      : physicalOffsetX;

    const crop = {
      originX: Math.max(0, Math.round(nativeOriginX * scaleX)),
      originY: Math.max(0, Math.round((rect.y - imgRect.y) * scaleY)),
      width: Math.round(rect.width * scaleX),
      height: Math.round(rect.height * scaleY),
    };

    try {
      const result = await ImageManipulator.manipulateAsync(
        currentUri,
        [{ crop }],
        { compress: 1, format: ImageManipulator.SaveFormat.JPEG }
      );
      onCrop(result.uri);
    } catch {
      setCropping(false);
    }
  }

  const h = HANDLE_SIZE / 2;

  return (
    <Modal visible animationType="fade" statusBarTranslucent>
      <View style={styles.root}>
        {/* Image area */}
        <View
          style={[styles.imageArea, IMAGE_AREA_INSET, DRAG_SURFACE]}
          onLayout={(e) => setContainerSize(e.nativeEvent.layout)}
        >
          <Image source={{ uri: currentUri }} style={StyleSheet.absoluteFill} contentFit="contain" />

          {cropRect && (
            <>
              {/* Dark overlay — 4 strips around the crop rect */}
              <View style={[styles.overlay, { top: 0, left: 0, right: 0, height: cropRect.y }]} />
              <View style={[styles.overlay, { top: cropRect.y + cropRect.height, left: 0, right: 0, bottom: 0 }]} />
              <View style={[styles.overlay, { top: cropRect.y, left: 0, width: cropRect.x, height: cropRect.height }]} />
              <View style={[styles.overlay, { top: cropRect.y, left: cropRect.x + cropRect.width, right: 0, height: cropRect.height }]} />

              {/* Crop border */}
              <View
                style={[styles.cropBorder, {
                  left: cropRect.x,
                  top: cropRect.y,
                  width: cropRect.width,
                  height: cropRect.height,
                }]}
              />

              {/* Draggable move area (inside the crop box, above grid lines) */}
              <View
                style={[styles.moveArea, DRAG_SURFACE, {
                  left: cropRect.x,
                  top: cropRect.y,
                  width: cropRect.width,
                  height: cropRect.height,
                }]}
                {...pans.move.panHandlers}
              />

              {/* Grid lines (rule of thirds) */}
              <View style={[styles.gridLine, styles.gridH, {
                top: cropRect.y + cropRect.height / 3,
                left: cropRect.x,
                width: cropRect.width,
              }]} />
              <View style={[styles.gridLine, styles.gridH, {
                top: cropRect.y + (cropRect.height * 2) / 3,
                left: cropRect.x,
                width: cropRect.width,
              }]} />
              <View style={[styles.gridLine, styles.gridV, {
                left: cropRect.x + cropRect.width / 3,
                top: cropRect.y,
                height: cropRect.height,
              }]} />
              <View style={[styles.gridLine, styles.gridV, {
                left: cropRect.x + (cropRect.width * 2) / 3,
                top: cropRect.y,
                height: cropRect.height,
              }]} />

              {/* Corner handles */}
              <View style={[styles.handle, DRAG_SURFACE, { left: cropRect.x - h, top: cropRect.y - h }]} {...pans.tl.panHandlers} />
              <View style={[styles.handle, DRAG_SURFACE, { left: cropRect.x + cropRect.width - h, top: cropRect.y - h }]} {...pans.tr.panHandlers} />
              <View style={[styles.handle, DRAG_SURFACE, { left: cropRect.x - h, top: cropRect.y + cropRect.height - h }]} {...pans.bl.panHandlers} />
              <View style={[styles.handle, DRAG_SURFACE, { left: cropRect.x + cropRect.width - h, top: cropRect.y + cropRect.height - h }]} {...pans.br.panHandlers} />
            </>
          )}
        </View>

        {/* Toolbar */}
        <View style={styles.toolbar}>
          <TouchableOpacity onPress={onCancel} accessibilityRole="button" style={styles.toolbarBtn} disabled={cropping || rotating}>
            <Text style={styles.cancelText}>{t('crop.cancel')}</Text>
          </TouchableOpacity>
          <IconButton
            icon="refresh-outline"
            label={t('common.rotatePhoto')}
            color="#FFFFFF"
            onPress={handleRotate}
            disabled={cropping}
            loading={rotating}
          />
          <TouchableOpacity
            onPress={handleCrop}
            accessibilityRole="button"
            accessibilityLabel={t('crop.done')}
            style={styles.toolbarBtn}
            disabled={!cropRect || cropping || rotating}
          >
            {cropping
              ? <TicketLoader size="small" color="#FFFFFF" />
              : <Text style={styles.doneText}>{t('crop.done')}</Text>
            }
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  imageArea: { flex: 1 },
  overlay: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.6)' },
  cropBorder: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  gridLine: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.25)' },
  gridH: { height: 1 },
  gridV: { width: 1 },
  moveArea: { position: 'absolute' },
  handle: {
    position: 'absolute',
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
    borderRadius: HANDLE_SIZE / 2,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 6,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 48,
    backgroundColor: '#111111',
  },
  toolbarBtn: { minWidth: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center', padding: 8 },
  cancelText: { color: '#CCCCCC', fontSize: 16 },
  doneText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
