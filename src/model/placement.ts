import { SLIDE_WIDTH, slideHeight } from './types';
import type { ImageAsset, Layer, Project } from './types';

export type Placement = 'fit' | 'fill' | 'span' | 'smart' | 'overlay';
export function placeLayer(layer: Layer, asset: ImageAsset, project: Pick<Project, 'aspect' | 'slideCount'>, slide: number, mode: Placement): Layer {
  if (!Number.isInteger(slide) || slide < 0 || slide >= project.slideCount || !(asset.width > 0 && asset.height > 0)) throw new RangeError('Invalid slide or asset');
  const height = slideHeight(project.aspect);
  const fit = Math.min(SLIDE_WIDTH / asset.width, height / asset.height);
  const fill = Math.max(SLIDE_WIDTH / asset.width, height / asset.height);
  const span = mode === 'span' || (mode === 'smart' && asset.width > asset.height);
  const scale = span ? height / asset.height : mode === 'fill' ? fill : mode === 'overlay' ? fit * 0.6 : fit;
  const width = asset.width * scale;
  return { ...layer, width, cx: slide * SLIDE_WIDTH + (span ? width / 2 : SLIDE_WIDTH / 2), cy: height / 2, rotation: 0 };
}
export function centerLayer(layer: Layer, project: Pick<Project, 'aspect' | 'slideCount'>, slide: number): Layer {
  if (!Number.isInteger(slide) || slide < 0 || slide >= project.slideCount) throw new RangeError('Invalid slide');
  return { ...layer, cx: slide * SLIDE_WIDTH + SLIDE_WIDTH / 2, cy: slideHeight(project.aspect) / 2 };
}
export function nextImportSlide(slide: number, layer: Layer, slideCount: number): number {
  return Math.min(slideCount - 1, slide + Math.max(1, Math.ceil(layer.width / SLIDE_WIDTH)));
}
