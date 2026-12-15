import { useEffect, useState } from 'react';
import { download, editor, storage, useEditor } from '../context';
import { exportBackup } from '../storage/backup';
import { duplicateProject } from '../storage/projects';
export function SaveStatus() {
  const status = useEditor(s => s.saveStatus), p = useEditor(s => s.project)!;
  const [usage, setUsage] = useState<number | null>(null);
  useEffect(() => { let active = true; if (navigator.storage?.estimate) void navigator.storage.estimate().then(result => { if (active && result.usage !== undefined) setUsage(result.usage); }).catch(() => {}); return () => { active = false; }; }, [status, p.id]);
  return <div className="save-area"><span className={`save-dot ${status}`}/><span>{status === 'saved' ? 'Saved' : status === 'dirty' ? 'Saving…' : status === 'conflict' ? 'Changed in another tab' : 'Not saved'}</span>{usage !== null && <span>{(usage / 1048576).toFixed(1)} MB used</span>}{(status === 'error' || status === 'conflict') && <><button onClick={() => void editor.getState().flush()} disabled={status === 'conflict'}>Retry</button><button onClick={() => download(`${p.name}.json`, exportBackup(p))}>Back up</button>{status === 'conflict' && <><button onClick={() => void (async () => { try { const copy = { ...duplicateProject(p), name: `${p.name} copy` }; await storage.save(copy); await editor.getState().openProject(copy, true); } catch (e) { alert(`Could not save a copy: ${e}`); } })()}>Save copy</button><button onClick={() => { if (confirm('Reload the stored project and discard your current changes?')) void (async () => { try { const saved = await storage.load(p.id); if (saved) await editor.getState().openProject(saved, true); else alert('The stored project was deleted.'); } catch (e) { alert(String(e)); } })(); }}>Reload</button></>}<span className="warning">{status === 'conflict' ? 'Reload or save a copy before continuing.' : 'Storage unavailable or full. Back up your work.'}</span></>}</div>;
}
