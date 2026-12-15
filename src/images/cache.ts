import type { ImageAsset } from '../model/types';

/** Disposable decoded-image cache, keyed by encoded content as well as asset ID. */
export class ImageCache {
  private entries = new Map<string, { dataUrl: string; image: Promise<HTMLImageElement> }>();
  get(asset: ImageAsset): Promise<HTMLImageElement> {
    const cached = this.entries.get(asset.id);
    if (cached?.dataUrl === asset.dataUrl) return cached.image;
    const image = new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error(`Cannot decode ${asset.filename}`));
      element.src = asset.dataUrl;
    });
    this.entries.set(asset.id, { dataUrl: asset.dataUrl, image });
    void image.catch(() => { if (this.entries.get(asset.id)?.image === image) this.entries.delete(asset.id); });
    return image;
  }
  retain(ids: Iterable<string>): void { const keep = new Set(ids); for (const id of this.entries.keys()) if (!keep.has(id)) this.entries.delete(id); }
  clear(): void { this.entries.clear(); }
}
