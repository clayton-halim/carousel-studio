import JSZip from 'jszip';
import { SLIDE_WIDTH, slideHeight, type Project } from '../model/types';
import { decodeProject, encodeCanvas, renderProject } from './canvas';

export type ExportFormat = 'png' | 'jpeg';
export type ExportKind = 'zip' | 'slide' | 'panorama';
export async function createExport(source: Project, kind: ExportKind, format: ExportFormat, slide: number, progress: (message: string) => void = () => {}): Promise<{ blob: Blob; name: string }> {
  const project = structuredClone(source);
  const name = project.name.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, '_') || 'carousel';
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  const canvas = document.createElement('canvas');
  const panorama = document.createElement('canvas');
  try {
    progress('Loading images…');
    const images = await decodeProject(project);
    if (kind === 'panorama') {
      progress('Rendering…');
      renderProject(canvas, project, images, null);
      return { blob: await encodeCanvas(canvas, format), name: `${name}-panorama.${ext}` };
    }
    if (kind === 'slide' && (!Number.isInteger(slide) || slide < 0 || slide >= project.slideCount)) throw new RangeError('Invalid slide');
    progress('Rendering panorama…');
    let hasPanorama = false;
    try { renderProject(panorama, project, images, null); hasPanorama = true; }
    catch { panorama.width = 0; panorama.height = 0; }
    const renderSlide = (index: number) => {
      if (!hasPanorama) { renderProject(canvas, project, images, index); return; }
      const height = slideHeight(project.aspect);
      canvas.width = SLIDE_WIDTH; canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas allocation failed');
      ctx.drawImage(panorama, index * SLIDE_WIDTH, 0, SLIDE_WIDTH, height, 0, 0, SLIDE_WIDTH, height);
    };
    if (kind === 'slide') {
      progress('Rendering slide…');
      renderSlide(slide);
      return { blob: await encodeCanvas(canvas, format), name: `${name}-${String(slide + 1).padStart(2, '0')}.${ext}` };
    }
    const zip = new JSZip();
    for (let i = 0; i < project.slideCount; i++) {
      progress(`Rendering slide ${i + 1} of ${project.slideCount}…`);
      renderSlide(i);
      zip.file(`${String(i + 1).padStart(2, '0')}.${ext}`, await encodeCanvas(canvas, format));
    }
    progress('Creating ZIP…');
    return { blob: await zip.generateAsync({ type: 'blob', compression: 'STORE' }), name: `${name}.zip` };
  } finally { canvas.width = 0; canvas.height = 0; panorama.width = 0; panorama.height = 0; }
}
export function saveExport(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  try { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
