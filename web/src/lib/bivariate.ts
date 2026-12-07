import type { Atlas } from './data';
import { quantile } from './stats';
import { sortedValues } from './derived';

export const BIV = [
  ['#e8e8e8', '#e4acac', '#c85a5a'],
  ['#b0d5df', '#ad9ea5', '#985356'],
  ['#64acbe', '#627f8c', '#574249'],
];

export function bivariate(a: Atlas, xKey: string, yKey: string) {
  const t = (k: string) => { const s = sortedValues(a, k); return [quantile(s, 1 / 3), quantile(s, 2 / 3)]; };
  const tx = t(xKey), ty = t(yKey);
  const cls = (v: number, th: number[]) => (v < th[0] ? 0 : v < th[1] ? 1 : 2);
  const X = a.counties.values[xKey], Y = a.counties.values[yKey];
  const cell: (number[] | null)[] = X.map((x, i) => (x === null || Y[i] === null ? null : [cls(x, tx), cls(Y[i]!, ty)]));
  const colors = cell.map((c) => (c ? BIV[c[1]][c[0]] : null));
  const counts = BIV.map(() => [0, 0, 0]);
  cell.forEach((c) => c && counts[c[1]][c[0]]++);
  return { colors, cell, counts, tx, ty };
}
