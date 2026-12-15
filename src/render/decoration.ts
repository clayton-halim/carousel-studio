import type { Rect } from '../model/types';
const cache = new Map<string, HTMLCanvasElement>();
/** Shared local-space shadow/matte surface. Its destination is the matte plus 64px bleed. */
export function decoration(matte: Rect): HTMLCanvasElement {
  const key = `${matte.width}:${matte.height}`;
  const existing = cache.get(key); if (existing) return existing;
  const w = matte.width + 128, h = matte.height + 128;
  const scale = Math.min(1, 4096 / w, 4096 / h, Math.sqrt(8_000_000 / (w * h)));
  const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.ceil(w * scale)); canvas.height = Math.max(1, Math.ceil(h * scale));
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Canvas unavailable');
  ctx.scale(scale, scale); ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 10; ctx.fillStyle = '#fff'; ctx.fillRect(64, 64, matte.width, matte.height); ctx.shadowColor = 'transparent';
  cache.set(key, canvas); if (cache.size > 50) cache.delete(cache.keys().next().value!); return canvas;
}
