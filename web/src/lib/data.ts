import { createContext, useContext } from 'react';
import type { Topology } from 'topojson-specification';

export type Fmt = 'int' | 'dec1' | 'dec2' | 'pct' | 'usd' | 'score';
export type Val = number | null;

export interface Metric {
  key: string;
  label: string;
  category: string;
  fmt: Fmt;
  higherIsBetter: boolean | null;
  source: string;
  description: string;
  unit: string;
  agg: 'sum' | 'wmean' | 'density';
  featured: boolean;
}

export interface StateInfo {
  abbr: string;
  name: string;
  region: string;
  values: Record<string, Val>;
}

export interface RawAtlas {
  generated: string;
  metrics: Metric[];
  regions: Record<string, string[]>;
  states: Record<string, StateInfo>;
  us: Record<string, Val>;
  industries: string[];
  hazards: string[];
  counties: {
    fips: string[];
    name: string[];
    lat: Val[];
    lon: Val[];
    riskRating: (string | null)[];
    values: Record<string, Val[]>;
    industryEmp: (number[] | null)[];
    hazardLoss: (number[] | null)[];
  };
}

export interface Atlas extends RawAtlas {
  metricByKey: Record<string, Metric>;
  featured: Metric[];
  categories: string[];
  index: Record<string, number>;
  n: number;
  stateOf: string[];
  regionOf: string[];
  stateByAbbr: Record<string, string>;
  stateList: string[];
  regionNames: string[];
}

export const CATEGORY_ORDER = ['People', 'Economy & Jobs', 'Safety & Accidents', 'Environment & Hazards', 'Health', 'Education & Housing'];

export function prepare(raw: RawAtlas): Atlas {
  const metricByKey: Record<string, Metric> = {};
  raw.metrics.forEach((m) => (metricByKey[m.key] = m));
  const index: Record<string, number> = {};
  raw.counties.fips.forEach((f, i) => (index[f] = i));
  const stateOf = raw.counties.fips.map((f) => f.slice(0, 2));
  const regionOf = stateOf.map((s) => raw.states[s]?.region ?? '');
  const stateByAbbr: Record<string, string> = {};
  Object.entries(raw.states).forEach(([f, s]) => (stateByAbbr[s.abbr] = f));
  const stateList = Object.keys(raw.states).sort((a, b) => raw.states[a].name.localeCompare(raw.states[b].name));
  return {
    ...raw,
    metricByKey,
    featured: raw.metrics.filter((m) => m.featured),
    categories: CATEGORY_ORDER.filter((c) => raw.metrics.some((m) => m.category === c)),
    index,
    n: raw.counties.fips.length,
    stateOf,
    regionOf,
    stateByAbbr,
    stateList,
    regionNames: Object.keys(raw.regions),
  };
}

export interface AtlasCtx {
  atlas: Atlas;
  topo: Topology;
}

export const AtlasContext = createContext<AtlasCtx | null>(null);

export function useAtlas(): AtlasCtx {
  const c = useContext(AtlasContext);
  if (!c) throw new Error('Atlas not loaded');
  return c;
}

export function countyLabel(a: Atlas, i: number) {
  return `${a.counties.name[i]}, ${a.states[a.stateOf[i]]?.abbr ?? ''}`;
}

export function vals(a: Atlas, key: string): Val[] {
  return a.counties.values[key] ?? [];
}

/** Indices of counties in scope (all, or a single state). */
export function scopeIdx(a: Atlas, state?: string | null): number[] {
  const out: number[] = [];
  for (let i = 0; i < a.n; i++) if (!state || a.stateOf[i] === state) out.push(i);
  return out;
}

export function scopeValue(a: Atlas, key: string, state?: string | null): Val {
  return state ? a.states[state]?.values[key] ?? null : a.us[key] ?? null;
}

export function scopeName(a: Atlas, state?: string | null) {
  return state ? a.states[state]?.name ?? 'Unknown' : 'United States';
}
