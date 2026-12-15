import { layerGeometry, transformPoint } from './geometry';
import { SLIDE_WIDTH, slideHeight } from './types';
import type { ImageAsset, Layer, Point, Project } from './types';

export type Corner = { x: -1 | 1; y: -1 | 1 };
export function clientToStrip(client: Point, rect: Pick<DOMRect, 'left' | 'top'>, zoom: number): Point {
  if (!(zoom > 0 && Number.isFinite(zoom))) throw new RangeError('Invalid zoom');
  return { x: (client.x - rect.left) / zoom, y: (client.y - rect.top) / zoom };
}
export function resizeLayer(layer: Layer, asset: ImageAsset, corner: Corner, pointer: Point, minimumWidth = 1): Layer {
  const geometry = layerGeometry(layer, asset);
  const ratio = geometry.photo.height / geometry.photo.width;
  const fixed = transformPoint(geometry.matrix, { x: -corner.x * layer.width / 2, y: -corner.y * layer.width * ratio / 2 });
  const angle = layer.rotation * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  const dx = pointer.x - fixed.x, dy = pointer.y - fixed.y;
  const localX = cos * dx + sin * dy, localY = -sin * dx + cos * dy;
  const width = Math.max(minimumWidth, (localX * corner.x + localY * corner.y * ratio) / (1 + ratio * ratio));
  const halfX = corner.x * width / 2, halfY = corner.y * width * ratio / 2;
  return { ...layer, width, cx: fixed.x + cos * halfX - sin * halfY, cy: fixed.y + sin * halfX + cos * halfY };
}
export function rotateLayer(layer: Layer, start: Point, current: Point): Layer {
  const angle = (point: Point) => Math.atan2(point.y - layer.cy, point.x - layer.cx);
  let delta = angle(current) - angle(start);
  delta = Math.atan2(Math.sin(delta), Math.cos(delta));
  return { ...layer, rotation: layer.rotation + delta * 180 / Math.PI };
}
export function snapLayer(layer: Layer, asset: ImageAsset, project: Pick<Project, 'aspect' | 'slideCount'>, zoom: number): { layer: Layer; guides: { x?: number; y?: number } } {
  if (!(zoom > 0 && Number.isFinite(zoom))) throw new RangeError('Invalid zoom');
  const b = layerGeometry(layer, asset).bounds;
  const xSources = [b.x, layer.cx, b.x + b.width], ySources = [b.y, layer.cy, b.y + b.height];
  const xTargets = Array.from({ length: project.slideCount * 2 + 1 }, (_, i) => i * SLIDE_WIDTH / 2);
  const h = slideHeight(project.aspect), yTargets = [0, h / 2, h];
  const nearest = (sources: number[], targets: number[]) => {
    let best: { delta: number; guide: number } | undefined;
    for (const source of sources) for (const target of targets) {
      const delta = target - source;
      if (Math.abs(delta) <= 6 / zoom && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, guide: target };
    }
    return best;
  };
  const x = nearest(xSources, xTargets), y = nearest(ySources, yTargets);
  return { layer: { ...layer, cx: layer.cx + (x?.delta ?? 0), cy: layer.cy + (y?.delta ?? 0) }, guides: { ...(x && { x: x.guide }), ...(y && { y: y.guide }) } };
}
