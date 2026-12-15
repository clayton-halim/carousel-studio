import { validateLayer } from '../model/document';
import type { ImageAsset, Project } from '../model/types';

export interface ProjectEnvelope { schemaVersion: 1; project: Project }
export type ImageDecoder = (asset: ImageAsset) => Promise<{ width: number; height: number }>;
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const validId = (value: unknown): value is string => typeof value === 'string' && idPattern.test(value);
const validDate = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;


/** Manual scan: a grouped-repetition regex overflows the stack on multi-MB data URLs. */
function validDataUrl(value: unknown, mimeType: unknown): boolean {
  if (typeof value !== 'string' || typeof mimeType !== 'string') return false;
  const prefix = `data:${mimeType};base64,`;
  if (!value.startsWith(prefix)) return false;
  const payload = value.slice(prefix.length);
  if (!payload.length || payload.length % 4 !== 0) return false;
  let padding = 0;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    if (c === 61) { padding++; if (padding > 2) return false; continue; }
    if (padding) return false;
    const ok = (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 43 || c === 47;
    if (!ok) return false;
  }
  return true;
}

/** Validate the entire persisted structure before it enters the document model. */
export function parseEnvelope(input: string | unknown): ProjectEnvelope {
  const value: unknown = typeof input === 'string' ? JSON.parse(input) : input;
  if (!object(value) || value.schemaVersion !== 1 || !object(value.project)) throw new Error('Unsupported or invalid project envelope');
  const p = value.project;
  if (!validId(p.id) || typeof p.name !== 'string' || !validDate(p.createdAt) || !validDate(p.updatedAt) || (p.aspect !== '4:5' && p.aspect !== '1:1') || !Number.isInteger(p.slideCount) || (p.slideCount as number) < 1 || (p.slideCount as number) > 20 || typeof p.background !== 'string' || !/^#[0-9a-f]{6}$/i.test(p.background) || !Array.isArray(p.layers) || !object(p.assets)) throw new Error('Invalid project');
  for (const [id, item] of Object.entries(p.assets)) {
    if (!object(item) || !validId(id) || item.id !== id || typeof item.filename !== 'string' || !Number.isSafeInteger(item.width) || (item.width as number) <= 0 || !Number.isSafeInteger(item.height) || (item.height as number) <= 0 || typeof item.hasAlpha !== 'boolean' || !['image/jpeg', 'image/png', 'image/webp'].includes(item.mimeType as string) || !validDataUrl(item.dataUrl, item.mimeType)) throw new Error('Invalid image asset');
    if (item.mimeType === 'image/jpeg' && item.hasAlpha) throw new Error('JPEG cannot have alpha');
  }
  const ids = new Set<string>();
  for (const item of p.layers) {
    if (!object(item) || !validId(item.id) || ids.has(item.id) || !validId(item.assetId) || !(item.assetId in p.assets) || typeof item.frameEnabled !== 'boolean' || typeof item.shadowEnabled !== 'boolean') throw new Error('Invalid layer or missing asset');
    ids.add(item.id);
    if (![item.cx, item.cy, item.width, item.rotation, item.frameWidth].every(v => typeof v === 'number')) throw new Error('Invalid layer geometry');
    validateLayer(item as unknown as Project['layers'][number]);
  }
  return value as unknown as ProjectEnvelope;
}

export function referencedProject(project: Project): Project {
  const ids = new Set(project.layers.map(layer => layer.assetId));
  return { ...project, assets: Object.fromEntries(Object.entries(project.assets).filter(([id]) => ids.has(id))) };
}
export function exportBackup(project: Project): string {
  return JSON.stringify({ schemaVersion: 1, project: referencedProject(project) } satisfies ProjectEnvelope);
}
export const decodeAsset: ImageDecoder = asset => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
  image.onerror = () => reject(new Error(`Cannot decode ${asset.filename}`));
  image.src = asset.dataUrl;
});
export async function importBackup(input: string, decoder: ImageDecoder = decodeAsset, id = crypto.randomUUID(), now = new Date().toISOString()): Promise<Project> {
  const { project } = parseEnvelope(input);
  for (const asset of Object.values(project.assets)) {
    const dimensions = await decoder(asset);
    if (dimensions.width !== asset.width || dimensions.height !== asset.height) throw new Error(`Image dimensions do not match: ${asset.filename}`);
  }
  return { ...project, id, createdAt: now, updatedAt: now };
}
