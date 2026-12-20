export interface Rect { x: number; y: number; width: number; height: number }
export interface Size { width: number; height: number }
export type Corner = 'tl' | 'tr' | 'bl' | 'br';

/** Smallest crop box, in screen points. */
export const MIN_CROP = 60;
const INITIAL_PADDING = 24;

const limit = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, Math.max(min, max)));

/** Where an image is drawn inside a container with contentFit="contain". */
export function calcDisplayRect(container: Size, natural: Size): Rect {
  const ca = container.width / container.height;
  const ia = natural.width / natural.height;
  const dw = ia > ca ? container.width : container.height * ia;
  const dh = ia > ca ? container.width / ia : container.height;
  return {
    x: (container.width - dw) / 2,
    y: (container.height - dh) / 2,
    width: dw,
    height: dh,
  };
}

/** Starting crop box: the image minus a margin, as far as the image is big enough for one. */
export function initialCropRect(image: Rect): Rect {
  const padX = limit((image.width - MIN_CROP) / 2, 0, INITIAL_PADDING);
  const padY = limit((image.height - MIN_CROP) / 2, 0, INITIAL_PADDING);
  return {
    x: image.x + padX,
    y: image.y + padY,
    width: image.width - padX * 2,
    height: image.height - padY * 2,
  };
}

/**
 * Drags one corner by (dx, dy). Only the two edges that meet in that corner
 * move: they stop at the image edge and at the minimum size, and the opposite
 * corner stays where it is.
 */
export function dragCorner(start: Rect, corner: Corner, dx: number, dy: number, bounds: Rect): Rect {
  let left = start.x;
  let top = start.y;
  let right = start.x + start.width;
  let bottom = start.y + start.height;

  if (corner === 'tl' || corner === 'bl') left = limit(left + dx, bounds.x, right - MIN_CROP);
  else right = limit(right + dx, left + MIN_CROP, bounds.x + bounds.width);
  if (corner === 'tl' || corner === 'tr') top = limit(top + dy, bounds.y, bottom - MIN_CROP);
  else bottom = limit(bottom + dy, top + MIN_CROP, bounds.y + bounds.height);

  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Moves the whole box and keeps it inside the image. */
export function moveRect(start: Rect, dx: number, dy: number, bounds: Rect): Rect {
  return {
    ...start,
    x: limit(start.x + dx, bounds.x, bounds.x + bounds.width - start.width),
    y: limit(start.y + dy, bounds.y, bounds.y + bounds.height - start.height),
  };
}
