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
import { placeLabel, placePct, type Places } from '../lib/places';
import { cityTopoXY } from '../lib/project';
import * as chroma from 'd3-scale-chromatic';

const W = 975, H = 610;

export interface Map3DProps { metric: string; height?: number; autoRotate?: boolean; exaggeration?: number; heightMode?: 'rank' | 'value'; dark?: boolean; places?: Places | null; cityMetric?: string | null; focus?: string | null }

export default function Map3D({ metric, height = 560, autoRotate = false, exaggeration = 1, heightMode = 'rank', dark = true, places = null, cityMetric = null, focus }: Map3DProps) {
  const { atlas, topo } = useAtlas();
  const nav = useNavigate();
  const wrap = useRef<HTMLDivElement>(null);
  const st = useRef<any>({});
  const [hover, setHover] = useState<{ i: number; x: number; y: number; city?: boolean } | null>(null);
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
    return { items, borderPts: new Float32Array(pts), P };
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
      const objs: THREE.Object3D[] = st.current.cityMesh ? [st.current.cityMesh, ...meshes] : meshes;
      const hit = ray.intersectObjects(objs, false)[0];
      if (!hit) return null;
      if (hit.object === st.current.cityMesh) return { city: true, i: hit.instanceId as number, o: null };
      return { city: false, i: hit.object.userData.i as number | undefined, o: hit.object as THREE.Mesh };
    };
    const onMove = (e: PointerEvent) => {
      if (e.buttons) return;
      const h = pick(e);
      const o = h?.o || null;
      if (hovered && hovered !== o) (hovered.material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
      hovered = o;
      const r = el.getBoundingClientRect();
      if (h && h.city && h.i !== undefined) { setHover({ i: h.i, x: e.clientX - r.left, y: e.clientY - r.top, city: true }); el.style.cursor = 'pointer'; }
      else if (o && h && h.i !== undefined && !st.current.cityMesh) { (o.material as THREE.MeshStandardMaterial).emissive.setHex(0x553300); setHover({ i: h.i, x: e.clientX - r.left, y: e.clientY - r.top }); el.style.cursor = 'pointer'; }
      else { setHover(null); el.style.cursor = 'grab'; }
    };
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) { const h = pick(e); if (h && h.i !== undefined) (h.city ? st.current.onPickCity : st.current.cityMesh ? null : st.current.onPick)?.(h.i); } };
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
      const f = st.current.fly;
      if (f) {
        const k = Math.min(1, (performance.now() - f.t) / 2400), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        camera.position.lerpVectors(f.p0, f.p1, e); controls.target.lerpVectors(f.q0, f.q1, e);
        if (k >= 1) st.current.fly = null;
      }
      controls.autoRotate = !!st.current.autoRotate && !st.current.fly; controls.autoRotateSpeed = 0.8;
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
  useEffect(() => {
    const { camera, controls, meshes } = st.current;
    if (!camera || focus === undefined) return;
    let q1 = new THREE.Vector3(0, -20, 0), p1 = new THREE.Vector3(0, -980, 760);
    if (focus) {
      const idx = atlas.index[focus];
      const mm = (meshes as THREE.Mesh[]).find((x) => x.userData.i === idx);
      if (mm) {
        mm.geometry.computeBoundingBox();
        const c = new THREE.Vector3(); mm.geometry.boundingBox!.getCenter(c);
        q1 = new THREE.Vector3(c.x, c.y, 0);
        p1 = new THREE.Vector3(c.x + 80, c.y - 460, 400);
      }
    }
    st.current.fly = { t: performance.now(), p0: camera.position.clone(), p1, q0: controls.target.clone(), q1 };
  }, [focus, geo, atlas]);
  useEffect(() => { st.current.onPick = (i: number) => nav(`/county/${atlas.counties.fips[i]}`); st.current.onPickCity = (i: number) => places && nav(`/city/${places.geoid[i]}`); }, [nav, atlas, places]);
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
    if (cityMetric) {
      meshes.forEach((mm) => (mm.material as THREE.MeshStandardMaterial).color.set(dark ? '#1c3456' : '#d5dce5'));
      st.current.anim = { t0: performance.now(), from: meshes.map((mm) => mm.scale.z), to: meshes.map(() => 0.6) };
      return;
    }
    const to = meshes.map((mm) => {
      const i = mm.userData.i as number | undefined;
      const x = i === undefined ? null : v[i];
      (mm.material as THREE.MeshStandardMaterial).color.set(sc.color(x));
      if (x === null) return 0.4;
      const t = heightMode === 'value' ? (x - vmin) / (vmax - vmin || 1) : (pct(atlas, metric, x) || 0) / 100;
      return 0.6 + Math.max(0, t) * maxH;
    });
    st.current.anim = { t0: performance.now(), from: meshes.map((mm) => mm.scale.z), to };
  }, [metric, atlas, exaggeration, heightMode, geo, cityMetric, dark]);

  // City spikes
  useEffect(() => {
    const { scene } = st.current;
    if (!scene) return;
    if (st.current.cityMesh) { scene.remove(st.current.cityMesh); st.current.cityMesh.geometry.dispose(); st.current.cityMesh.material.dispose(); st.current.cityMesh = null; }
    if (!cityMetric || !places) return;
    const xy = cityTopoXY(atlas, topo, places);
    const v = places.values[cityMetric];
    const m = places.metricByKey[cityMetric];
    const pop = places.values.population;
    const sc = quantileScale(v, m.higherIsBetter === false ? chroma.interpolateYlOrRd : (t) => chroma.interpolatePlasma(0.25 + t * 0.75));
    const geom = new THREE.CylinderGeometry(1, 1, 1, 8); geom.rotateX(Math.PI / 2); geom.translate(0, 0, 0.5);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1, emissive: 0x222222 });
    const im = new THREE.InstancedMesh(geom, mat, places.n);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    const isPop = cityMetric === 'population';
    const lmin = Math.log(2500), lmax = Math.log(8.5e6);
    const maxH = 110 * exaggeration;
    for (let i = 0; i < places.n; i++) {
      const x = v[i];
      if (!Number.isFinite(xy[2 * i]) || x === null) { m4.makeScale(0.0001, 0.0001, 0.0001); im.setMatrixAt(i, m4); continue; }
      const p2 = geo.P([xy[2 * i], xy[2 * i + 1]]);
      const t = isPop ? (Math.log(Math.max(2500, x)) - lmin) / (lmax - lmin) : (placePct(places, cityMetric, x) || 0) / 100;
      const h = 0.8 + Math.pow(Math.max(0, t), isPop ? 1.6 : 1.3) * maxH;
      const rad = 0.45 + Math.min(2.6, Math.sqrt((pop[i] ?? 2500) / 2500) * 0.12);
      m4.makeScale(rad, rad, h); m4.setPosition(p2.x, p2.y, 0.7);
      im.setMatrixAt(i, m4); im.setColorAt(i, col.set(sc.color(x)));
    }
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    scene.add(im); st.current.cityMesh = im;
  }, [cityMetric, places, geo, exaggeration, atlas, topo]);

  const m = atlas.metricByKey[metric];
  return (
    <div className={`map3d ${dark ? 'dark' : ''}`} style={{ height }}>
      <div ref={wrap} className="map3d-canvas" />
      {!ok && <div className="map3d-msg">3D view needs WebGL, which this browser doesn't support.</div>}
      <div className="map3d-hint">Drag to rotate · Right-drag to pan · Scroll to zoom · Click {cityMetric ? 'a city' : 'a county'} to open it</div>
      {hover && hover.city && places && cityMetric && (
        <div className="map-tip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          <b>{placeLabel(places, hover.i, (s) => atlas.states[s]?.abbr || s)}</b>
          <div>{places.metricByKey[cityMetric].label}: {fmt(places.metricByKey[cityMetric] as any, places.values[cityMetric][hover.i], { unit: true })}</div>
          <div className="small muted">Population {(places.values.population[hover.i] ?? 0).toLocaleString()} · click to open</div>
        </div>
      )}
      {hover && !hover.city && (
        <div className="map-tip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          <b>{countyLabel(atlas, hover.i)}</b>
          <div>{m.label}: {fmt(m, atlas.counties.values[metric][hover.i], { unit: true })}</div>
          <div className="small muted">{Number.isFinite(pct(atlas, metric, atlas.counties.values[metric][hover.i])) ? `${Math.round(pct(atlas, metric, atlas.counties.values[metric][hover.i]))}th percentile` : ''}</div>
        </div>
      )}
    </div>
  );
}
