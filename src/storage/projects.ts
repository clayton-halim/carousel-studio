import { exportBackup, parseEnvelope } from './backup';
import type { Project } from '../model/types';

export const PROJECT_PREFIX = 'carousel:v1:project:';
export const LAST_OPEN_KEY = 'carousel:v1:lastOpen';
export const APPROXIMATE_QUOTA_BYTES = 5 * 1024 * 1024;
export type StorageAdapter = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;
export interface ProjectSummary { id: string; name: string; updatedAt: string; createdAt: string; slideCount: number; aspect: Project['aspect'] }
export interface CorruptRecord { key: string; raw: string; error: string }
export interface Library { summaries: ProjectSummary[]; corrupt: CorruptRecord[] }
export const projectKey = (id: string) => PROJECT_PREFIX + id;
export function estimateUsage(storage: StorageAdapter, key?: string, value?: string): { current: number; projected: number; budget: number } {
  let current = 0;
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k !== null) { const v = storage.getItem(k); if (v !== null) current += (k.length + v.length) * 2; }
  }
  const old = key === undefined ? null : storage.getItem(key);
  const projected = key === undefined || value === undefined ? current : current - (old === null ? 0 : (key.length + old.length) * 2) + (key.length + value.length) * 2;
  return { current, projected, budget: APPROXIMATE_QUOTA_BYTES };
}
export class ProjectStorage {
  constructor(private readonly storage: StorageAdapter) {}
  list(): Library {
    const summaries: ProjectSummary[] = [], corrupt: CorruptRecord[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (!key?.startsWith(PROJECT_PREFIX)) continue;
      const raw = this.storage.getItem(key);
      if (raw === null) continue;
      try {
        const { project: p } = parseEnvelope(raw);
        if (projectKey(p.id) !== key) throw new Error('Project key does not match ID');
        summaries.push({ id: p.id, name: p.name, updatedAt: p.updatedAt, createdAt: p.createdAt, slideCount: p.slideCount, aspect: p.aspect });
      } catch (error) { corrupt.push({ key, raw, error: String(error) }); }
    }
    summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { summaries, corrupt };
  }
  load(id: string): Project | null {
    const raw = this.storage.getItem(projectKey(id));
    if (raw === null) return null;
    const { project } = parseEnvelope(raw);
    if (project.id !== id) throw new Error('Project key does not match ID');
    return project;
  }
  estimate(project: Project) { return estimateUsage(this.storage, projectKey(project.id), exportBackup(project)); }
  save(project: Project): void { this.storage.setItem(projectKey(project.id), exportBackup(project)); }
  delete(id: string): void { this.storage.removeItem(projectKey(id)); }
  deleteRaw(key: string): void { if (!key.startsWith(PROJECT_PREFIX)) throw new Error('Invalid project key'); this.storage.removeItem(key); }
  lastOpen(): string | null {
    const id = this.storage.getItem(LAST_OPEN_KEY);
    if (!id) return null;
    const raw = this.storage.getItem(projectKey(id));
    if (raw === null) return null;
    try { return parseEnvelope(raw).project.id === id ? id : null; } catch { return null; }
  }
  setLastOpen(id: string): void { this.storage.setItem(LAST_OPEN_KEY, id); }
}

export function duplicateProject(project: Project, id = crypto.randomUUID(), now = new Date().toISOString()): Project {
  return { ...project, id, createdAt: now, updatedAt: now };
}
