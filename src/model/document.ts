import { SLIDE_WIDTH, slideHeight } from './types';
import { layerGeometry } from './geometry';
import type { Aspect, ImageAsset, Layer, Project } from './types';

export function createProject(name = 'Untitled project', id: string = crypto.randomUUID(), now = new Date().toISOString()): Project {
  return { id, name, createdAt: now, updatedAt: now, aspect: '4:5', slideCount: 1, background: '#FFFFFF', layers: [], assets: {} };
}
export function createLayer(asset: ImageAsset, cx: number, cy: number, width: number, id: string = crypto.randomUUID()): Layer {
  const layer: Layer = { id, assetId: asset.id, cx, cy, width, rotation: 0, frameEnabled: false, shadowEnabled: false, frameWidth: 6 };
  validateLayer(layer);
  return layer;
}
export function validateLayer(layer: Layer): void {
  if (layer.crop !== undefined) {
    const c = layer.crop;
    if (!c || typeof c !== 'object' || ![c.x, c.y, c.width, c.height].every(v => typeof v === 'number' && Number.isFinite(v)) || c.x < 0 || c.y < 0 || c.width <= 0 || c.height <= 0 || c.x + c.width > 1 || c.y + c.height > 1) throw new RangeError('Invalid crop');
  }
  if (![layer.cx, layer.cy, layer.width, layer.rotation, layer.frameWidth].every(Number.isFinite) || layer.width <= 0 || layer.frameWidth < 0 || layer.frameWidth > 120) throw new RangeError('Invalid layer geometry');
}
export function setSlideCount(project: Project, count: number): Project {
  if (!Number.isInteger(count) || count < 1 || count > 20) throw new RangeError('Slide count must be an integer from 1 to 20');
  return { ...project, slideCount: count };
}
export function setAspect(project: Project, aspect: Aspect): Project {
  const dy = (slideHeight(aspect) - slideHeight(project.aspect)) / 2;
  return { ...project, aspect, layers: project.layers.map(layer => ({ ...layer, cy: layer.cy + dy })) };
}
export function duplicateLayer(project: Project, id: string, newId: string = crypto.randomUUID()): Project {
  const index = project.layers.findIndex(layer => layer.id === id);
  if (index < 0) return project;
  const layer = project.layers[index];
  const layers = project.layers.slice();
  layers.splice(index + 1, 0, { ...layer, id: newId, cx: layer.cx + 24, cy: layer.cy + 24 });
  return { ...project, layers };
}
export function moveLayer(project: Project, id: string, direction: 'forward' | 'backward'): Project {
  const index = project.layers.findIndex(layer => layer.id === id);
  const target = index + (direction === 'forward' ? 1 : -1);
  if (index < 0 || target < 0 || target >= project.layers.length) return project;
  const layers = project.layers.slice();
  [layers[index], layers[target]] = [layers[target], layers[index]];
  return { ...project, layers };
}

/** Insert a layer before or after a target in top-first display order. */
export function reorderLayer(project: Project, id: string, targetId: string, position: 'before' | 'after'): Project {
  if (id === targetId || !project.layers.some(l => l.id === id) || !project.layers.some(l => l.id === targetId)) return project;
  const layers = [...project.layers].reverse();
  const [item] = layers.splice(layers.findIndex(l => l.id === id), 1);
  layers.splice(layers.findIndex(l => l.id === targetId) + (position === 'after' ? 1 : 0), 0, item);
  layers.reverse();
  return layers.every((l, i) => l === project.layers[i]) ? project : { ...project, layers };
}

/** Slide containing the layer center, limited to the available slides. */
export function slideIndexForLayer(layer: Layer, slideCount: number): number {
  return Math.max(0, Math.min(slideCount - 1, Math.floor(layer.cx / SLIDE_WIDTH)));
}
/** Inclusive slide indices touched by the rotated matte, excluding shadows. */
export function layerSlideSpan(layer: Layer, asset: ImageAsset, slideCount: number): [number, number] {
  const rect = layerGeometry(layer, asset).bounds;
  const index = (x: number) => Math.max(0, Math.min(slideCount - 1, Math.floor(x / SLIDE_WIDTH)));
  return [index(rect.x), index(Math.max(rect.x, rect.x + rect.width - 1e-9))];
}
export function moveLayerToSlide(layer: Layer, target: number, slideCount: number): Layer {
  const current = slideIndexForLayer(layer, slideCount);
  const destination = Math.max(0, Math.min(slideCount - 1, Math.floor(target)));
  return current === destination ? layer : { ...layer, cx: layer.cx + (destination - current) * SLIDE_WIDTH };
}
