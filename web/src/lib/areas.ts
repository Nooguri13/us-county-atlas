import { countyLabel, type Atlas, type Fmt, type Val } from './data';
import { goodPct } from './derived';
import { placeGoodPct, placeLabel, type Places } from './places';

export type Level = 'city' | 'county' | 'state';
export interface AMetric { key: string; label: string; category: string; fmt: Fmt; higherIsBetter: boolean | null; source: string; unit?: string; description?: string }
export interface Area { ref: string; level: Level; id: string; i: number; name: string; sub: string; link: string; pop: Val; counties: number[] }

export const LEVEL_LABEL: Record<Level, string> = { city: 'Cities & towns', county: 'Counties', state: 'States' };

export function parseRef(ref: string | null | undefined, a: Atlas, p: Places | null): Area | null {
  if (!ref) return null;
  const [t, id] = ref.split(':');
  if (t === 'c' && a.index[id] !== undefined) {
    const i = a.index[id];
    return { ref, level: 'county', id, i, name: countyLabel(a, i), sub: a.states[a.stateOf[i]].name, link: `/county/${id}`, pop: a.counties.values.population[i], counties: [i] };
  }
  if (t === 's' && a.states[id]) {
    const S = a.states[id];
    return { ref, level: 'state', id, i: a.stateList.indexOf(id), name: S.name, sub: `${S.region} region`, link: `/state/${id}`, pop: S.values.population, counties: a.counties.fips.map((_, i) => i).filter((i) => a.stateOf[i] === id) };
  }
  if (t === 'p' && p && p.index[id] !== undefined) {
    const i = p.index[id];
    const ci = p.county[i] ? a.index[p.county[i]!] : undefined;
    return { ref, level: 'city', id, i, name: placeLabel(p, i, (s) => a.states[s]?.abbr || s), sub: ci !== undefined ? countyLabel(a, ci) : a.states[id.slice(0, 2)]?.name || '', link: `/city/${id}`, pop: p.values.population[i], counties: ci !== undefined ? [ci] : [] };
  }
  return null;
}

export function levelMetrics(level: Level, a: Atlas, p: Places | null): AMetric[] {
  if (level === 'city') return (p?.metrics || []) as AMetric[];
  return a.metrics as unknown as AMetric[];
}

export function headlineKeys(level: Level, a: Atlas, p: Places | null): string[] {
  if (level === 'city') return (p?.metrics || []).filter((m) => m.higherIsBetter !== null).map((m) => m.key);
  return a.featured.filter((m) => m.higherIsBetter !== null).map((m) => m.key);
}

export function areaValue(x: Area, key: string, a: Atlas, p: Places | null): Val {
  if (x.level === 'city') return p?.values[key]?.[x.i] ?? null;
  if (x.level === 'county') return a.counties.values[key]?.[x.i] ?? null;
  return a.states[x.id].values[key] ?? null;
}

export function statePct(a: Atlas, key: string, v: Val) {
  if (v === null || v === undefined) return NaN;
  const vals = a.stateList.map((s) => a.states[s].values[key]).filter((x): x is number => x !== null && x !== undefined).sort((x, y) => x - y);
  const r = vals.filter((x) => x < v).length / Math.max(1, vals.length - 1) * 100;
  const m = a.metricByKey[key];
  return !m || m.higherIsBetter === null ? r : m.higherIsBetter ? r : 100 - r;
}

export function areaPct(x: Area, key: string, a: Atlas, p: Places | null) {
  const v = areaValue(x, key, a, p);
  if (x.level === 'city') return p ? placeGoodPct(p, key, v) : NaN;
  if (x.level === 'county') return goodPct(a, key, v);
  return statePct(a, key, v);
}

export function diffText(m: AMetric, va: Val, vb: Val, nameA: string) {
  if (va === null || vb === null) return '';
  if (m.fmt === 'pct') { const d = va - vb; return Math.abs(d) < 0.05 ? 'Even' : `${nameA} ${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} pts`; }
  if (vb === 0 || va === 0) return '';
  const r = va / vb;
  if (r >= 1.5) return `${nameA} ${r.toFixed(1)}× higher`;
  if (r <= 1 / 1.5) return `${nameA} ${(1 / r).toFixed(1)}× lower`;
  const d = (r - 1) * 100;
  return Math.abs(d) < 0.5 ? 'Even' : `${nameA} ${Math.abs(d).toFixed(0)}% ${d > 0 ? 'higher' : 'lower'}`;
}
