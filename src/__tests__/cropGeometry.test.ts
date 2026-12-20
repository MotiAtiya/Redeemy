import { dragCorner, initialCropRect, moveRect, MIN_CROP } from '@/lib/cropGeometry';

const bounds = { x: 10, y: 20, width: 300, height: 400 };
const start = { x: 50, y: 60, width: 200, height: 200 };

describe('dragCorner', () => {
  it('keeps the opposite corner in place when dragged past the image edge', () => {
    expect(dragCorner(start, 'tl', -500, -500, bounds)).toEqual({ x: 10, y: 20, width: 240, height: 240 });
    expect(dragCorner(start, 'br', 500, 500, bounds)).toEqual({ x: 50, y: 60, width: 260, height: 360 });
    expect(dragCorner(start, 'tr', 500, -500, bounds)).toEqual({ x: 50, y: 20, width: 260, height: 240 });
    expect(dragCorner(start, 'bl', -500, 500, bounds)).toEqual({ x: 10, y: 60, width: 240, height: 360 });
  });

  it('stops at the minimum size instead of crossing the opposite corner', () => {
    expect(dragCorner(start, 'tl', 500, 500, bounds)).toEqual({
      x: 250 - MIN_CROP, y: 260 - MIN_CROP, width: MIN_CROP, height: MIN_CROP,
    });
    expect(dragCorner(start, 'br', -500, -500, bounds)).toEqual({ x: 50, y: 60, width: MIN_CROP, height: MIN_CROP });
  });
});

describe('moveRect', () => {
  it('keeps the size and stays inside the image', () => {
    expect(moveRect(start, -500, 500, bounds)).toEqual({ x: 10, y: 220, width: 200, height: 200 });
  });
});

describe('initialCropRect', () => {
  it('leaves a margin, but never makes the box smaller than a narrow image allows', () => {
    expect(initialCropRect(bounds)).toEqual({ x: 34, y: 44, width: 252, height: 352 });
    expect(initialCropRect({ x: 0, y: 0, width: 300, height: 40 })).toEqual({ x: 24, y: 0, width: 252, height: 40 });
  });
});
