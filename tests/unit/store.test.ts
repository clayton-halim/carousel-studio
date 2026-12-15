import { describe, expect, it, vi } from 'vitest';
import { importImages } from '../../src/images/import';
import { createProject } from '../../src/model/document';
import type { ImageAsset } from '../../src/model/types';
import { createEditorStore } from '../../src/state/store';
import { ProjectStorage } from '../../src/storage/projects';

const asset = (id: string, width: number, height: number): ImageAsset => ({ id, filename: id, width, height, hasAlpha: false, mimeType: 'image/jpeg', dataUrl: 'data:image/jpeg;base64,AA==' });
describe('import and store', () => {
  it('imports sequentially and reports individual failures in order', async () => {
    const files = [{ name: 'one' }, { name: 'bad' }, { name: 'two' }] as File[];
    const seen: string[] = [];
    const result = await importImages(files, async file => {
      seen.push(file.name); if (file.name === 'bad') throw new Error('bad image');
      return asset(file.name, 10, 10);
    });
    expect(seen).toEqual(['one', 'bad', 'two']);
    expect(result.successes.map(item => item.file.name)).toEqual(['one', 'two']);
    expect(result.failures.map(item => item.file.name)).toEqual(['bad']);
  });
  it('places batches, undoes edits and blocks switching after save failure', async () => {
    vi.useFakeTimers();
    try {
      const storage = new ProjectStorage({ length: 0, key: () => null, getItem: () => null, setItem: () => {}, removeItem: () => {} }, { get: async () => undefined, all: async () => [], put: async () => { throw new Error('full'); }, delete: async () => {} });
      const store = createEditorStore(storage), p = { ...createProject(), slideCount: 4 };
      await store.getState().openProject(p);
      store.getState().addAssets([asset('a', 400, 200), asset('b', 100, 200)], 'smart');
      expect(store.getState().project?.layers.map(l => [l.cx, l.width])).toEqual([[1350, 2700], [3780, 675]]);
      store.getState().undo(); expect(store.getState().project?.layers).toHaveLength(0);
      store.getState().redo(); expect(store.getState().project?.layers).toHaveLength(2);
      expect(await store.getState().openProject(createProject())).toBe(false);
      expect(store.getState().saveStatus).toBe('error');
      expect(await store.getState().openProject(createProject(), true)).toBe(true);
      store.getState().dispose();
    } finally { vi.useRealTimers(); }
  });
});

it('moves a layer without changing z-order and undoes it in one step', async () => {
  const storage = new ProjectStorage({ length: 0, key: () => null, getItem: () => null, setItem: () => {}, removeItem: () => {} }, { get: async () => undefined, all: async () => [], put: async () => {}, delete: async () => {} });
  const store = createEditorStore(storage);
  await store.getState().openProject({ ...createProject(), slideCount: 3 });
  store.getState().addAssets([asset('a', 100, 200), asset('b', 100, 200)], 'overlay');
  const before = store.getState().project!.layers;
  store.getState().moveLayerToSlide(before[0].id, 2);
  const after = store.getState().project!.layers;
  expect(after.map(l => l.id)).toEqual(before.map(l => l.id));
  expect(after[0].cx).toBe(before[0].cx + 2160);
  store.getState().undo();
  expect(store.getState().project!.layers).toEqual(before);
  store.getState().dispose();
});
