import { useEffect, useState } from 'react';
import type { Fmt, Val } from './data';

export interface PlaceMetric { key: string; label: string; category: string; fmt: Fmt; higherIsBetter: boolean | null; source: string; unit?: string; description?: string }
export interface Places { metrics: PlaceMetric[]; metricByKey: Record<string, PlaceMetric>; geoid: string[]; name: string[]; county: (string | null)[]; lat: number[]; lon: number[]; values: Record<string, Val[]>; index: Record<string, number>; sorted: Record<string, number[]>; n: number }

let promise: Promise<Places> | null = null;
export function loadPlaces(): Promise<Places> {
  if (!promise) promise = fetch(`${import.meta.env.BASE_URL}data/places.json`).then((r) => r.json()).then((raw) => {
    const index: Record<string, number> = {};
    raw.geoid.forEach((g: string, i: number) => (index[g] = i));
    const metricByKey: Record<string, PlaceMetric> = {};
    raw.metrics.forEach((m: PlaceMetric) => (metricByKey[m.key] = m));
    const g = ['hispanic', 'white', 'black', 'asian'].map((k) => raw.values[k] as Val[]);
    if (g.every(Boolean)) {
      raw.values.diversity = raw.geoid.map((_: string, i: number) => { const xs = g.map((c) => c[i]); if (xs.some((x) => x === null)) return null; const sh = xs.map((x) => (x as number) / 100); const o = Math.max(0, 1 - sh.reduce((s, x) => s + x, 0)); return Math.round((1 - [...sh, o].reduce((s, x) => s + x * x, 0)) * 1000) / 10; });
      const dm = { key: 'diversity', label: 'Diversity index', category: 'People', fmt: 'pct' as Fmt, higherIsBetter: null, source: 'Computed from Census ACS 2019–2023', description: 'Chance that two random residents belong to different racial/ethnic groups (Hispanic, White, Black, Asian, other)' };
      raw.metrics.push(dm); metricByKey.diversity = dm;
    }
    const sorted: Record<string, number[]> = {};
    for (const m of raw.metrics) sorted[m.key] = (raw.values[m.key] as Val[]).filter((v): v is number => v !== null).sort((a, b) => a - b);
    return { ...raw, index, metricByKey, sorted, n: raw.geoid.length };
  });
  return promise;
}

export function usePlaces(enabled = true) {
  const [p, setP] = useState<Places | null>(null);
  useEffect(() => { if (enabled) loadPlaces().then(setP); }, [enabled]);
  return p;
}

export function placePct(p: Places, key: string, v: Val | undefined) {
  if (v === null || v === undefined) return NaN;
  const s = p.sorted[key];
  let lo = 0, hi = s.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (s[mid] < v) lo = mid + 1; else hi = mid; }
  return (lo / Math.max(1, s.length - 1)) * 100;
}

export function placeGoodPct(p: Places, key: string, v: Val | undefined) {
  const m = p.metricByKey[key];
  const x = placePct(p, key, v);
  if (!m || m.higherIsBetter === null) return x;
  return m.higherIsBetter ? x : 100 - x;
}

export function placeLabel(p: Places, i: number, stateAbbr: (st: string) => string) {
  const n = p.name[i].replace(/ (city|town|village|borough|CDP|municipality|city and borough|urban county|consolidated government \(balance\)|metropolitan government \(balance\)|unified government \(balance\))$/i, '');
  return `${n}, ${stateAbbr(p.geoid[i].slice(0, 2))}`;
}
