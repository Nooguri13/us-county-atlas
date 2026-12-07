import type { Atlas } from './data';
import { statePct } from './areas';

export const LETTERS: [number, string][] = [[93, 'A+'], [85, 'A'], [80, 'A−'], [75, 'B+'], [65, 'B'], [60, 'B−'], [55, 'C+'], [45, 'C'], [40, 'C−'], [35, 'D+'], [25, 'D'], [20, 'D−'], [-1, 'F']];
export const letter = (s: number) => (Number.isFinite(s) ? LETTERS.find(([t]) => s >= t)![1] : '—');
export const GRADE_COLORS: Record<string, string> = { A: '#1a7f37', B: '#73b844', C: '#f2c12e', D: '#f08a24', F: '#d83933', '—': '#c9cdd2' };
export const gradeColor = (l: string) => GRADE_COLORS[l[0]] || GRADE_COLORS['—'];

export interface StateGrade { overall: number; rank: number; cats: Record<string, number>; catRank: Record<string, number>; factors: Record<string, number> }

let cache: { a: Atlas; g: { grades: Record<string, StateGrade>; cats: string[]; keys: string[] } } | null = null;
export function stateGrades(a: Atlas) {
  if (cache && cache.a === a) return cache.g;
  const keys = a.featured.filter((m) => m.higherIsBetter !== null).map((m) => m.key);
  const cats = [...new Set(keys.map((k) => a.metricByKey[k].category))];
  const grades: Record<string, StateGrade> = {};
  for (const s of a.stateList) {
    const factors: Record<string, number> = {};
    keys.forEach((k) => (factors[k] = statePct(a, k, a.states[s].values[k] ?? null)));
    const mean = (ks: string[]) => { const v = ks.map((k) => factors[k]).filter(Number.isFinite); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : NaN; };
    const catsS: Record<string, number> = {};
    cats.forEach((c) => (catsS[c] = mean(keys.filter((k) => a.metricByKey[k].category === c))));
    grades[s] = { overall: mean(keys), rank: 0, cats: catsS, catRank: {}, factors };
  }
  // rescale overall & categories to percentiles among states so grades spread A–F
  const rescale = (get: (g: StateGrade) => number, set: (g: StateGrade, v: number, r: number) => void) => {
    const order = a.stateList.filter((s) => Number.isFinite(get(grades[s]))).sort((x, y) => get(grades[y]) - get(grades[x]));
    order.forEach((s, i) => set(grades[s], 100 - (i / Math.max(1, order.length - 1)) * 100, i + 1));
  };
  rescale((g) => g.overall, (g, v, r) => { g.overall = v; g.rank = r; });
  cats.forEach((c) => rescale((g) => g.cats[c], (g, v, r) => { g.cats[c] = v; g.catRank[c] = r; }));
  cache = { a, g: { grades, cats, keys } };
  return cache.g;
}
