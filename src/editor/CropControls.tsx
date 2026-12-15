import { editor } from '../context';
import { layerGeometry, transformPoint } from '../model/geometry';
import { clientToStrip } from '../model/gestures';
import type { ImageAsset, Layer, Rect } from '../model/types';

export function CropControls({ layer, asset, crop, zoom, strip }: { layer: Layer; asset: ImageAsset; crop: Rect; zoom: number; strip: HTMLDivElement | null }) {
  const g = layerGeometry(layer, asset), old = layer.crop ?? { x: 0, y: 0, width: 1, height: 1 };
  const fullWidth = layer.width / old.width, fullHeight = g.photo.height / old.height;
  const x = g.photo.x - old.x * fullWidth, y = g.photo.y - old.y * fullHeight;
  const start = (e: React.PointerEvent, hx: number, hy: number) => {
    if (!strip || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const el = e.currentTarget as HTMLElement, rect = strip.getBoundingClientRect();
    const point = (ev: PointerEvent) => transformPoint(g.inverse, clientToStrip({ x: ev.clientX, y: ev.clientY }, rect, zoom));
    const initial = point(e.nativeEvent), original = crop, min = .01;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const p = point(ev), dx = (p.x - initial.x) / fullWidth, dy = (p.y - initial.y) / fullHeight;
      let left = original.x, top = original.y, right = left + original.width, bottom = top + original.height;
      if (!hx && !hy) { left = Math.max(0, Math.min(1 - original.width, left + dx)); top = Math.max(0, Math.min(1 - original.height, top + dy)); right = left + original.width; bottom = top + original.height; }
      else { if (hx < 0) left = Math.max(0, Math.min(right - min, left + dx)); if (hx > 0) right = Math.min(1, Math.max(left + min, right + dx)); if (hy < 0) top = Math.max(0, Math.min(bottom - min, top + dy)); if (hy > 0) bottom = Math.min(1, Math.max(top + min, bottom + dy)); }
      editor.getState().setCrop({ x: left, y: top, width: right - left, height: bottom - top });
    };
    const end = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); el.removeEventListener('lostpointercapture', end); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
  };
  const size = 12 / zoom;
  return <div className="crop-controls" style={{ transform: `matrix(${g.matrix.join(',')})` }}>
    <div className="crop-image" style={{ left:x, top:y, width:fullWidth, height:fullHeight }}><img src={asset.dataUrl} draggable={false} /><div className="crop-window" data-testid="crop-window" onPointerDown={e => start(e, 0, 0)} style={{ left:crop.x * fullWidth, top:crop.y * fullHeight, width:crop.width * fullWidth, height:crop.height * fullHeight, borderWidth: 2 / zoom }} />
    </div>
    {[-1,0,1].flatMap(hx => [-1,0,1].filter(hy => hx || hy).map(hy => <button key={`${hx},${hy}`} className="crop-handle" aria-label={`Crop ${hx < 0 ? 'left' : hx > 0 ? 'right' : 'center'} ${hy < 0 ? 'top' : hy > 0 ? 'bottom' : 'middle'}`} style={{ left:x + (crop.x + crop.width * (hx + 1) / 2) * fullWidth - size / 2, top:y + (crop.y + crop.height * (hy + 1) / 2) * fullHeight - size / 2, width:size, height:size }} onPointerDown={e => start(e,hx,hy)} />))}
  </div>;
}
