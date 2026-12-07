import * as chroma from 'd3-scale-chromatic';
import { scaleThreshold } from 'd3-scale';
import type { Metric, Val } from './data';
import { clean, quantile } from './stats';

export const SCHEMES: Record<string, { label: string; fn: (t: number) => string }> = {
  auto: { label: 'Automatic', fn: chroma.interpolateBlues },
  blues: { label: 'Blues', fn: chroma.interpolateBlues },
  reds: { label: 'Reds', fn: chroma.interpolateYlOrRd },
  greens: { label: 'Greens', fn: chroma.interpolateYlGn },
  purples: { label: 'Purples', fn: chroma.interpolatePuBu },
  viridis: { label: 'Viridis', fn: chroma.interpolateViridis },
  magma: { label: 'Magma', fn: (t) => chroma.interpolateMagma(1 - t * 0.9) },
  turbo: { label: 'Turbo', fn: chroma.interpolateTurbo },
  spectral: { label: 'Red-yellow-green', fn: (t) => chroma.interpolateRdYlGn(t) },
};

export function schemeFor(m: Metric | undefined, scheme = 'auto') {
  if (scheme !== 'auto') return SCHEMES[scheme].fn;
  if (!m) return chroma.interpolateBlues;
  if (m.higherIsBetter === false) return chroma.interpolateYlOrRd;
  if (m.higherIsBetter === true) return chroma.interpolateYlGnBu;
  return chroma.interpolatePuBu;
}

export const NO_DATA = '#e6e8eb';

export function quantileScale(values: Val[], interp: (t: number) => string, classes = 7) {
  const s = clean(values).sort((a, b) => a - b);
  const th: number[] = [];
  for (let i = 1; i < classes; i++) {
    const q = quantile(s, i / classes);
    if (!th.length || q > th[th.length - 1]) th.push(q);
  }
  const colors = Array.from({ length: th.length + 1 }, (_, i) => interp(0.12 + (0.88 * i) / Math.max(1, th.length)));
  const sc = scaleThreshold<number, string>().domain(th).range(colors);
  return {
    color: (v: Val) => (v === null || v === undefined ? NO_DATA : sc(v)),
    thresholds: th,
    colors,
    min: s[0],
    max: s[s.length - 1],
  };
}

export const PALETTE = ['#005ea2', '#e5a000', '#008817', '#d83933', '#7d4fb3', '#0096a6', '#c05600', '#5c6b7a', '#e05aa0', '#4d8055', '#1a4480', '#b38c00'];
export const REGION_COLORS: Record<string, string> = { Northeast: '#005ea2', Midwest: '#e5a000', South: '#d83933', West: '#008817' };
