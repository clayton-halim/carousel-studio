import type { Project } from '../model/types';
import { PING_KEY, projectKey, type ProjectStorage } from '../storage/projects';
export type SaveStatus = 'saved' | 'dirty' | 'error' | 'conflict';
export class Autosave {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending: Project | null = null;
  private conflict = false;
  private writing: Promise<boolean> | null = null;
  status: SaveStatus = 'saved'; error: unknown = null;
  constructor(private readonly storage: ProjectStorage, private readonly onStatus: (status: SaveStatus, error: unknown) => void = () => {}, private readonly delay = 500) {}
  private update(status: SaveStatus, error: unknown = null) { this.status = status; this.error = error; this.onStatus(status, error); }
  schedule(project: Project): void { this.pending = project; if (this.timer !== undefined) clearTimeout(this.timer); if (this.conflict) { this.update('conflict'); return; } this.update('dirty'); this.timer = setTimeout(() => { this.timer = undefined; void this.flush(); }, this.delay); }
  async flush(): Promise<boolean> {
    if (this.timer !== undefined) clearTimeout(this.timer); this.timer = undefined;
    if (this.writing) { if (!await this.writing) return false; }
    if (this.conflict) return false;
    if (!this.pending) return true;
    const project = this.pending;
    const write = (async () => {
      try { await this.storage.save(project); if (this.pending === project) this.pending = null; if (!this.conflict) this.update(this.pending ? 'dirty' : 'saved'); return !this.conflict; }
      catch (error) { if (!this.conflict) this.update('error', error); return false; }
    })();
    this.writing = write;
    const ok = await write; if (this.writing === write) this.writing = null;
    if (ok && this.pending) return this.flush();
    return ok;
  }
  markConflict(key: string | null, activeId: string): void { if (key !== null && key !== projectKey(activeId)) return; if (this.timer !== undefined) clearTimeout(this.timer); this.timer = undefined; this.conflict = true; this.update('conflict'); }
  cancel(): void { if (this.timer !== undefined) clearTimeout(this.timer); this.timer = undefined; this.pending = null; this.conflict = false; this.update('saved'); }
  attach(target: Window, getActiveId: () => string | null): () => void {
    const visibility = () => { if (target.document.visibilityState === 'hidden') void this.flush(); };
    const pagehide = () => { void this.flush(); };
    const storage = (event: StorageEvent) => { if (event.key !== PING_KEY || !event.newValue) return; try { const id = getActiveId(); if (id && JSON.parse(event.newValue).id === id) this.markConflict(projectKey(id), id); } catch { /* Ignore malformed notifications. */ } };
    target.document.addEventListener('visibilitychange', visibility); target.addEventListener('pagehide', pagehide); target.addEventListener('storage', storage);
    return () => { target.document.removeEventListener('visibilitychange', visibility); target.removeEventListener('pagehide', pagehide); target.removeEventListener('storage', storage); };
  }
}
