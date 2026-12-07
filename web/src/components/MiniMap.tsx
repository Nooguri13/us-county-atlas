import { useEffect, useMemo, useRef } from 'react';
import { geoIdentity, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import { useAtlas } from '../lib/data';
import { NO_DATA, quantileScale, schemeFor } from '../lib/colors';

const W = 975, H = 610;
let cache: { topo: unknown; shapes: { i: number | undefined; p: Path2D }[]; borders: Path2D; proj: any } | null = null;

export function getMapShapes(atlas: any, topo: any) {
  if (cache && cache.topo === topo) return cache;
  const objs = topo.objects as any;
  const counties = (feature(topo, objs.counties) as any).features as any[];
  const states = (feature(topo, objs.states) as any).features as any[];
  const proj = geoIdentity().reflectY(true).fitExtent([[4, 4], [W - 4, H - 4]], { type: 'FeatureCollection', features: states } as any);
  const path = geoPath(proj);
  const shapes = counties.map((f) => ({ i: atlas.index[String(f.id).padStart(5, '0')] as number | undefined, p: new Path2D(path(f) || '') }));
  const borders = new Path2D(path(mesh(topo, objs.states, (a: any, b: any) => a !== b) as any) || '');
  cache = { topo, shapes, borders, proj };
  return cache;
}

function useShapes() {
  const { atlas, topo } = useAtlas();
  return useMemo(() => getMapShapes(atlas, topo), [atlas, topo]);
}

/** Lightweight canvas county map for small multiples and backgrounds. */
export interface MapPoint { x: number; y: number; color: string; r: number; label?: string }

export default function MiniMap({ metric, colors, scheme = 'auto', borderColor = '#ffffff', background, points }: { metric?: string; colors?: (string | null)[]; scheme?: string; borderColor?: string; background?: string; points?: MapPoint[] }) {
  const { atlas } = useAtlas();
  const ref = useRef<HTMLCanvasElement>(null);
  const { shapes, borders, proj } = useShapes();
  const fills = useMemo(() => {
    if (colors) return colors;
    const m = atlas.metricByKey[metric!];
    const v = atlas.counties.values[metric!];
    const sc = quantileScale(v, schemeFor(m, scheme));
    return v.map((x) => sc.color(x));
  }, [atlas, metric, colors, scheme]);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = c.clientWidth || 300;
      c.width = w * dpr; c.height = (w * H / W) * dpr;
      const ctx = c.getContext('2d')!;
      ctx.setTransform((c.width) / W, 0, 0, (c.height) / H, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, W, H); }
      for (const s of shapes) { ctx.fillStyle = s.i === undefined ? NO_DATA : fills[s.i] ?? NO_DATA; ctx.fill(s.p); }
      ctx.strokeStyle = borderColor; ctx.lineWidth = 0.8 * W / (w || W) * 1.2; ctx.stroke(borders);
      if (points) {
        for (const pt of points) {
          const q = proj([pt.x, pt.y]); if (!q || !Number.isFinite(q[0])) continue;
          ctx.beginPath(); ctx.arc(q[0], q[1], pt.r, 0, Math.PI * 2); ctx.fillStyle = pt.color; ctx.fill();
          ctx.lineWidth = 1.2; ctx.strokeStyle = '#fff'; ctx.stroke();
        }
        ctx.font = 'bold 11px Public Sans, sans-serif'; ctx.fillStyle = '#0b1d36';
        for (const pt of points) { if (!pt.label) continue; const q = proj([pt.x, pt.y]); if (!q) continue; ctx.fillText(pt.label, q[0] + pt.r + 2, q[1] + 4); }
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    return () => ro.disconnect();
  }, [shapes, borders, fills, borderColor, background, points, proj]);
  return <canvas ref={ref} style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: 'block' }} />;
}
