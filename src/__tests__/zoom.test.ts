import { NO_ZOOM, clampZoom, fitPhoto, swipeTarget, toggleZoom, zoomAt, MAX_SCALE } from '@/lib/zoom';

const box = { width: 400, height: 800 };

describe('fitting a photo', () => {
  it('fits a landscape photo to the width', () => {
    expect(fitPhoto({ width: 2000, height: 1000 }, box)).toEqual({ base: 1, size: { width: 400, height: 200 } });
  });
  it('turned sideways, a landscape receipt grows to fill the height', () => {
    const { base, size } = fitPhoto({ width: 2000, height: 1000 }, box, 90);
    expect(size).toEqual({ width: 400, height: 800 });
    expect(base).toBe(2);
  });
  it('uses the whole viewer while the size is unknown', () => {
    expect(fitPhoto(undefined, box)).toEqual({ base: 1, size: box });
  });
});

describe('zooming', () => {
  const seen = { width: 400, height: 200 };
  it('keeps the point under the fingers in place', () => {
    const zoom = zoomAt(NO_ZOOM, 2, { x: 100, y: 0 });
    expect(zoom).toMatchObject({ scale: 2, x: -100 });
    // The photo point that was at x=100 is still at 100: (100 - x) / scale = 100 at zoom 1
    expect((100 - zoom.x) / zoom.scale).toBe(100);
  });
  it('never shows empty space where there is more photo, and never zooms out past the whole photo', () => {
    expect(clampZoom({ scale: 2, x: 500, y: 500 }, seen, box)).toEqual({ scale: 2, x: 200, y: 0 });
    expect(clampZoom({ scale: 0.5, x: 30, y: 30 }, seen, box)).toEqual({ scale: 1, x: 0, y: 0 });
    expect(clampZoom({ scale: 20, x: 0, y: 0 }, seen, box).scale).toBe(MAX_SCALE);
  });
  it('a double tap zooms in where tapped, and a second one shows the whole photo again', () => {
    const zoomed = toggleZoom(NO_ZOOM, { x: 150, y: 50 }, seen, box);
    expect(zoomed.scale).toBe(2.5);
    expect(zoomed.x).toBeLessThan(0);
    expect(toggleZoom(zoomed, { x: 0, y: 0 }, seen, box)).toEqual(NO_ZOOM);
  });
});

describe('swiping between photos', () => {
  it('in Hebrew the next photo comes with a swipe to the right', () => {
    expect(swipeTarget(0, 3, 120, 0, 400, true)).toBe(1);
    expect(swipeTarget(1, 3, -120, 0, 400, true)).toBe(0);
    expect(swipeTarget(0, 3, -120, 0, 400, false)).toBe(1);
  });
  it('a short slow drag stays, a quick flick moves on, and there is nothing past the ends', () => {
    expect(swipeTarget(0, 3, 30, 0.1, 400, true)).toBeNull();
    expect(swipeTarget(0, 3, 30, 0.9, 400, true)).toBe(1);
    expect(swipeTarget(2, 3, 200, 0, 400, true)).toBeNull();
    expect(swipeTarget(0, 3, -200, 0, 400, true)).toBeNull();
  });
});
