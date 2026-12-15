import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLayer, createProject } from '../../src/model/document';
import type { ImageAsset } from '../../src/model/types';
import { exportBackup, importBackup, parseEnvelope } from '../../src/storage/backup';
import { LAST_OPEN_KEY, ProjectStorage, projectKey } from '../../src/storage/projects';
import type { StorageAdapter, ProjectAdapter } from '../../src/storage/projects';
import { Autosave } from '../../src/state/autosave';

class MemoryStorage implements StorageAdapter {
  data = new Map<string, string>(); fail = false;
  get length() { return this.data.size; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { if (this.fail) throw new Error('Quota exceeded'); this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}
class MemoryProjects implements ProjectAdapter {
  data = new Map<string, string>(); fail = false;
  async get(id: string) { return this.data.get(id); }
  async all() { return [...this.data].map(([id, raw]) => ({ id, raw })); }
  async put(id: string, raw: string) { if (this.fail) throw new Error('Quota exceeded'); this.data.set(id, raw); }
  async delete(id: string) { this.data.delete(id); }
}
const pid = '11111111-1111-4111-8111-111111111111', aid = '22222222-2222-4222-8222-222222222222', lid = '33333333-3333-4333-8333-333333333333';
const asset: ImageAsset = { id: aid, filename: 'x.png', width: 2, height: 1, hasAlpha: true, mimeType: 'image/png', dataUrl: 'data:image/png;base64,AA==' };
const project = () => ({ ...createProject('Test', pid, '2026-01-01T00:00:00.000Z'), assets: { [aid]: asset }, layers: [createLayer(asset, 1, 2, 3, lid)] });
afterEach(() => vi.useRealTimers());
describe('project storage', () => {
  it('saves and replaces projects', async () => {
    const memory = new MemoryStorage(), db = new MemoryProjects(), storage = new ProjectStorage(memory, db), p = project();
    await storage.save(p); await storage.save({ ...p, name: 'Changed' });
    expect((await storage.load(pid))?.name).toBe('Changed');
    expect((await storage.list()).summaries[0].name).toBe('Changed');
  });
  it('migrates valid records, retains corrupt ones and skips existing ids', async () => {
    const memory = new MemoryStorage(), db = new MemoryProjects(), p = project();
    memory.setItem(projectKey(pid), exportBackup(p)); memory.setItem(projectKey('bad'), '{');
    const storage = new ProjectStorage(memory, db); const library = await storage.list();
    expect(library.summaries[0].id).toBe(pid); expect(library.corrupt[0].raw).toBe('{');
    expect(memory.getItem(projectKey(pid))).toBeNull(); expect(memory.getItem(projectKey('bad'))).toBe('{');
    const second = new MemoryStorage(); second.setItem(projectKey(pid), exportBackup({ ...p, name: 'Legacy' }));
    const other = new ProjectStorage(second, db); expect((await other.load(pid))?.name).toBe('Test'); expect(second.getItem(projectKey(pid))).not.toBeNull();
  });
  it('retains legacy data when migration fails and preserves the previous save', async () => {
    const memory = new MemoryStorage(), db = new MemoryProjects(), p = project(); memory.setItem(projectKey(pid), exportBackup(p)); db.fail = true;
    const storage = new ProjectStorage(memory, db); await expect(storage.list()).rejects.toThrow(); expect(memory.getItem(projectKey(pid))).not.toBeNull();
    db.fail = false; await storage.list(); db.fail = true; await expect(storage.save({ ...p, name: 'Changed' })).rejects.toThrow(); expect((await storage.load(pid))?.name).toBe('Test');
  });
  it('ignores stale hints', async () => { const memory = new MemoryStorage(), storage = new ProjectStorage(memory, new MemoryProjects()); memory.setItem(LAST_OPEN_KEY, pid); expect(await storage.lastOpen()).toBeNull(); });
});
describe('backup', () => {
  it('validates references, geometry, data and decoded dimensions before assigning a fresh id', async () => {
    const p = project(), encoded = exportBackup(p);
    const copy = await importBackup(encoded, async () => ({ width: 2, height: 1 }), '44444444-4444-4444-8444-444444444444', '2026-02-01T00:00:00.000Z');
    expect(copy.id).not.toBe(p.id); expect(copy.layers).toEqual(p.layers);
    await expect(importBackup(encoded, async () => ({ width: 1, height: 1 }))).rejects.toThrow('dimensions');
    expect(() => parseEnvelope({ schemaVersion: 2, project: p })).toThrow();
    expect(() => parseEnvelope({ schemaVersion: 1, project: { ...p, assets: {} } })).toThrow();
    expect(() => parseEnvelope({ schemaVersion: 1, project: { ...p, layers: [{ ...p.layers[0], width: Infinity }] } })).toThrow();
    expect(() => parseEnvelope({ schemaVersion: 1, project: { ...p, assets: { [aid]: { ...asset, dataUrl: 'https://example.com/a.png' } } } })).toThrow();
  });
  it('omits unreferenced assets from a backup', () => { expect(parseEnvelope(exportBackup({ ...project(), layers: [] })).project.assets).toEqual({}); });
});
describe('autosave', () => {
  it('debounces and keeps failures retryable', async () => {
    vi.useFakeTimers(); const db = new MemoryProjects(), storage = new ProjectStorage(new MemoryStorage(), db), save = new Autosave(storage), p = project();
    save.schedule(p); await vi.advanceTimersByTimeAsync(400); save.schedule({ ...p, name: 'new' }); await vi.advanceTimersByTimeAsync(499); expect(await storage.load(pid)).toBeNull();
    await vi.advanceTimersByTimeAsync(1); expect((await storage.load(pid))?.name).toBe('new');
    db.fail = true; save.schedule({ ...p, name: 'unsaved' }); expect(await save.flush()).toBe(false); expect(save.status).toBe('error');
    db.fail = false; expect(await save.flush()).toBe(true); expect((await storage.load(pid))?.name).toBe('unsaved');
    save.schedule(p); save.cancel(); await vi.runAllTimersAsync(); expect((await storage.load(pid))?.name).toBe('unsaved');
  });
  it('suspends writes on conflict', async () => {
    const storage = new ProjectStorage(new MemoryStorage(), new MemoryProjects()), save = new Autosave(storage), p = project();
    save.schedule(p); save.markConflict(projectKey(pid), pid); expect(await save.flush()).toBe(false); expect(await storage.load(pid)).toBeNull();
    save.cancel(); save.schedule(p); expect(await save.flush()).toBe(true);
  });
});

it('accepts missing or valid crop and rejects malformed persisted crops', () => {
 const p = project(); expect(parseEnvelope(exportBackup(p)).project.layers[0].crop).toBeUndefined();
 const envelope = (crop: unknown) => ({schemaVersion:1,project:{...p,layers:[{...p.layers[0],crop}]}});
 expect(parseEnvelope(envelope({x:.1,y:.2,width:.5,height:.7})).project.layers[0].crop?.width).toBe(.5);
 for (const c of [null, {}, {x:-.1,y:0,width:1,height:1}, {x:.5,y:0,width:.6,height:1}, {x:0,y:0,width:0,height:1}, {x:0,y:0,width:NaN,height:1}]) expect(()=>parseEnvelope(envelope(c))).toThrow();
});

describe('large asset validation', () => {
  it('parses multi-megabyte data URLs without stack overflow', async () => {
    const { parseEnvelope } = await import('../../src/storage/backup');
    const assetId = '11111111-1111-4111-8111-111111111111';
    const envelope = { schemaVersion: 1, project: {
      id: '22222222-2222-4222-8222-222222222222', name: 'Big', createdAt: '2026-12-15T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z',
      aspect: '4:5', slideCount: 12, background: '#ffffff', layers: [],
      assets: { [assetId]: { id: assetId, filename: 'big.jpg', width: 2560, height: 1920, hasAlpha: false, mimeType: 'image/jpeg', dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(8_000_000) } },
    } };
    expect(parseEnvelope(JSON.stringify(envelope)).project.slideCount).toBe(12);
    const bad = structuredClone(envelope);
    bad.project.assets[assetId].dataUrl = 'data:image/jpeg;base64,AAA!';
    expect(() => parseEnvelope(bad)).toThrow('Invalid image asset');
    const badPad = structuredClone(envelope);
    badPad.project.assets[assetId].dataUrl = 'data:image/jpeg;base64,AA=A';
    expect(() => parseEnvelope(badPad)).toThrow('Invalid image asset');
  });
});
