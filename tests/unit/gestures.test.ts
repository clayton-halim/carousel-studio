import { describe, expect, it } from 'vitest';
import { clientToStrip, resizeLayer, rotateLayer, snapLayer } from '../../src/model/gestures';
import { layerGeometry, transformPoint } from '../../src/model/geometry';
import type { ImageAsset, Layer } from '../../src/model/types';
const asset: ImageAsset = { id: 'a', filename: 'a', width: 200, height: 100, hasAlpha: false, mimeType: 'image/jpeg', dataUrl: 'data:image/jpeg;base64,AA==' };
const layer: Layer = { id: 'l', assetId: 'a', cx: 300, cy: 300, width: 200, rotation: 37, frameEnabled: false, shadowEnabled: false, frameWidth: 24 };
describe('gestures', () => {
  it('keeps the opposite rotated corner fixed, including crossed handles', () => {
    const fixed = transformPoint(layerGeometry(layer, asset).matrix, { x: -100, y: -50 });
    for (const pointer of [{ x: 700, y: 500 }, fixed]) {
      const resized = resizeLayer(layer, asset, { x: 1, y: 1 }, pointer);
      const actual = transformPoint(layerGeometry(resized, asset).matrix, { x: -resized.width / 2, y: -resized.width / 4 });
      expect(actual.x).toBeCloseTo(fixed.x); expect(actual.y).toBeCloseTo(fixed.y);
      expect(resized.width).toBeGreaterThanOrEqual(1);
    }
  });
  it('rotates by the pointer angle change across the angle boundary', () => {
    const l = { ...layer, cx: 0, cy: 0, rotation: 0 };
    expect(rotateLayer(l, { x: -1, y: 0.01 }, { x: -1, y: -0.01 }).rotation).toBeCloseTo(1.1459, 3);
  });
  it('uses screen pixel thresholds for matte bounds and returns winning guides', () => {
    const p = { aspect: '4:5' as const, slideCount: 2 };
    const l = { ...layer, cx: 105, cy: 300, rotation: 0 };
    expect(snapLayer(l, asset, p, 1).guides.x).toBe(0);
    expect(snapLayer(l, asset, p, 2).guides.x).toBeUndefined();
    const framed = { ...l, cx: 129, frameEnabled: true };
    expect(snapLayer(framed, asset, p, 1).layer.cx).toBe(124);
  });
  it('uses the already scrolled strip origin', () => {
    expect(clientToStrip({ x: 150, y: 90 }, { left: -50, top: 10 }, 2)).toEqual({ x: 100, y: 40 });
  });
});
