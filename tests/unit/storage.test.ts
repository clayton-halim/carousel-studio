import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLayer, createProject } from '../../src/model/document';
import type { ImageAsset } from '../../src/model/types';
import { exportBackup, importBackup, parseEnvelope } from '../../src/storage/backup';
import { estimateUsage, LAST_OPEN_KEY, ProjectStorage, projectKey } from '../../src/storage/projects';
import type { StorageAdapter } from '../../src/storage/projects';
import { Autosave } from '../../src/state/autosave';

class MemoryStorage implements StorageAdapter {
  data = new Map<string, string>(); fail = false;
  get length() { return this.data.size; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { if (this.fail) throw new Error('Quota exceeded'); this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}
const pid = '11111111-1111-4111-8111-111111111111', aid = '22222222-2222-4222-8222-222222222222', lid = '33333333-3333-4333-8333-333333333333';
const asset: ImageAsset = { id: aid, filename: 'x.png', width: 2, height: 1, hasAlpha: true, mimeType: 'image/png', dataUrl: 'data:image/png;base64,AA==' };
const project = () => ({ ...createProject('Test', pid, '2026-01-01T00:00:00.000Z'), assets: { [aid]: asset }, layers: [createLayer(asset, 1, 2, 3, lid)] });
afterEach(() => vi.useRealTimers());
describe('project storage', () => {
  it('replaces one atomic record, estimates replacement and lists summaries', () => {
    const memory = new MemoryStorage(), storage = new ProjectStorage(memory), p = project();
    storage.save(p);
    const old = memory.getItem(projectKey(pid))!;
    const changed = { ...p, name: 'Longer name' }, encoded = exportBackup(changed);
    expect(storage.estimate(changed).projected).toBe((projectKey(pid).length + encoded.length) * 2);
    storage.save(changed);
    expect(storage.load(pid)?.name).toBe('Longer name');
    expect(storage.list().summaries[0].name).toBe('Longer name');
    expect(memory.getItem(projectKey(pid))).not.toBe(old);
    expect(estimateUsage(memory).current).toBe((projectKey(pid).length + encoded.length) * 2);
  });
  it('isolates corrupt records and ignores stale hints', () => {
    const memory = new MemoryStorage(), storage = new ProjectStorage(memory);
    memory.setItem(projectKey(pid), '{'); memory.setItem(LAST_OPEN_KEY, pid);
    expect(storage.list().corrupt[0].raw).toBe('{'); expect(storage.lastOpen()).toBeNull();
    expect(() => storage.load(pid)).toThrow();
    storage.deleteRaw(projectKey(pid)); expect(storage.list().corrupt).toHaveLength(0);
  });
  it('surfaces access errors and preserves the old record after a failed write', () => {
    const memory = new MemoryStorage(), storage = new ProjectStorage(memory), p = project(); storage.save(p);
    const old = memory.getItem(projectKey(pid)); memory.fail = true;
    expect(() => storage.save({ ...p, name: 'Changed' })).toThrow(); expect(memory.getItem(projectKey(pid))).toBe(old);
    const denied = new ProjectStorage({ ...memory, get length(): number { throw new Error('Denied'); }, key: () => null, getItem: () => { throw new Error('Denied'); }, setItem: () => {}, removeItem: () => {} });
    expect(() => denied.list()).toThrow('Denied'); expect(() => denied.load(pid)).toThrow('Denied');
  });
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
  it('debounces, flushes, cancels stale timers and keeps failures retryable', () => {
    vi.useFakeTimers(); const memory = new MemoryStorage(), storage = new ProjectStorage(memory), save = new Autosave(storage); const p = project();
    save.schedule(p); vi.advanceTimersByTime(400); save.schedule({ ...p, name: 'new' }); vi.advanceTimersByTime(499); expect(storage.load(pid)).toBeNull();
    vi.advanceTimersByTime(1); expect(storage.load(pid)?.name).toBe('new');
    memory.fail = true; save.schedule({ ...p, name: 'unsaved' }); expect(save.flush()).toBe(false); expect(save.status).toBe('error'); expect(storage.load(pid)?.name).toBe('new');
    memory.fail = false; expect(save.flush()).toBe(true); expect(storage.load(pid)?.name).toBe('unsaved');
    save.schedule(p); save.cancel(); vi.runAllTimers(); expect(storage.load(pid)?.name).toBe('unsaved');
  });
  it('suspends writes on a cross-tab conflict until discarded', () => {
    vi.useFakeTimers(); const memory = new MemoryStorage(), storage = new ProjectStorage(memory), save = new Autosave(storage); const p = project();
    save.schedule(p); save.markConflict(projectKey(pid), pid); vi.runAllTimers();
    expect(save.status).toBe('conflict'); expect(save.flush()).toBe(false); expect(storage.load(pid)).toBeNull();
    save.cancel(); save.schedule(p); expect(save.flush()).toBe(true);
  });
});
