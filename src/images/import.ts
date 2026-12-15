import type { ImageAsset } from '../model/types';

export interface ImportSuccess { file: File; asset: ImageAsset }
export interface ImportFailure { file: File; error: unknown }
export interface ImportBatch { successes: ImportSuccess[]; failures: ImportFailure[] }

export function isHeic(file: Pick<File, 'name' | 'type'>): boolean {
  return ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'].includes(file.type.toLowerCase()) || /\.(heic|heif)$/i.test(file.name);
}

/** Decode with EXIF orientation once, then store the resized, encoded pixels. */
export async function importImage(file: File, maxEdge = 2560): Promise<ImageAsset> {
  if (!Number.isFinite(maxEdge) || maxEdge <= 0) throw new RangeError('Invalid maximum image size');
  let source: Blob = file;
  if (isHeic(file)) {
    try { const { heicTo } = await import('heic-to'); source = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.92 }); }
    catch (error) { throw new Error(`HEIC conversion failed: ${error instanceof Error ? error.message : String(error)}`); }
  } else if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Unsupported image type');
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  const canvas = document.createElement('canvas');
  try {
    if (!bitmap.width || !bitmap.height) throw new Error('Image has no dimensions');
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas is unavailable');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let hasAlpha = false;
    // Bound each readback even for very wide images, and inspect every pixel.
    const stripHeight = Math.max(1, Math.floor(1048576 / canvas.width));
    for (let y = 0; y < canvas.height && !hasAlpha; y += stripHeight) {
      const data = ctx.getImageData(0, y, canvas.width, Math.min(stripHeight, canvas.height - y)).data;
      for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) { hasAlpha = true; break; }
    }
    const mimeType = hasAlpha ? 'image/png' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, 0.86);
    if (!dataUrl.startsWith(`data:${mimeType};base64,`)) throw new Error('Image encoding failed');
    return { id: crypto.randomUUID(), filename: file.name, width: canvas.width, height: canvas.height, hasAlpha, mimeType, dataUrl };
  } finally { bitmap.close(); canvas.width = 0; canvas.height = 0; }
}
export async function importImages(files: Iterable<File>, importer: (file: File) => Promise<ImageAsset> = importImage): Promise<ImportBatch> {
  const successes: ImportSuccess[] = [], failures: ImportFailure[] = [];
  for (const file of files) {
    try { successes.push({ file, asset: await importer(file) }); }
    catch (error) { failures.push({ file, error }); }
  }
  return { successes, failures };
}
