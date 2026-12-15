import { describe, expect, it } from 'vitest';
import { createLayer, createProject, duplicateLayer, moveLayer, reorderLayer, setAspect, setSlideCount, validateLayer } from '../../src/model/document';
import { commit, createHistory, redo, undo } from '../../src/state/history';
import type { ImageAsset } from '../../src/model/types';

const asset: ImageAsset = { id: 'a', filename: 'a.png', width: 100, height: 200, hasAlpha: true, mimeType: 'image/png', dataUrl: 'data:image/png;base64,AA==' };
const layer = createLayer(asset, 50, 200, 100, 'l');
describe('document', () => {
  it('defaults and enforces slide and layer limits', () => {
    const p = createProject('Test', 'p', '2026-01-01T00:00:00.000Z');
    expect(layer).toMatchObject({ frameWidth: 6, shadowEnabled: false, frameEnabled: false });
    expect([p.slideCount, p.aspect, p.background]).toEqual([1, '4:5', '#FFFFFF']);
    expect(setSlideCount(p, 20).slideCount).toBe(20);
    for (const n of [0, 21, 1.5, NaN]) expect(() => setSlideCount(p, n)).toThrow();
    for (const changes of [{ width: 0 }, { cx: Infinity }, { frameWidth: 121 }]) expect(() => validateLayer({ ...layer, ...changes })).toThrow();
  });
  it('shifts vertical centers on aspect change without mutating the snapshot', () => {
    const p = { ...createProject('Test', 'p'), layers: [layer] };
    const square = setAspect(p, '1:1');
    expect(square.layers[0].cy).toBe(65);
    expect(setAspect(square, '4:5').layers[0].cy).toBe(200);
    expect(p.layers[0].cy).toBe(200);
  });
  it('duplicates with a shared asset and reorders adjacent layers', () => {
    const p = { ...createProject('Test', 'p'), layers: [layer], assets: { a: asset } };
    const copy = duplicateLayer(p, 'l', 'copy');
    expect(copy.layers[1]).toMatchObject({ id: 'copy', assetId: 'a', cx: 74, cy: 224 });
    expect(copy.assets).toBe(p.assets);
    expect(moveLayer(copy, 'l', 'forward').layers.map(l => l.id)).toEqual(['copy', 'l']);
    expect(moveLayer(copy, 'l', 'backward')).toBe(copy);
  });
  it('undoes and redoes snapshots, invalidates redo and caps history', () => {
    let history = createHistory(0);
    history = commit(commit(history, 1), 2);
    expect(redo(undo(history)).present).toBe(2);
    expect(commit(undo(history), 3).future).toEqual([]);
    for (let i = 3; i < 60; i++) history = commit(history, i);
    expect(history.past).toHaveLength(50);
  });
});

it('reorders in top-first display order and avoids no-op history', () => {
 const p = {...createProject('Test','p'), layers: [layer,{...layer,id:'b'},{...layer,id:'c'}]};
 const result = reorderLayer(p,'l','c','before');
 expect(result.layers.map(l=>l.id)).toEqual(['b','c','l']);
 expect(reorderLayer(result,'l','c','before')).toBe(result);
 expect(undo(commit(createHistory(p), result)).present).toBe(p);
});
