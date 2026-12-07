import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { scaleQuantile } from 'd3-scale';
import { interpolateYlGnBu, interpolateInferno } from 'd3-scale-chromatic';

export interface Hex { q: number; r: number; n: number; med: number | null; tot: number; top: string; sale: number | null; g: Record<string, [number, number | null, number]> }
export interface HexData { size: number; hexes: Hex[] }
export type HexMetric = 'med' | 'n' | 'sale' | 'top' | 'dens';
export const hexAcres = (size: number) => 1.5 * Math.sqrt(3) * size * size / 4046.86;

const usd = (v: number | null | undefined) => v == null ? '—' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : '$' + Math.round(v / 1000) + 'K';
const center = (h: Hex, s: number) => [s * 1.5 * h.q, s * Math.sqrt(3) * (h.r + h.q / 2)];

function useHexColors(data: HexData, grp: string, metric: HexMetric, cc: (c: string) => string, dark = false) {
  return useMemo(() => {
    const val = (h: Hex): number | null => {
      if (metric === 'top') return null;
      if (metric === 'sale') return grp === 'All' || grp === 'Single-family' ? h.sale : null;
      const ac = hexAcres(data.size);
      if (grp === 'All') return metric === 'n' ? h.n : metric === 'dens' ? h.tot / ac : h.med;
      const g = h.g[grp]; if (!g) return null;
      return metric === 'n' ? g[0] : metric === 'dens' ? (g[0] >= 5 ? g[2] / ac : null) : g[1];
    };
    const shown = data.hexes.filter((h) => metric === 'top' || val(h) != null);
    const vals = shown.map(val).filter((v): v is number => v != null);
    const ramp = dark ? (t: number) => interpolateInferno(0.15 + 0.85 * t) : interpolateYlGnBu;
    const sc = scaleQuantile<string>().domain(vals).range([0.15, 0.28, 0.41, 0.54, 0.67, 0.8, 0.93].map(ramp));
    const sorted = [...vals].sort((a, b) => a - b);
    const rank = (v: number) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; } return sorted.length ? lo / sorted.length : 0; };
    const color = (h: Hex) => metric === 'top' ? cc(h.top) : sc(val(h)!);
    return { shown, val, color, rank, sc };
  }, [data, grp, metric, cc, dark]);
}

export function HexMap({ data, grp, metric, cc, keep }: { data: HexData; grp: string; metric: HexMetric; cc: (c: string) => string; keep?: (h: Hex) => boolean }) {
  const s = data.size;
  const { shown, val, color, sc } = useHexColors(data, grp, metric, cc);
  const fv = (v: number) => metric === 'n' ? Math.round(v).toLocaleString() : usd(v) + (metric === 'dens' ? '/ac' : '');
  const [hov, setHov] = useState<Hex | null>(null);
  const b = useMemo(() => { const cs = data.hexes.map((h) => center(h, s)); const xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]); return [Math.min(...xs) - s, Math.min(...ys) - s, Math.max(...xs) + s, Math.max(...ys) + s]; }, [data, s]);
  const pts = (h: Hex) => { const [cx, cy] = center(h, s); return Array.from({ length: 6 }, (_, i) => `${(cx + s * Math.cos(i * Math.PI / 3)).toFixed(0)},${(-(cy + s * Math.sin(i * Math.PI / 3))).toFixed(0)}`).join(' '); };
  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`${b[0]} ${-b[3]} ${b[2] - b[0]} ${b[3] - b[1]}`} style={{ width: '100%', height: 'auto', maxHeight: 640, display: 'block', background: 'var(--surface-alt, #f1f4f8)', borderRadius: 10 }}>
        {shown.map((h) => <polygon key={h.q + ',' + h.r} points={pts(h)} fill={keep && !keep(h) ? 'rgba(140,150,165,.22)' : color(h)} stroke={hov === h ? '#d83933' : 'rgba(255,255,255,.35)'} strokeWidth={hov === h ? 60 : 12} onMouseEnter={() => setHov(h)} onMouseLeave={() => setHov(null)} />)}
      </svg>
      {metric !== 'top' && sc.quantiles().length > 0 && <div className="jx-legend">{sc.range().map((c, i) => <span key={c}><i style={{ background: c }} />{i === 0 ? '< ' + fv(sc.quantiles()[0]) : i === sc.range().length - 1 ? '≥ ' + fv(sc.quantiles()[i - 1]) : fv(sc.quantiles()[i - 1]) + '–' + fv(sc.quantiles()[i])}</span>)}</div>}
      {hov && <div className="jx-tip"><b>{hov.n.toLocaleString()} parcels in this hexagon</b><span>Median just value {usd(hov.med)}</span>{hov.sale != null && <span>Single-family 2024–26 median sale {usd(hov.sale)}</span>}<span>Value density {usd(hov.tot / hexAcres(s))} per acre</span><span>Most common use: {hov.top}</span>{grp !== 'All' && <span>{grp}: {(hov.g[grp]?.[0] ?? 0).toLocaleString()} parcels{metric !== 'n' && val(hov) != null && metric !== 'top' ? ` · ${usd(val(hov))}` : ''}</span>}</div>}
    </div>
  );
}

