import type { Project } from '../model/types';
import { projectKey, type ProjectStorage } from '../storage/projects';

export type SaveStatus = 'saved' | 'dirty' | 'error' | 'conflict';
export class Autosave {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending: Project | null = null;
  private conflict = false;
  status: SaveStatus = 'saved';
  error: unknown = null;
  constructor(private readonly storage: ProjectStorage, private readonly onStatus: (status: SaveStatus, error: unknown) => void = () => {}, private readonly delay = 500) {}
  private update(status: SaveStatus, error: unknown = null) { this.status = status; this.error = error; this.onStatus(status, error); }
  schedule(project: Project): void {
    this.pending = project;
    if (this.timer !== undefined) clearTimeout(this.timer);
    if (this.conflict) { this.update('conflict'); return; }
    this.update('dirty');
    this.timer = setTimeout(() => { this.timer = undefined; this.flush(); }, this.delay);
  }
  flush(): boolean {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    if (this.conflict) return false;
    if (!this.pending) return true;
    try { this.storage.save(this.pending); this.pending = null; this.update('saved'); return true; }
    catch (error) { this.update('error', error); return false; }
  }
  markConflict(key: string | null, activeId: string): void {
    if (key !== null && key !== projectKey(activeId)) return;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined; this.conflict = true; this.update('conflict');
  }
  cancel(): void { if (this.timer !== undefined) clearTimeout(this.timer); this.timer = undefined; this.pending = null; this.conflict = false; this.update('saved'); }
  attach(target: Window, getActiveId: () => string | null): () => void {
    const visibility = () => { if (target.document.visibilityState === 'hidden') this.flush(); };
    const pagehide = () => { this.flush(); };
    const storage = (event: StorageEvent) => { const id = getActiveId(); if (id) this.markConflict(event.key, id); };
    target.document.addEventListener('visibilitychange', visibility); target.addEventListener('pagehide', pagehide); target.addEventListener('storage', storage);
    return () => { target.document.removeEventListener('visibilitychange', visibility); target.removeEventListener('pagehide', pagehide); target.removeEventListener('storage', storage); };
  }
}
