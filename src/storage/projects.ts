import { exportBackup, parseEnvelope } from './backup';
import type { Project } from '../model/types';

export const PROJECT_PREFIX = 'carousel:v1:project:';
export const LAST_OPEN_KEY = 'carousel:v1:lastOpen';
export const PING_KEY = 'carousel:v1:change';
export type StorageAdapter = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;
export interface ProjectSummary { id: string; name: string; updatedAt: string; createdAt: string; slideCount: number; aspect: Project['aspect'] }
export interface CorruptRecord { key: string; raw: string; error: string; source: 'indexeddb' | 'legacy' }
export interface Library { summaries: ProjectSummary[]; corrupt: CorruptRecord[] }
export const projectKey = (id: string) => PROJECT_PREFIX + id;

export interface ProjectAdapter {
  get(id: string): Promise<string | undefined>;
  all(): Promise<Array<{ id: string; raw: string }>>;
  put(id: string, raw: string): Promise<void>;
  delete(id: string): Promise<void>;
}
export class IndexedDBAdapter implements ProjectAdapter {
  private db: Promise<IDBDatabase>;
  constructor(factory: IDBFactory = indexedDB) {
    this.db = new Promise((resolve, reject) => {
      const request = factory.open('carousel-studio', 1);
      request.onupgradeneeded = () => { request.result.createObjectStore('projects'); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Opening project database was blocked'));
    });
  }
  private async transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.db;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('projects', mode), request = action(tx.objectStore('projects'));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error ?? request.error);
      tx.onabort = () => reject(tx.error ?? new Error('Project transaction aborted'));
    });
  }
  get(id: string) { return this.transaction<string | undefined>('readonly', s => s.get(id)); }
  async all() {
    const db = await this.db;
    return new Promise<Array<{ id: string; raw: string }>>((resolve, reject) => {
      const tx = db.transaction('projects', 'readonly'), request = tx.objectStore('projects').openCursor();
      const records: Array<{ id: string; raw: string }> = [];
      request.onsuccess = () => { const cursor = request.result; if (cursor) { records.push({ id: String(cursor.key), raw: typeof cursor.value === 'string' ? cursor.value : JSON.stringify(cursor.value) }); cursor.continue(); } };
      tx.oncomplete = () => resolve(records); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
    });
  }
  async put(id: string, raw: string) { await this.transaction('readwrite', s => s.put(raw, id)); }
  async delete(id: string) { await this.transaction('readwrite', s => s.delete(id)); }
}
export class ProjectStorage {
  private migration: Promise<void> | undefined;
  constructor(private readonly legacy: StorageAdapter, private readonly adapter: ProjectAdapter = new IndexedDBAdapter()) {}
  private migrate(): Promise<void> {
    return this.migration ??= this.migrateRecords().catch(error => { this.migration = undefined; throw error; });
  }
  private async migrateRecords() {
    const keys: string[] = [];
    for (let i = 0; i < this.legacy.length; i++) { const key = this.legacy.key(i); if (key?.startsWith(PROJECT_PREFIX)) keys.push(key); }
    for (const key of keys) {
      const raw = this.legacy.getItem(key); if (raw === null) continue;
      let id: string;
      try { id = parseEnvelope(raw).project.id; if (projectKey(id) !== key) continue; } catch { continue; }
      if (await this.adapter.get(id) !== undefined) continue;
      await this.adapter.put(id, raw);
      // Do not remove a record changed by another tab during the write.
      if (this.legacy.getItem(key) === raw) this.legacy.removeItem(key);
    }
  }
  async list(): Promise<Library> {
    await this.migrate();
    const summaries: ProjectSummary[] = [], corrupt: CorruptRecord[] = [];
    const records = await this.adapter.all();
    for (const { id, raw } of records) {
      const key = projectKey(id);
      try { const { project: p } = parseEnvelope(raw); if (p.id !== id) throw new Error('Project key does not match ID'); summaries.push({ id: p.id, name: p.name, updatedAt: p.updatedAt, createdAt: p.createdAt, slideCount: p.slideCount, aspect: p.aspect }); }
      catch (error) { corrupt.push({ key, raw, error: String(error), source: 'indexeddb' }); }
    }
    for (let i = 0; i < this.legacy.length; i++) {
      const key = this.legacy.key(i); if (!key?.startsWith(PROJECT_PREFIX)) continue;
      const raw = this.legacy.getItem(key); if (raw === null) continue;
      try { const p = parseEnvelope(raw).project; if (projectKey(p.id) !== key) throw new Error('Project key does not match ID'); }
      catch (error) { corrupt.push({ key, raw, error: String(error), source: 'legacy' }); }
    }
    summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); return { summaries, corrupt };
  }
  async load(id: string): Promise<Project | null> { await this.migrate(); const raw = await this.adapter.get(id); if (raw === undefined) return null; const { project } = parseEnvelope(raw); if (project.id !== id) throw new Error('Project key does not match ID'); return project; }
  private ping(id: string) { try { this.legacy.setItem(PING_KEY, JSON.stringify({ id, nonce: Math.random() })); } catch { /* A saved project is still saved if the notification fails. */ } }
  async save(project: Project): Promise<void> { await this.migrate(); await this.adapter.put(project.id, exportBackup(project)); this.ping(project.id); }
  async delete(id: string): Promise<void> { await this.migrate(); await this.adapter.delete(id); this.legacy.removeItem(projectKey(id)); this.ping(id); }
  async deleteRaw(key: string, source: CorruptRecord['source']): Promise<void> { if (!key.startsWith(PROJECT_PREFIX)) throw new Error('Invalid project key'); if (source === 'legacy') this.legacy.removeItem(key); else { await this.adapter.delete(key.slice(PROJECT_PREFIX.length)); this.ping(key.slice(PROJECT_PREFIX.length)); } }
  async lastOpen(): Promise<string | null> { const id = this.legacy.getItem(LAST_OPEN_KEY); if (!id) return null; try { return await this.load(id) ? id : null; } catch { return null; } }
  setLastOpen(id: string): void { this.legacy.setItem(LAST_OPEN_KEY, id); }
}
export function duplicateProject(project: Project, id = crypto.randomUUID(), now = new Date().toISOString()): Project { return { ...project, id, createdAt: now, updatedAt: now }; }
