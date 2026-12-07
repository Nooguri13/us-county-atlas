import { useEffect, useState } from 'react';

export type TV = number | null;
export interface SeriesMeta { key: string; label: string; unit: string; format: 'int' | 'usd' | 'usdk' | 'pct1' | 'num1'; source: string; start: number; end: number; counties: number }
export interface Series extends Omit<SeriesMeta, 'start' | 'end' | 'counties'> { years: number[]; us: TV[] | null; states: Record<string, TV[] | null>; counties: (TV[] | null)[] }

export const METRIC_TO_SERIES: Record<string, string> = {
  population: 'population', density: 'population', income: 'per_capita_income', avg_pay: 'per_capita_income', child_poverty: 'per_capita_income',
  unemployment: 'unemployment_rate', employment: 'employment', job_growth: 'employment', establishments: 'employment',
  crash_deaths: 'crash_rate', alcohol_driving: 'crash_rate', injury_deaths: 'crash_rate', traffic_volume: 'crash_deaths_total'
};

const cache = new Map<string, Promise<any>>();
const load = <T,>(path: string): Promise<T> => {
  if (!cache.has(path)) cache.set(path, fetch(path).then((r) => { if (!r.ok) throw new Error(path); return r.json(); }));
  return cache.get(path)!;
};

export function useSeriesIndex() {
  const [idx, setIdx] = useState<SeriesMeta[] | null>(null);
  useEffect(() => { load<SeriesMeta[]>(`${import.meta.env.BASE_URL}data/ts/index.json`).then(setIdx).catch(() => setIdx([])); }, []);
  return idx;
}

export function useSeries(key: string | null | undefined) {
  const [s, setS] = useState<Series | null>(null);
  useEffect(() => {
    if (!key) return setS(null);
    let live = true;
    load<Series>(`${import.meta.env.BASE_URL}data/ts/${key}.json`).then((d) => live && setS(d)).catch(() => live && setS(null));
    return () => { live = false; };
  }, [key]);
  return s && s.key === key ? s : null;
}

export function fmtTS(s: { format: string }, v: TV | undefined, compact = false): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const c = (x: number) => { const a = Math.abs(x); return a >= 1e12 ? (x / 1e12).toFixed(1) + 'T' : a >= 1e9 ? (x / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (x / 1e6).toFixed(1) + 'M' : a >= 1e4 ? (x / 1e3).toFixed(1) + 'K' : Math.round(x).toLocaleString(); };
  switch (s.format) {
    case 'int': return compact ? c(v) : Math.round(v).toLocaleString();
    case 'usd': return '$' + (compact ? c(v) : Math.round(v).toLocaleString());
    case 'usdk': return '$' + c(v * 1000);
    case 'pct1': return v.toFixed(1) + '%';
    default: return v.toFixed(1);
  }
}

export const isRate = (s: { format: string }) => s.format === 'pct1' || s.format === 'num1';

export function firstLast(arr: TV[] | null | undefined, years: number[]) {
  if (!arr) return null;
  let a = -1, b = -1;
  arr.forEach((v, i) => { if (v !== null) { if (a < 0) a = i; b = i; } });
  if (a < 0) return null;
  return { y0: years[a], v0: arr[a]!, y1: years[b], v1: arr[b]!, i0: a, i1: b };
}

export function changeText(s: Series, arr: TV[] | null | undefined) {
  const fl = firstLast(arr, s.years);
  if (!fl) return '';
  if (isRate(s)) { const d = fl.v1 - fl.v0; return `${d >= 0 ? '+' : ''}${d.toFixed(1)} ${s.format === 'pct1' ? 'pts' : ''} since ${fl.y0}`; }
  if (!fl.v0) return '';
  const p = (fl.v1 / fl.v0 - 1) * 100;
  return `${p >= 0 ? '+' : ''}${p >= 1000 ? Math.round(p).toLocaleString() : p.toFixed(1)}% since ${fl.y0}`;
}
