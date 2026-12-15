import { useRef, useState } from 'react';
import { editor, useEditor } from '../context';
import { layerSlideSpan, slideIndexForLayer } from '../model/document';
import { SLIDE_WIDTH } from '../model/types';

function navigate(slide: number, x: number) {
  editor.getState().setActiveSlide(slide);
  window.dispatchEvent(new CustomEvent('editor-navigate', { detail: { slide, x } }));
}

export function LayerList() {
  const p = useEditor(s => s.project)!;
  const selected = useEditor(s => s.selectedLayerId);
  const active = useEditor(s => s.activeSlide);
  const [filter, setFilter] = useState<'all' | 'current'>('all');
  const [drag, setDragState] = useState<string | null>(null); const dragRef = useRef<string | null>(null); const setDrag = (id: string | null) => { dragRef.current = id; setDragState(id); };
  const [over, setOver] = useState<number | null>(null);
  const [indicator, setIndicator] = useState<{id: string; position: 'before' | 'after'} | null>(null);
  const clear = () => { setDrag(null); setOver(null); setIndicator(null); };
  const sourceSlide = drag ? slideIndexForLayer(p.layers.find(l => l.id === drag)!, p.slideCount) : null;
  const rows = [...p.layers].reverse();
  return <section className="section"><div className="panel-title">LAYERS <span>{p.layers.length}</span></div>
    <div className="layer-filter" role="group" aria-label="Layer filter">
      <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All slides</button>
      <button aria-pressed={filter === 'current'} onClick={() => setFilter('current')}>This slide</button>
    </div>
    {Array.from({length: p.slideCount}, (_, slide) => {
      if (filter === 'current' && slide !== active) return null;
      const layers = rows.filter(l => slideIndexForLayer(l, p.slideCount) === slide);
      return <div key={slide} data-testid={`slide-group-${slide + 1}`} className={`slide-group ${slide === active ? 'current' : ''} ${over === slide && sourceSlide !== slide ? 'drop-target' : ''}`}
        onDragOver={e => { if (dragRef.current && sourceSlide !== slide) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(slide); setIndicator(null); } }}
        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }}
        onDrop={e => { const id = dragRef.current; if (id && sourceSlide !== slide) { e.preventDefault(); e.stopPropagation(); editor.getState().moveLayerToSlide(id, slide); clear(); } }}>
        <button className="slide-group-header" onClick={() => navigate(slide, (slide + .5) * SLIDE_WIDTH)}><span>Slide {slide + 1}</span><span>{layers.length}</span></button>
        <div className="slide-group-rows">{layers.map(l => {
          const i = rows.indexOf(l), [first, last] = layerSlideSpan(l, p.assets[l.assetId], p.slideCount);
          return <div key={l.id} data-testid="layer-row" draggable className={`layer-row ${selected === l.id ? 'selected' : ''} ${indicator?.id === l.id ? `insert-${indicator.position}` : ''}`}
            onDragStart={e => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', l.id); setDrag(l.id); }}
            onDragOver={e => { if (!drag || sourceSlide !== slide || drag === l.id) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move'; setOver(null); const rect = e.currentTarget.getBoundingClientRect(); setIndicator({id: l.id, position: e.clientY < rect.top + rect.height / 2 ? 'before' : 'after'}); }}
            onDrop={e => { if (drag && sourceSlide === slide && indicator?.id === l.id) { e.preventDefault(); e.stopPropagation(); editor.getState().reorderLayer(drag, l.id, indicator.position); clear(); } }} onDragEnd={clear}>
            <button className="layer-select" onClick={() => { editor.getState().selectLayer(l.id); navigate(slide, l.cx); }}><img src={p.assets[l.assetId].dataUrl} alt=""/><span>{p.assets[l.assetId].filename}</span></button>
            <span className="slide-badge" aria-label={`Slides ${first + 1}${last !== first ? ` to ${last + 1}` : ''}`}>{first + 1}{last !== first ? `-${last + 1}` : ''}</span>
            <button aria-label="Bring layer forward" disabled={i === 0} onClick={() => editor.getState().moveLayer(l.id, 'forward')}>↑</button><button aria-label="Send layer backward" disabled={i === rows.length - 1} onClick={() => editor.getState().moveLayer(l.id, 'backward')}>↓</button>
          </div>;
        })}</div>
      </div>;
    })}
  </section>;
}
