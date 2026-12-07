import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { geoIdentity, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import { zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
import { select } from 'd3-selection';
import 'd3-transition';
import { useNavigate } from 'react-router-dom';
import type { Feature, Geometry } from 'geojson';
import { countyLabel, useAtlas, type Val } from '../lib/data';
import { quantileScale, schemeFor, NO_DATA } from '../lib/colors';
import { fmt } from '../lib/format';

const W = 975, H = 610;

export interface MapProps {
  metric: string;
  mode?: 'county' | 'state';
  state?: string | null;
  scheme?: string;
  height?: number | string;
  highlight?: string[];
  /** Per-county-index flag; counties with false are greyed out. */
  mask?: boolean[];
  /** Overrides metric coloring with a categorical color per county index. */
  categorical?: { colors: (string | null)[]; legend: { label: string; color: string }[]; label: (i: number) => string };
  onSelect?: (id: string) => void;
  showLegend?: boolean;
  title?: string;
}

interface Shape { id: string; d: string }

const Paths = memo(function Paths({ shapes, fills, stroke, strokeWidth }: { shapes: Shape[]; fills: string[]; stroke: string; strokeWidth: number }) {
  return (
    <>
      {shapes.map((s, i) => (
        <path key={s.id} data-id={s.id} d={s.d} fill={fills[i]} stroke={stroke} strokeWidth={strokeWidth} vectorEffect="non-scaling-stroke" />
      ))}
    </>
  );
});

export default function USMap({ metric, mode = 'county', state = null, scheme = 'auto', height, highlight, mask, categorical, onSelect, showLegend = true, title }: MapProps) {
  const { atlas, topo } = useAtlas();
  const nav = useNavigate();
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const m = atlas.metricByKey[metric];

  const geo = useMemo(() => {
    const objs = topo.objects as any;
    const counties = (feature(topo, objs.counties) as any).features as Feature<Geometry, any>[];
    const states = (feature(topo, objs.states) as any).features as Feature<Geometry, any>[];
    counties.forEach((f) => (f.id = String(f.id).padStart(5, '0')));
    states.forEach((f) => (f.id = String(f.id).padStart(2, '0')));
    return { counties, states, objs };
  }, [topo]);

  const effMode = state ? 'county' : mode;

  const { shapes, borders, proj } = useMemo(() => {
    const feats = effMode === 'state' ? geo.states : state ? geo.counties.filter((f) => String(f.id).startsWith(state)) : geo.counties;
    const fitTo = state ? { type: 'FeatureCollection', features: geo.states.filter((f) => f.id === state) } : { type: 'FeatureCollection', features: geo.states };
    const projection = geoIdentity().reflectY(true).fitExtent([[8, 8], [W - 8, H - 8]], fitTo as any);
    const path = geoPath(projection);
    const shapes = feats.map((f) => ({ id: String(f.id), d: path(f) || '' }));
    let borders = '';
    if (!state) borders = path(mesh(topo, geo.objs.states, (a: any, b: any) => a !== b) as any) || '';
    else borders = path(geo.states.find((f) => f.id === state) as any) || '';
    return { shapes, borders, proj: path };
  }, [geo, effMode, state, topo]);

  const valueOf = useMemo(() => {
    if (effMode === 'state') return (id: string): Val => atlas.states[id]?.values[metric] ?? null;
    const arr = atlas.counties.values[metric] ?? [];
    return (id: string): Val => (atlas.index[id] === undefined ? null : arr[atlas.index[id]]);
  }, [atlas, metric, effMode]);

  const scale = useMemo(() => {
    const values = shapes.map((s) => valueOf(s.id));
    return quantileScale(values, schemeFor(m, scheme));
  }, [shapes, valueOf, m, scheme]);

  const fills = useMemo(() => {
    if (categorical && effMode === 'county') return shapes.map((s) => (atlas.index[s.id] === undefined ? NO_DATA : categorical.colors[atlas.index[s.id]] ?? NO_DATA));
    return shapes.map((s) => (mask && effMode === 'county' && !mask[atlas.index[s.id]] ? '#f3f4f6' : scale.color(valueOf(s.id))));
  }, [shapes, scale, valueOf, categorical, effMode, atlas, mask]);

  const hl = useMemo(() => {
    if (!highlight?.length) return [];
    const src = highlight[0]?.length === 2 ? geo.states : geo.counties;
    return highlight.map((id) => src.find((f) => f.id === id)).filter(Boolean).map((f) => proj(f as any) || '');
  }, [highlight, geo, proj]);

  useEffect(() => {
    if (!svgRef.current) return;
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 14])
      .translateExtent([[0, 0], [W, H]])
      .filter((ev: any) => (ev.type === 'wheel' ? ev.ctrlKey || ev.metaKey || ev.shiftKey : !ev.button))
      .on('zoom', (ev) => gRef.current?.setAttribute('transform', ev.transform.toString()));
    zoomRef.current = z;
    const sel = select(svgRef.current);
    sel.call(z);
    sel.call(z.transform, zoomIdentity);
    return () => void sel.on('.zoom', null);
  }, [state, effMode]);

  const zoomBy = (k: number) => zoomRef.current && select(svgRef.current!).transition().duration(300).call(zoomRef.current.scaleBy as any, k);
  const reset = () => zoomRef.current && select(svgRef.current!).transition().duration(300).call(zoomRef.current.transform as any, zoomIdentity);

  const onMove = (e: React.MouseEvent) => {
    const id = (e.target as Element).getAttribute?.('data-id');
    const r = wrapRef.current!.getBoundingClientRect();
    if (id) setHover({ id, x: e.clientX - r.left, y: e.clientY - r.top });
    else setHover(null);
  };
  const onClick = (e: React.MouseEvent) => {
    const id = (e.target as Element).getAttribute?.('data-id');
    if (!id) return;
    if (onSelect) onSelect(id);
    else nav(id.length === 2 ? `/state/${id}` : `/county/${id}`);
  };

  let tip: React.ReactNode = null;
  if (hover) {
    const isState = hover.id.length === 2;
    const name = isState ? atlas.states[hover.id]?.name : atlas.index[hover.id] !== undefined ? countyLabel(atlas, atlas.index[hover.id]) : hover.id;
    const v = valueOf(hover.id);
    const wrapW = wrapRef.current?.clientWidth ?? 800;
    tip = (
      <div className="map-tip" style={{ left: Math.min(hover.x + 14, wrapW - 230), top: hover.y + 14 }}>
        <strong>{name}</strong>
        {categorical && !isState && atlas.index[hover.id] !== undefined ? (
          <div>{categorical.label(atlas.index[hover.id])}</div>
        ) : (
          <div>
            {m?.label}: <b>{fmt(m, v, { unit: true })}</b>
          </div>
        )}
        {!isState && atlas.index[hover.id] !== undefined && metric !== 'population' && (
          <div className="muted">Population: {fmt(atlas.metricByKey.population, atlas.counties.values.population[atlas.index[hover.id]])}</div>
        )}
        <div className="muted small">Click for full profile</div>
      </div>
    );
  }

  return (
    <div className="map-wrap" ref={wrapRef} style={{ height }}>
      {title && <div className="map-title">{title}</div>}
      <div className="map-controls">
        <button onClick={() => zoomBy(1.6)} aria-label="Zoom in">+</button>
        <button onClick={() => zoomBy(1 / 1.6)} aria-label="Zoom out">−</button>
        <button onClick={reset} aria-label="Reset zoom" title="Reset">⟲</button>
      </div>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="us-map" onMouseMove={onMove} onMouseLeave={() => setHover(null)} onClick={onClick} role="img" aria-label={`Map of ${m?.label}`}>
        <g ref={gRef}>
          <Paths shapes={shapes} fills={fills} stroke={effMode === 'state' ? '#fff' : 'rgba(255,255,255,0.55)'} strokeWidth={effMode === 'state' ? 0.8 : 0.25} />
          <path d={borders} fill="none" stroke="#fff" strokeWidth={state ? 1.5 : 0.9} vectorEffect="non-scaling-stroke" pointerEvents="none" />
          {state && <path d={borders} fill="none" stroke="#1b1b1b" strokeWidth={1} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
          {hover && <path d={shapes.find((s) => s.id === hover.id)?.d} fill="none" stroke="#1b1b1b" strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
          {hl.map((d, i) => (
            <path key={i} d={d} fill="none" stroke="#1b1b1b" strokeWidth={2.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />
          ))}
        </g>
      </svg>
      {tip}
      {showLegend && (
        <div className="legend">
          {categorical ? (
            categorical.legend.map((l) => (
              <span key={l.label} className="legend-cat">
                <i style={{ background: l.color }} />
                {l.label}
              </span>
            ))
          ) : (
            <>
              <span className="legend-label">{m?.label}{m?.unit && !['score', 'people', 'USD', '%'].includes(m.unit) ? ` (${m.unit})` : ''}</span>
              <div className="legend-scale">
                {scale.colors.map((c, i) => (
                  <div key={i} className="legend-bin">
                    <i style={{ background: c }} />
                    <span>{i === 0 ? fmt(m, scale.min, { compact: true }) : fmt(m, scale.thresholds[i - 1], { compact: true })}</span>
                  </div>
                ))}
                <div className="legend-bin nodata">
                  <i style={{ background: NO_DATA }} />
                  <span>No data</span>
                </div>
              </div>
            </>
          )}
          <span className="legend-hint">Drag to pan · Shift + scroll to zoom</span>
        </div>
      )}
    </div>
  );
}
