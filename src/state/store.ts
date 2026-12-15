import { createStore } from 'zustand/vanilla';
import { createLayer, duplicateLayer, moveLayer, moveLayerToSlide, reorderLayer, setAspect, setSlideCount, validateLayer } from '../model/document';
import { alignLayer, centerLayer, nextImportSlide, placeLayer } from '../model/placement';
import type { Alignment, Placement } from '../model/placement';
import { commitCrop } from '../model/geometry';
import type { Aspect, ImageAsset, Layer, Project, Rect } from '../model/types';
import { importImages } from '../images/import';
import type { ImportFailure } from '../images/import';
import { Autosave } from './autosave';
import type { SaveStatus } from './autosave';
import { commit, createHistory, redo, undo } from './history';
import type { History } from './history';
import type { ProjectStorage } from '../storage/projects';

export interface EditorState {
  project: Project | null; history: History<Project> | null; selectedLayerId: string | null;
  cropLayerId: string | null; cropDraft: Rect | null;
  startCrop(id: string): void; setCrop(crop: Rect): void; finishCrop(commit: boolean): void;
  reorderLayer(id: string, target: string, position: 'before' | 'after'): void; alignLayer(id: string, alignment: Alignment): void;
  activeSlide: number; zoom: number; scroll: { x: number; y: number };
  saveStatus: SaveStatus; saveError: unknown;
  openProject(project: Project, discard?: boolean): Promise<boolean>; closeProject(discard?: boolean): Promise<boolean>;
  flush(): Promise<boolean>; discardPending(): void; externalChange(key: string | null): void; dispose(): void;
  selectLayer(id: string | null): void; setActiveSlide(index: number): void; setZoom(zoom: number): void; setScroll(x: number, y: number): void;
  updateProject(update: (project: Project) => Project): void; rename(name: string): void; setBackground(color: string): void;
  setSlideCount(count: number): void; setAspect(aspect: Aspect): void; updateLayer(id: string, changes: Partial<Omit<Layer, 'id' | 'assetId'>>): void;
  deleteLayer(id: string): void; duplicateLayer(id: string): void; moveLayer(id: string, direction: 'forward' | 'backward'): void;
  moveLayerToSlide(id: string, target: number): void;
  placeLayer(id: string, mode: Placement): void; centerLayer(id: string): void;
  undo(): void; redo(): void; addAssets(assets: ImageAsset[], mode: 'smart' | 'overlay'): void;
  importFiles(files: Iterable<File>, mode: 'smart' | 'overlay'): Promise<ImportFailure[]>;
}
export function createEditorStore(storage: ProjectStorage) {
  return createStore<EditorState>((set, get) => {
    const autosave = new Autosave(storage, (saveStatus, saveError) => set({ saveStatus, saveError }));
    const detach = typeof window !== 'undefined' ? autosave.attach(window, () => get().project?.id ?? null) : () => {};
    const applyHistory = (history: History<Project>) => {
      const project = history.present;
      set(state => ({ history, project, activeSlide: Math.min(state.activeSlide, project.slideCount - 1), selectedLayerId: project.layers.some(l => l.id === state.selectedLayerId) ? state.selectedLayerId : null }));
      autosave.schedule(project);
    };
    const update = (fn: (project: Project) => Project) => {
      const history = get().history; if (!history) return;
      const next = fn(history.present); if (next === history.present) return;
      applyHistory(commit(history, { ...next, updatedAt: new Date().toISOString() }));
    };
    const changeLayer = (id: string, fn: (layer: Layer, project: Project) => Layer) => update(p => {
      const i = p.layers.findIndex(l => l.id === id); if (i < 0) return p;
      const layers = p.layers.slice(); layers[i] = fn(layers[i], p); validateLayer(layers[i]); return { ...p, layers };
    });
    return {
      startCrop: id => { const l = get().project?.layers.find(x => x.id === id); if (l) set({ selectedLayerId: id, cropLayerId: id, cropDraft: { ...(l.crop ?? { x: 0, y: 0, width: 1, height: 1 }) } }); },
      setCrop: crop => set({ cropDraft: crop }),
      finishCrop: commitIt => { const { cropLayerId: id, cropDraft: crop } = get(); if (commitIt && id && crop) { const layer = get().project?.layers.find(l => l.id === id), old = layer?.crop ?? {x:0,y:0,width:1,height:1}; if (layer && (crop.x !== old.x || crop.y !== old.y || crop.width !== old.width || crop.height !== old.height)) changeLayer(id, (item, p) => commitCrop(item, p.assets[item.assetId], crop)); } set({ cropLayerId: null, cropDraft: null }); },
      reorderLayer: (id, target, position) => update(p => reorderLayer(p, id, target, position)),
      alignLayer: (id, alignment) => changeLayer(id, (layer, p) => alignLayer(layer, p.assets[layer.assetId], p, get().activeSlide, alignment)),
      project: null, history: null, selectedLayerId: null, cropLayerId: null, cropDraft: null, activeSlide: 0, zoom: 1, scroll: { x: 0, y: 0 }, saveStatus: 'saved', saveError: null,
      openProject: async (project, discard = false) => {
        if (!discard && !await autosave.flush()) return false;
        autosave.cancel(); set({ project, history: createHistory(project), selectedLayerId: null, cropLayerId: null, cropDraft: null, activeSlide: 0, zoom: 1, scroll: { x: 0, y: 0 } }); return true;
      },
      closeProject: async (discard = false) => { if (!discard && !await autosave.flush()) return false; autosave.cancel(); set({ project: null, history: null, selectedLayerId: null, activeSlide: 0 }); return true; },
      dispose: () => { detach(); autosave.cancel(); },
      flush: () => autosave.flush(), discardPending: () => autosave.cancel(), externalChange: key => { const id = get().project?.id; if (id) autosave.markConflict(key, id); },
      selectLayer: id => set(state => state.cropLayerId ? state : ({ selectedLayerId: id && state.project?.layers.some(l => l.id === id) ? id : null })),
      setActiveSlide: index => { const p = get().project; if (p && Number.isInteger(index)) set({ activeSlide: Math.max(0, Math.min(p.slideCount - 1, index)) }); },
      setZoom: zoom => { if (Number.isFinite(zoom) && zoom > 0) set({ zoom }); }, setScroll: (x, y) => { if (Number.isFinite(x) && Number.isFinite(y)) set({ scroll: { x, y } }); },
      updateProject: update, rename: name => update(p => ({ ...p, name })), setBackground: background => { if (!/^#[0-9a-f]{6}$/i.test(background)) throw new Error('Invalid background'); update(p => ({ ...p, background })); },
      setSlideCount: count => update(p => setSlideCount(p, count)), setAspect: aspect => update(p => setAspect(p, aspect)),
      updateLayer: (id, changes) => changeLayer(id, layer => ({ ...layer, ...changes })),
      deleteLayer: id => update(p => p.layers.some(l => l.id === id) ? { ...p, layers: p.layers.filter(l => l.id !== id) } : p),
      duplicateLayer: id => { const newId = crypto.randomUUID(); update(p => duplicateLayer(p, id, newId)); if (get().project?.layers.some(l => l.id === newId)) set({ selectedLayerId: newId }); },
      moveLayer: (id, direction) => update(p => moveLayer(p, id, direction)),
      moveLayerToSlide: (id, target) => update(p => { const i = p.layers.findIndex(l => l.id === id); if (i < 0 || !Number.isFinite(target)) return p; const moved = moveLayerToSlide(p.layers[i], target, p.slideCount); if (moved === p.layers[i]) return p; const layers = p.layers.slice(); layers[i] = moved; return { ...p, layers }; }),
      placeLayer: (id, mode) => changeLayer(id, (layer, p) => placeLayer(layer, p.assets[layer.assetId], p, get().activeSlide, mode)),
      centerLayer: id => changeLayer(id, (layer, p) => centerLayer(layer, p, get().activeSlide)),
      undo: () => { const h = get().history; if (h) { const next = undo(h); if (next !== h) applyHistory(next); } },
      redo: () => { const h = get().history; if (h) { const next = redo(h); if (next !== h) applyHistory(next); } },
      addAssets: (assets, mode) => {
        if (!assets.length || !get().project) return;
        let slide = get().activeSlide, selected: string | null = null;
        update(p => {
          const layers = [...p.layers], allAssets = { ...p.assets };
          for (const asset of assets) {
            const layer = placeLayer(createLayer(asset, 0, 0, 1), asset, p, slide, mode);
            allAssets[asset.id] = asset; layers.push(layer); selected = layer.id; slide = nextImportSlide(slide, layer, p.slideCount);
          }
          return { ...p, layers, assets: allAssets };
        });
        set({ selectedLayerId: selected, activeSlide: slide });
      },
      importFiles: async (files, mode) => {
        const projectId = get().project?.id;
        const result = await importImages(files);
        if (projectId && get().project?.id === projectId) get().addAssets(result.successes.map(item => item.asset), mode);
        else if (result.successes.length) result.failures.push(...result.successes.map(item => ({ file: item.file, error: new Error('Active project changed during import') })));
        return result.failures;
      },
    };
  });
}
