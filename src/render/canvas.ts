import { ImageCache } from '../images/cache';
import { layerGeometry } from '../model/geometry';
import { SLIDE_WIDTH, slideHeight, type Project } from '../model/types';
import { decoration } from './decoration';

export type RenderImages = Map<string, HTMLImageElement>;
export async function decodeProject(project: Project): Promise<RenderImages> {
  const cache = new ImageCache();
  const images: RenderImages = new Map();
  await Promise.all([...new Set(project.layers.map(layer => layer.assetId))].map(async id => {
    const asset = project.assets[id];
    if (!asset) throw new Error(`Missing image ${id}`);
    images.set(id, await cache.get(asset));
  }));
  return images;
}

/** Paint in strip coordinates, clipping only at the destination canvas. */
export function renderProject(canvas: HTMLCanvasElement, project: Project, images: RenderImages, slide: number | null): void {
  if (slide !== null && (!Number.isInteger(slide) || slide < 0 || slide >= project.slideCount)) throw new RangeError('Invalid slide');
  const width = slide === null ? project.slideCount * SLIDE_WIDTH : SLIDE_WIDTH;
  const height = slideHeight(project.aspect);
  canvas.width = width; canvas.height = height;
  if (canvas.width !== width || canvas.height !== height) throw new Error('Canvas allocation failed');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas allocation failed');
  try {
    ctx.fillStyle = project.background; ctx.fillRect(0, 0, width, height);
    // Some browsers silently allocate an unusable canvas at large dimensions.
    ctx.getImageData(width - 1, height - 1, 1, 1);
    for (const layer of project.layers) {
      const asset = project.assets[layer.assetId], image = images.get(layer.assetId);
      if (!asset || !image) throw new Error(`Missing image ${layer.assetId}`);
      const g = layerGeometry(layer, asset);
      ctx.save();
      try {
        ctx.translate(slide === null ? 0 : -SLIDE_WIDTH * slide, 0);
        ctx.transform(...g.matrix);
        if (g.shadow) ctx.drawImage(decoration(g.matte), g.shadow.x, g.shadow.y, g.shadow.width, g.shadow.height);
        if (layer.frameEnabled) { ctx.fillStyle = '#fff'; ctx.fillRect(g.matte.x, g.matte.y, g.matte.width, g.matte.height); }
        const c = layer.crop ?? { x: 0, y: 0, width: 1, height: 1 };
        ctx.drawImage(image, c.x * asset.width, c.y * asset.height, c.width * asset.width, c.height * asset.height, g.photo.x, g.photo.y, g.photo.width, g.photo.height);
      } finally { ctx.restore(); }
    }
  } catch (error) { throw new Error(`Unable to render canvas: ${error instanceof Error ? error.message : String(error)}`); }
}

export function encodeCanvas(canvas: HTMLCanvasElement, format: 'png' | 'jpeg'): Promise<Blob> {
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  return new Promise((resolve, reject) => {
    try { canvas.toBlob(blob => blob && blob.type === mime ? resolve(blob) : reject(new Error('Image encoding failed')), mime, .92); }
    catch (error) { reject(error); }
  });
}
