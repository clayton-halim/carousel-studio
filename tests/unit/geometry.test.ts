import { describe, expect, it } from 'vitest';
import { commitCrop, layerGeometry, transformPoint } from '../../src/model/geometry';
import { alignLayer, centerLayer, nextImportSlide, placeLayer } from '../../src/model/placement';
import { resizeLayer } from '../../src/model/gestures';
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

it('uses cropped dimensions for photo, matte, placement and resize', () => {
 const cropped = { ...layer, crop: { x: .25, y: .1, width: .5, height: .6 } };
 const g = layerGeometry(cropped, asset);
 expect(g.photo.height).toBeCloseTo(120); expect(g.matte.height).toBeCloseTo(168);
 expect(placeLayer(cropped, asset, {aspect:'4:5',slideCount:1}, 0, 'fit').width).toBeCloseTo(1080);
 const resized = resizeLayer(cropped, asset, {x:1,y:1}, transformPoint(g.matrix, {x:300,y:180}));
 expect(layerGeometry(resized, asset).photo.height / resized.width).toBeCloseTo(.6);
});
it('keeps image points stationary when changing crop at a rotation', () => {
 const before = { ...layer, rotation: 37, crop: { x: .2, y: .1, width: .6, height: .7 } };
 const after = commitCrop(before, asset, { x: .3, y: .25, width: .4, height: .5 });
 const imagePoint = (l: Layer, x: number, y: number) => { const c = l.crop!; const g = layerGeometry(l, asset); return transformPoint(g.matrix, { x: (x-c.x-c.width/2)*l.width/c.width, y: (y-c.y-c.height/2)*l.width/c.width*asset.height/asset.width }); };
 const a = imagePoint(before,.4,.4), b = imagePoint(after,.4,.4); expect(a.x).toBeCloseTo(b.x); expect(a.y).toBeCloseTo(b.y);
});
it('aligns rotated matte bounds with the active slide', () => {
 const rotated = {...layer, rotation: 37}; const p = {aspect:'4:5' as const, slideCount:3};
 for (const [a, edge, target] of [['left','x',1080],['centerH','cx',1620],['right','right',2160],['top','y',0],['middleV','cy',675],['bottom','bottom',1350]] as const) {
  const b = layerGeometry(alignLayer(rotated,asset,p,1,a),asset).bounds;
  const actual = edge === 'x' ? b.x : edge === 'y' ? b.y : edge === 'right' ? b.x+b.width : edge === 'bottom' ? b.y+b.height : edge === 'cx' ? b.x+b.width/2 : b.y+b.height/2;
  expect(actual).toBeCloseTo(target);
 }
});
