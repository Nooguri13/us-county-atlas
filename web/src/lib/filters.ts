import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Atlas } from './data';

export interface Rule { key: string; min: number | null; max: number | null }
export interface Filters { region: string | null; size: string | null; urban: string | null; risk: string | null; rules: Rule[] }

export const SIZES: { value: string; label: string; lo: number; hi: number }[] = [
  { value: 'xs', label: 'Under 10,000', lo: 0, hi: 1e4 },
  { value: 's', label: '10,000 – 50,000', lo: 1e4, hi: 5e4 },
  { value: 'm', label: '50,000 – 250,000', lo: 5e4, hi: 2.5e5 },
  { value: 'l', label: '250,000 – 1 million', lo: 2.5e5, hi: 1e6 },
  { value: 'xl', label: '1 million +', lo: 1e6, hi: Infinity },
];
export const URBAN: { value: string; label: string; lo: number; hi: number }[] = [
  { value: 'urban', label: 'Urban (under 20% rural)', lo: 0, hi: 20 },
  { value: 'mixed', label: 'Mixed (20–50% rural)', lo: 20, hi: 50 },
  { value: 'rural', label: 'Rural (50%+ rural)', lo: 50, hi: 101 },
];
export const RISK = ['Very High', 'Relatively High', 'Relatively Moderate', 'Relatively Low', 'Very Low'];

const num = (s: string) => (s === '' ? null : Number.isFinite(Number(s)) ? Number(s) : null);

export function decode(sp: URLSearchParams): Filters {
  return {
    region: sp.get('rg'), size: sp.get('sz'), urban: sp.get('ur'), risk: sp.get('rk'),
    rules: (sp.get('r') || '').split(',').filter(Boolean).map((t) => { const [key, a = '', b = ''] = t.split('~'); return { key, min: num(a), max: num(b) }; }),
  };
}

export function encode(sp: URLSearchParams, f: Filters) {
  const p = new URLSearchParams(sp);
  const put = (k: string, v: string | null) => (v ? p.set(k, v) : p.delete(k));
  put('rg', f.region); put('sz', f.size); put('ur', f.urban); put('rk', f.risk);
  put('r', f.rules.map((r) => `${r.key}~${r.min ?? ''}~${r.max ?? ''}`).join(','));
  return p;
}

export function activeCount(f: Filters) {
  return [f.region, f.size, f.urban, f.risk].filter(Boolean).length + f.rules.filter((r) => r.min !== null || r.max !== null).length;
}

export function applyFilters(a: Atlas, f: Filters, idx: number[]) {
  if (!activeCount(f)) return idx;
  const V = a.counties.values;
  const sz = SIZES.find((s) => s.value === f.size);
  const ur = URBAN.find((s) => s.value === f.urban);
  const rules = f.rules.filter((r) => a.metricByKey[r.key] && (r.min !== null || r.max !== null));
  return idx.filter((i) => {
    if (f.region && a.regionOf[i] !== f.region) return false;
    if (sz) { const p = V.population[i] ?? 0; if (p < sz.lo || p >= sz.hi) return false; }
    if (ur) { const r = V.pct_rural[i]; if (r === null || r < ur.lo || r >= ur.hi) return false; }
    if (f.risk && a.counties.riskRating[i] !== f.risk) return false;
    for (const r of rules) { const v = V[r.key][i]; if (v === null || (r.min !== null && v < r.min) || (r.max !== null && v > r.max)) return false; }
    return true;
  });
}

export function maskOf(a: Atlas, sel: number[]) {
  const m = new Array<boolean>(a.n).fill(false);
  sel.forEach((i) => (m[i] = true));
  return m;
}

export function useFilters() {
  const [sp, setSp] = useSearchParams();
  const f = useMemo(() => decode(sp), [sp]);
  const setF = (nf: Filters) => setSp(encode(sp, nf), { replace: true });
  return [f, setF] as const;
}

export const EMPTY: Filters = { region: null, size: null, urban: null, risk: null, rules: [] };
