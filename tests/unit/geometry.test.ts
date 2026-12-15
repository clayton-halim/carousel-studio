import { describe, expect, it } from 'vitest';
import { layerGeometry, transformPoint } from '../../src/model/geometry';
import { centerLayer, nextImportSlide, placeLayer } from '../../src/model/placement';
import type { ImageAsset, Layer } from '../../src/model/types';
const asset: ImageAsset = { id: 'a', filename: 'a', width: 400, height: 200, hasAlpha: false, mimeType: 'image/jpeg', dataUrl: 'data:image/jpeg;base64,AA==' };
const layer: Layer = { id: 'l', assetId: 'a', cx: 50.5, cy: 60.25, width: 200, rotation: 0, frameEnabled: true, shadowEnabled: true, frameWidth: 24 };
describe('geometry and placement', () => {
  it.each([0, 90, 37.5])('round trips at %s degrees', rotation => {
    const g = layerGeometry({ ...layer, rotation }, asset);
    const result = transformPoint(g.inverse, transformPoint(g.matrix, { x: 10.25, y: -35.5 }));
    expect(result.x).toBeCloseTo(10.25); expect(result.y).toBeCloseTo(-35.5);
    if (rotation === 90) { expect(g.bounds.width).toBeCloseTo(148); expect(g.bounds.height).toBeCloseTo(248); }
  });
  it('includes matte and shadow bleed only when framed', () => {
    const g = layerGeometry(layer, asset);
    expect(g.photo).toEqual({ x: -100, y: -50, width: 200, height: 100 });
    expect(g.matte).toEqual({ x: -124, y: -74, width: 248, height: 148 });
    expect(g.shadow).toEqual({ x: -188, y: -138, width: 376, height: 276 });
    expect(layerGeometry({ ...layer, frameEnabled: false }, asset).shadow).toBeNull();
    expect(layerGeometry({ ...layer, shadowEnabled: false }, asset).shadow).toBeNull();
  });
  it.each([['4:5', 1350], ['1:1', 1080]] as const)('places for %s', (aspect, height) => {
    const p = { aspect, slideCount: 5 };
    const span = placeLayer(layer, asset, p, 1, 'smart');
    expect(span.width).toBe(height * 2); expect(span.cx - span.width / 2).toBe(1080);
    const fit = placeLayer(layer, asset, p, 1, 'fit');
    expect(fit.width).toBe(1080); expect(fit.cx).toBe(1620);
    expect(placeLayer(layer, asset, p, 1, 'overlay').width).toBe(648);
    expect(placeLayer(layer, asset, p, 1, 'fill').width).toBe(height * 2);
    expect(centerLayer(layer, p, 1)).toMatchObject({ cx: 1620, cy: height / 2, width: 200, rotation: 0 });
    expect(nextImportSlide(1, span, 5)).toBe(aspect === '4:5' ? 4 : 3);
  });
});
