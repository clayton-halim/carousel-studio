import { useEffect, useRef } from 'react';
import { layerGeometry } from '../model/geometry';
import type { ImageAsset, Layer as LayerModel } from '../model/types';
import { decoration } from '../render/decoration';
export function Layer({ layer, asset, onPointerDown }: { layer: LayerModel; asset: ImageAsset; onPointerDown: (e: React.PointerEvent) => void }) {
  const g = layerGeometry(layer, asset); const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (!g.shadow || !canvas.current) return; const source = decoration(g.matte); const c = canvas.current; c.width = source.width; c.height = source.height; c.getContext('2d')?.drawImage(source, 0, 0); }, [g.matte.width, g.matte.height, !!g.shadow]);
  const rect = (r: typeof g.photo) => ({ left: r.x, top: r.y, width: r.width, height: r.height });
  return <div className="layer" role="img" aria-label={asset.filename} data-testid="layer" data-layer-id={layer.id} style={{ transform: `matrix(${g.matrix.join(',')})` }} onPointerDown={onPointerDown}>
    {g.shadow && <canvas ref={canvas} style={rect(g.shadow)} />}
    {layer.frameEnabled && <div className="matte" style={rect(g.matte)} />}
    <img src={asset.dataUrl} draggable={false} style={rect(g.photo)} />
  </div>;
}
