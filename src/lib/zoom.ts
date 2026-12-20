/**
 * The geometry of the photo viewer, without any UI: how big a photo is drawn,
 * how far it may be moved when zoomed, and where it goes when zoomed at a point.
 *
 * Positions are in screen pixels, measured from the centre of the viewer.
 */

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** The zoom the user chose (1 = whole photo) and how far the photo was moved. */
export interface Zoom {
  scale: number;
  x: number;
  y: number;
}

export const NO_ZOOM: Zoom = { scale: 1, x: 0, y: 0 };
export const MAX_SCALE = 6;
/** A double tap zooms this far, enough to read a code or a barcode. */
export const DOUBLE_TAP_SCALE = 2.5;

export type Rotation = 0 | 90 | 180 | 270;

const isSideways = (rotation: Rotation) => rotation === 90 || rotation === 270;

/**
 * How the photo fits the viewer whole. `base` is the extra scale a turned photo
 * needs: the image element is fitted unturned, so once turned it may be too big
 * or (a receipt turned upright) have room to grow. `size` is what is seen at zoom 1.
 */
export function fitPhoto(photo: Size | undefined, box: Size, rotation: Rotation = 0): { base: number; size: Size } {
  if (!photo || !photo.width || !photo.height) return { base: 1, size: box };
  const fitted = containSize(photo, box);
  if (!isSideways(rotation)) return { base: 1, size: fitted };
  const turned = { width: fitted.height, height: fitted.width };
  const base = Math.min(box.width / turned.width, box.height / turned.height);
  return { base, size: { width: turned.width * base, height: turned.height * base } };
}

function containSize(photo: Size, box: Size): Size {
  const ratio = Math.min(box.width / photo.width, box.height / photo.height);
  return { width: photo.width * ratio, height: photo.height * ratio };
}

/** Keeps the zoom in range and the photo over the viewer: no empty edge where there is more photo. */
export function clampZoom(zoom: Zoom, seen: Size, box: Size): Zoom {
  const scale = Math.min(MAX_SCALE, Math.max(1, zoom.scale));
  const limitX = Math.max(0, (seen.width * scale - box.width) / 2);
  const limitY = Math.max(0, (seen.height * scale - box.height) / 2);
  return {
    scale,
    x: Math.min(limitX, Math.max(-limitX, zoom.x)),
    y: Math.min(limitY, Math.max(-limitY, zoom.y)),
  };
}

/** Zooms to `scale` keeping the photo point under `focus` where it is. */
export function zoomAt(zoom: Zoom, scale: number, focus: Point): Zoom {
  const ratio = scale / zoom.scale;
  return {
    scale,
    x: focus.x - (focus.x - zoom.x) * ratio,
    y: focus.y - (focus.y - zoom.y) * ratio,
  };
}

/** A double tap: zooms in at the tapped point, or back out to the whole photo. */
export function toggleZoom(zoom: Zoom, focus: Point, seen: Size, box: Size): Zoom {
  if (zoom.scale > 1.05) return NO_ZOOM;
  return clampZoom(zoomAt(zoom, DOUBLE_TAP_SCALE, focus), seen, box);
}

export const isZoomed = (zoom: Zoom) => zoom.scale > 1.01;

/**
 * Where a horizontal swipe leads. In Hebrew the next photo lies to the left, so
 * it comes in with a swipe to the right. Null when the swipe was too short.
 */
export function swipeTarget(
  index: number,
  count: number,
  dx: number,
  velocityX: number,
  width: number,
  isRTL: boolean,
): number | null {
  const far = Math.abs(dx) > width * 0.18 || Math.abs(velocityX) > 0.5;
  if (!far || dx === 0) return null;
  const forward = isRTL ? dx > 0 : dx < 0;
  const target = index + (forward ? 1 : -1);
  return target >= 0 && target < count ? target : null;
}

/** Where photo `index` lies on the strip, in widths of the viewer. */
export const stripPosition = (index: number, isRTL: boolean) => (isRTL ? -index : index);
