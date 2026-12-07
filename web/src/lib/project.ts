import { geoIdentity, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Atlas } from './data';
import type { Places } from './places';

let cache: { key: unknown; xy: Float64Array } | null = null;

/** City positions in raw TopoJSON coordinates, via a per-state affine fit of county lon/lat to projected county centroids. */
export function cityTopoXY(atlas: Atlas, topo: any, places: Places): Float64Array {
  if (cache && cache.key === places) return cache.xy;
  const path = geoPath(geoIdentity());
  const cen: Record<string, [number, number]> = {};
  ((feature(topo, topo.objects.counties) as any).features as any[]).forEach((f) => { cen[String(f.id).padStart(5, '0')] = path.centroid(f) as [number, number]; });
  const fits: Record<string, number[] | null> = {};
  const fitState = (st: string) => {
    if (st in fits) return fits[st];
    const pts: [number, number, number, number][] = [];
    atlas.counties.fips.forEach((f, i) => { if (f.startsWith(st) && cen[f]) pts.push([atlas.counties.lon[i] as number, atlas.counties.lat[i] as number, cen[f][0], cen[f][1]]); });
    if (pts.length < 4) return (fits[st] = null);
    const solve = (k: 2 | 3) => {
      const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
      for (const p of pts) { const r = [p[0], p[1], 1]; for (let a = 0; a < 3; a++) { b[a] += r[a] * p[k]; for (let c = 0; c < 3; c++) M[a][c] += r[a] * r[c]; } }
      const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
      const D = det(M);
      return [0, 1, 2].map((c) => det(M.map((row, r) => row.map((x, j) => (j === c ? b[r] : x)))) / D);
    };
    return (fits[st] = [...solve(2), ...solve(3)]);
  };
  const xy = new Float64Array(places.n * 2).fill(NaN);
  for (let i = 0; i < places.n; i++) {
    const st = places.geoid[i].slice(0, 2), lon = places.lon[i], lat = places.lat[i];
    const f = fitState(st);
    if (f) { xy[2 * i] = f[0] * lon + f[1] * lat + f[2]; xy[2 * i + 1] = f[3] * lon + f[4] * lat + f[5]; }
    else { const c = places.county[i] && cen[places.county[i]!]; if (c) { xy[2 * i] = c[0]; xy[2 * i + 1] = c[1]; } }
  }
  cache = { key: places, xy };
  return xy;
}
