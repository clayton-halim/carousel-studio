import { useRef, useState } from 'react';
import { editor } from '../context';
import { createExport, saveExport, type ExportFormat, type ExportKind } from '../render/downloads';
export function ExportControls() {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = async (kind: ExportKind) => {
    if (running.current) return;
    const { project, activeSlide } = editor.getState(); if (!project) return;
    running.current = true; setBusy(true); setStatus('Preparing export…');
    try { const result = await createExport(project, kind, format, activeSlide, setStatus); saveExport(result.blob, result.name); setStatus('Export ready.'); }
    catch (error) { setStatus(`Export failed: ${error instanceof Error ? error.message : String(error)}. Try exporting slides as a ZIP.`); }
    finally { running.current = false; setBusy(false); }
  };
  return <div className="section export-controls"><div className="panel-title">EXPORT</div><label htmlFor="export-format">Format</label><select id="export-format" value={format} onChange={e=>setFormat(e.target.value as ExportFormat)} disabled={busy}><option value="png">PNG</option><option value="jpeg">JPEG</option></select><button className="primary" disabled={busy} onClick={()=>void run('zip')}>Export ZIP</button><button disabled={busy} onClick={()=>void run('slide')}>Export current slide</button><button disabled={busy} onClick={()=>void run('panorama')}>Export panorama</button><p role="status" aria-live="polite">{status}</p></div>;
}
