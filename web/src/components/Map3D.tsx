import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { geoIdentity } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { quantileScale, schemeFor } from '../lib/colors';
import { pct } from '../lib/derived';

const W = 975, H = 610;

export interface Map3DProps { metric: string; height?: number; autoRotate?: boolean; exaggeration?: number; heightMode?: 'rank' | 'value'; dark?: boolean }

export default function Map3D({ metric, height = 560, autoRotate = false, exaggeration = 1, heightMode = 'rank', dark = true }: Map3DProps) {
  const { atlas, topo } = useAtlas();
  const nav = useNavigate();
  const wrap = useRef<HTMLDivElement>(null);
  const st = useRef<any>({});
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null);
  const [ok, setOk] = useState(true);

  const geo = useMemo(() => {
    const objs = topo.objects as any;
    const counties = (feature(topo, objs.counties) as any).features as any[];
    const states = (feature(topo, objs.states) as any).features as any[];
    const proj = geoIdentity().reflectY(true).fitExtent([[0, 0], [W, H]], { type: 'FeatureCollection', features: states } as any);
    const P = (c: number[]) => { const p = proj(c as [number, number])!; return new THREE.Vector2(p[0] - W / 2, -(p[1] - H / 2)); };
    const items = counties.map((f) => {
      const polys = f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : [];
      const shapes = polys.map((poly: number[][][]) => {
        const s = new THREE.Shape(poly[0].map(P));
        poly.slice(1).forEach((h) => s.holes.push(new THREE.Path(h.map(P))));
        return s;
      });
      return { i: atlas.index[String(f.id).padStart(5, '0')], geom: new THREE.ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false, curveSegments: 1 }) };
    });
    const border = mesh(topo, objs.states, (a: any, b: any) => a !== b) as any;
    const pts: number[] = [];
    (border.coordinates as number[][][]).forEach((line) => { for (let k = 1; k < line.length; k++) { const a = P(line[k - 1]), b = P(line[k]); pts.push(a.x, a.y, 0.2, b.x, b.y, 0.2); } });
    return { items, borderPts: new Float32Array(pts) };
  }, [atlas, topo]);

  // Scene setup (once)
  useEffect(() => {
    const el = wrap.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { setOk(false); return; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 1, 5000);
    camera.up.set(0, 0, 1);
    camera.position.set(0, -980, 760);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 150; controls.maxDistance = 2000;
    controls.target.set(0, -20, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x334466, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-400, -600, 900); scene.add(sun);
    const base = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.25, H * 1.35), new THREE.MeshStandardMaterial({ color: 0x0e2747, roughness: 1 }));
    base.position.z = -0.5; scene.add(base);
    const group = new THREE.Group(); scene.add(group);
    const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(geo.borderPts, 3));
    const borders = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    scene.add(borders);
    const meshes = geo.items.map((it) => {
      const m = new THREE.Mesh(it.geom, new THREE.MeshStandardMaterial({ color: 0x8899aa, roughness: 0.55, metalness: 0.05 }));
      m.scale.z = 0.5; m.userData.i = it.i; group.add(m); return m;
    });
    const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
    let hovered: THREE.Mesh | null = null, raf = 0, down = { x: 0, y: 0 };
    const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    const pick = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, camera);
      return (ray.intersectObjects(meshes, false)[0]?.object as THREE.Mesh) || null;
    };
    const onMove = (e: PointerEvent) => {
      if (e.buttons) return;
      const o = pick(e);
      if (hovered && hovered !== o) (hovered.material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
      hovered = o;
      if (o && o.userData.i !== undefined) { (o.material as THREE.MeshStandardMaterial).emissive.setHex(0x553300); const r = el.getBoundingClientRect(); setHover({ i: o.userData.i, x: e.clientX - r.left, y: e.clientY - r.top }); el.style.cursor = 'pointer'; }
      else { setHover(null); el.style.cursor = 'grab'; }
    };
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) { const o = pick(e); if (o && o.userData.i !== undefined) st.current.onPick?.(o.userData.i); } };
    const onLeave = () => { setHover(null); if (hovered) (hovered.material as THREE.MeshStandardMaterial).emissive.setHex(0); hovered = null; };
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointerleave', onLeave);
    const loop = () => {
      const a = st.current.anim;
      if (a) {
        const k = Math.min(1, (performance.now() - a.t0) / 900), e = 1 - Math.pow(1 - k, 3);
        meshes.forEach((m, j) => (m.scale.z = a.from[j] + (a.to[j] - a.from[j]) * e));
        if (k >= 1) st.current.anim = null;
      }
      controls.autoRotate = !!st.current.autoRotate; controls.autoRotateSpeed = 0.8;
      controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(loop);
    };
    loop();
    st.current = { ...st.current, meshes, scene, base, borders, renderer, camera, controls };
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      meshes.forEach((m) => (m.material as THREE.Material).dispose()); lineGeo.dispose(); renderer.dispose();
      renderer.domElement.remove();
    };
  }, [geo]);

  useEffect(() => { st.current.autoRotate = autoRotate; }, [autoRotate]);
  useEffect(() => { st.current.onPick = (i: number) => nav(`/county/${atlas.counties.fips[i]}`); }, [nav, atlas]);
  useEffect(() => {
    const { base, borders, renderer } = st.current;
    if (!base) return;
    (base.material as THREE.MeshStandardMaterial).color.setHex(dark ? 0x0e2747 : 0xe9edf2);
    (borders.material as THREE.LineBasicMaterial).color.setHex(dark ? 0xffffff : 0x1b1b1b);
    renderer.setClearColor(0x000000, 0);
  }, [dark, geo]);

  // Recolor + re-height on metric change
  useEffect(() => {
    const meshes: THREE.Mesh[] = st.current.meshes;
    if (!meshes) return;
    const m = atlas.metricByKey[metric];
    const v = atlas.counties.values[metric];
    const sc = quantileScale(v, schemeFor(m, 'auto'));
    const vmax = Math.max(...v.filter((x): x is number => x !== null && Number.isFinite(x)));
    const vmin = Math.min(0, ...v.filter((x): x is number => x !== null && Number.isFinite(x)));
    const maxH = 70 * exaggeration;
    const to = meshes.map((mm) => {
      const i = mm.userData.i as number | undefined;
      const x = i === undefined ? null : v[i];
      (mm.material as THREE.MeshStandardMaterial).color.set(sc.color(x));
      if (x === null) return 0.4;
      const t = heightMode === 'value' ? (x - vmin) / (vmax - vmin || 1) : (pct(atlas, metric, x) || 0) / 100;
      return 0.6 + Math.max(0, t) * maxH;
    });
    st.current.anim = { t0: performance.now(), from: meshes.map((mm) => mm.scale.z), to };
  }, [metric, atlas, exaggeration, heightMode, geo]);

  const m = atlas.metricByKey[metric];
  return (
    <div className={`map3d ${dark ? 'dark' : ''}`} style={{ height }}>
      <div ref={wrap} className="map3d-canvas" />
      {!ok && <div className="map3d-msg">3D view needs WebGL, which this browser doesn't support.</div>}
      <div className="map3d-hint">Drag to rotate · Right-drag to pan · Scroll to zoom · Click a county to open it</div>
      {hover && (
        <div className="map-tip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          <b>{countyLabel(atlas, hover.i)}</b>
          <div>{m.label}: {fmt(m, atlas.counties.values[metric][hover.i], { unit: true })}</div>
          <div className="small muted">{Number.isFinite(pct(atlas, metric, atlas.counties.values[metric][hover.i])) ? `${Math.round(pct(atlas, metric, atlas.counties.values[metric][hover.i]))}th percentile` : ''}</div>
        </div>
      )}
    </div>
  );
}
