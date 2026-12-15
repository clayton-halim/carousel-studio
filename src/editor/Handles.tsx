import { layerGeometry } from '../model/geometry';
import type { ImageAsset, Layer } from '../model/types';
import type { Corner } from '../model/gestures';
export type Handle = 'move' | 'rotate' | Corner;
export function Handles({ layer, asset, zoom, start }: { layer: Layer; asset: ImageAsset; zoom: number; start: (e: React.PointerEvent, handle: Handle) => void }) {
 const g = layerGeometry(layer, asset), p = g.photo, size = 10 / zoom;
 return <div className="handles" style={{ transform: `matrix(${g.matrix.join(',')})` }}><div className="selection" style={{ left:p.x, top:p.y, width:p.width, height:p.height, borderWidth: 1.5/zoom }} />{([-1,1] as const).flatMap(x => ([-1,1] as const).map(y => <button key={`${x}${y}`} aria-label={`Resize ${x === -1 ? 'left' : 'right'} ${y === -1 ? 'top' : 'bottom'}`} className="handle" style={{ left:x*p.width/2-size/2, top:y*p.height/2-size/2, width:size, height:size }} onPointerDown={e => start(e,{x,y})} />))}<div className="rotate-line" style={{left: -0.5/zoom, top:p.y-28/zoom, width:1/zoom, height:28/zoom}}/><button aria-label="Rotate layer" className="handle rotate" style={{left:-size/2, top:p.y-33/zoom-size/2, width:size, height:size}} onPointerDown={e => start(e,'rotate')} /></div>;
}