export function Hex3D({ data, grp, metric, cc, height = 560, bg = false }: { data: HexData; grp: string; metric: HexMetric; cc: (c: string) => string; height?: number; bg?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ok, setOk] = useState(true);
  const { shown, val, color, rank } = useHexColors(data, grp, metric, cc, true);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { setOk(false); return; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio)); renderer.setClearColor(0x07111f, bg ? 0 : 1); el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1000);
    camera.position.set(0, 55, 45);
    const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = bg ? 0.9 : 0.6; controls.enabled = !bg; if (bg) camera.position.set(6, 42, 62); controls.maxPolarAngle = Math.PI / 2.1;
    scene.add(new THREE.AmbientLight(0xffffff, 0.75)); const dl = new THREE.DirectionalLight(0xffffff, 1.1); dl.position.set(20, 40, 10); scene.add(dl);
    const s = data.size / 1000;
    const cs = shown.map((h) => center(h, data.size).map((v) => v / 1000));
    const mx = cs.reduce((a, c) => a + c[0], 0) / (cs.length || 1), my = cs.reduce((a, c) => a + c[1], 0) / (cs.length || 1);
    const geo = new THREE.CylinderGeometry(s * 0.92, s * 0.92, 1, 6); geo.translate(0, 0.5, 0); geo.rotateY(Math.PI / 6);
    const mat = new THREE.MeshLambertMaterial();
    const mesh = new THREE.InstancedMesh(geo, mat, shown.length);
    const m = new THREE.Matrix4(), col = new THREE.Color();
    shown.forEach((h, i) => {
      const v = val(h); const t = metric === 'top' ? Math.min(1, Math.log10(h.n) / 3) : v != null ? rank(v) : 0;
      m.makeScale(1, 0.15 + t * t * 9, 1); m.setPosition(cs[i][0] - mx, 0, -(cs[i][1] - my)); mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, col.set(color(h)));
    });
    scene.add(mesh);
    const resize = () => { const w = el.clientWidth; renderer.setSize(w, height); camera.aspect = w / height; camera.updateProjectionMatrix(); };
    resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    let raf = 0; const loop = () => { controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(loop); }; loop();
    const stop = () => { controls.autoRotate = false; }; renderer.domElement.addEventListener('pointerdown', stop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); geo.dispose(); mat.dispose(); renderer.dispose(); el.removeChild(renderer.domElement); };
  }, [shown, val, color, rank, metric, data, height, bg]);
  if (!ok) return <p className="muted">3D needs WebGL, which this browser doesn't support.</p>;
  return <div ref={ref} style={{ width: '100%', height, borderRadius: bg ? 0 : 10, overflow: 'hidden' }} />;
}
