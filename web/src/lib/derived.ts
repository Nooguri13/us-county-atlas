import type { Atlas } from './data';
import { clean, percentileRank, zMatrix } from './stats';

const sortedCache = new WeakMap<Atlas, Record<string, number[]>>();
export function sortedValues(a: Atlas, key: string) {
  let c = sortedCache.get(a);
  if (!c) sortedCache.set(a, (c = {}));
  if (!c[key]) c[key] = clean(a.counties.values[key]).sort((x, y) => x - y);
  return c[key];
}

/** National percentile (0-100) of a value among counties. */
export function pct(a: Atlas, key: string, v: number | null | undefined) {
  if (v === null || v === undefined) return NaN;
  return percentileRank(sortedValues(a, key), v);
}

/** "Goodness" percentile: high = favorable, flipping metrics where lower is better. */
export function goodPct(a: Atlas, key: string, v: number | null | undefined) {
  const p = pct(a, key, v);
  return a.metricByKey[key].higherIsBetter === false ? 100 - p : p;
}

export const RADAR_DIMS: { key: string; label: string }[] = [
  { key: 'income', label: 'Income' },
  { key: 'unemployment', label: 'Employment' },
  { key: 'crash_deaths', label: 'Road safety' },
  { key: 'life_expectancy', label: 'Longevity' },
  { key: 'pm25', label: 'Clean air' },
  { key: 'hazard_risk', label: 'Hazard safety' },
  { key: 'hs_completion', label: 'Education' },
  { key: 'broadband', label: 'Broadband' },
  { key: 'uninsured', label: 'Insured' },
  { key: 'child_poverty', label: 'Child prosperity' },
];

/** Composite well-being score (0-100) from direction-aware percentiles of featured factors. */
export function compositeScores(a: Atlas) {
  const keys = a.featured.filter((m) => m.higherIsBetter !== null).map((m) => m.key);
  return Array.from({ length: a.n }, (_, i) => {
    const ps = keys.map((k) => goodPct(a, k, a.counties.values[k][i])).filter((x) => Number.isFinite(x));
    return ps.length >= keys.length * 0.7 ? ps.reduce((s, x) => s + x, 0) / ps.length : null;
  });
}

const simCache = new WeakMap<Atlas, number[][]>();
export const SIM_KEYS = ['density', 'income', 'unemployment', 'child_poverty', 'life_expectancy', 'obesity', 'smoking', 'uninsured', 'broadband', 'hs_completion', 'pct_rural', 'pct_65plus', 'hazard_risk', 'pm25', 'avg_pay'];
export function similarCounties(a: Atlas, i: number, k = 6) {
  let rows = simCache.get(a);
  if (!rows) {
    const cols = SIM_KEYS.map((key) => a.counties.values[key].map((v) => (v === null ? null : key === 'density' ? Math.log10(v + 1) : v)));
    rows = zMatrix(cols).rows;
    simCache.set(a, rows);
  }
  const me = rows[i];
  return rows
    .map((r, j) => ({ j, d: r.reduce((s, x, t) => s + (x - me[t]) ** 2, 0) }))
    .filter((x) => x.j !== i)
    .sort((x, y) => x.d - y.d)
    .slice(0, k);
}
