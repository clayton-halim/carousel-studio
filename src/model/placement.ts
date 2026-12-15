import { layerGeometry } from './geometry';
import { SLIDE_WIDTH, slideHeight } from './types';
import type { ImageAsset, Layer, Project } from './types';

export type Placement = 'fit' | 'fill' | 'span' | 'smart' | 'overlay';
export function placeLayer(layer: Layer, asset: ImageAsset, project: Pick<Project, 'aspect' | 'slideCount'>, slide: number, mode: Placement): Layer {
  if (!Number.isInteger(slide) || slide < 0 || slide >= project.slideCount || !(asset.width > 0 && asset.height > 0)) throw new RangeError('Invalid slide or asset');
  const height = slideHeight(project.aspect);
  const crop = layer.crop ?? { x: 0, y: 0, width: 1, height: 1 };
  const aw = asset.width * crop.width, ah = asset.height * crop.height;
  const fit = Math.min(SLIDE_WIDTH / aw, height / ah);
  const fill = Math.max(SLIDE_WIDTH / aw, height / ah);
  const span = mode === 'span' || (mode === 'smart' && aw > ah);
  const scale = span ? height / ah : mode === 'fill' ? fill : mode === 'overlay' ? fit * 0.6 : fit;
  const width = aw * scale;
  return { ...layer, width, cx: slide * SLIDE_WIDTH + (span ? width / 2 : SLIDE_WIDTH / 2), cy: height / 2, rotation: 0 };
}
export function centerLayer(layer: Layer, project: Pick<Project, 'aspect' | 'slideCount'>, slide: number): Layer {
  if (!Number.isInteger(slide) || slide < 0 || slide >= project.slideCount) throw new RangeError('Invalid slide');
  return { ...layer, cx: slide * SLIDE_WIDTH + SLIDE_WIDTH / 2, cy: slideHeight(project.aspect) / 2 };
}
export function nextImportSlide(slide: number, layer: Layer, slideCount: number): number {
  return Math.min(slideCount - 1, slide + Math.max(1, Math.ceil(layer.width / SLIDE_WIDTH)));
}

export type Alignment = 'left' | 'centerH' | 'right' | 'top' | 'middleV' | 'bottom';
export function alignLayer(layer: Layer, asset: ImageAsset, project: Pick<Project, 'aspect' | 'slideCount'>, slide: number, alignment: Alignment): Layer {
  if (!Number.isInteger(slide) || slide < 0 || slide >= project.slideCount) throw new RangeError('Invalid slide');
  const b = layerGeometry(layer, asset).bounds, left = slide * SLIDE_WIDTH, h = slideHeight(project.aspect);
  const dx = alignment === 'left' ? left - b.x : alignment === 'centerH' ? left + SLIDE_WIDTH / 2 - (b.x + b.width / 2) : alignment === 'right' ? left + SLIDE_WIDTH - b.x - b.width : 0;
  const dy = alignment === 'top' ? -b.y : alignment === 'middleV' ? h / 2 - (b.y + b.height / 2) : alignment === 'bottom' ? h - b.y - b.height : 0;
  return { ...layer, cx: layer.cx + dx, cy: layer.cy + dy };
}
