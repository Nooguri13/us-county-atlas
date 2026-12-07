import type { Val } from './data';

export function clean(v: Val[]): number[] {
  return v.filter((x): x is number => x !== null && Number.isFinite(x));
}

export function quantile(sorted: number[], p: number) {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

export function mean(a: number[]) {
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
}

export function std(a: number[]) {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
}

export function summary(v: Val[]) {
  const s = clean(v).sort((a, b) => a - b);
  return {
    n: s.length,
    min: s[0],
    q1: quantile(s, 0.25),
    median: quantile(s, 0.5),
    q3: quantile(s, 0.75),
    max: s[s.length - 1],
    mean: mean(s),
    sorted: s,
  };
}

export function pearson(x: Val[], y: Val[]) {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < x.length; i++) {
    const a = x[i], b = y[i];
    if (a === null || b === null) continue;
    n++; sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b;
  }
  if (n < 10) return { r: NaN, n, slope: NaN, intercept: NaN };
  const cov = sxy - (sx * sy) / n;
  const vx = sxx - (sx * sx) / n, vy = syy - (sy * sy) / n;
  const r = cov / Math.sqrt(vx * vy);
  const slope = cov / vx;
  return { r, n, slope, intercept: (sy - slope * sx) / n };
}

/** Percentile rank (0-100) of value within a sorted array. */
export function percentileRank(sorted: number[], v: number) {
  if (!sorted.length) return NaN;
  let lo = 0, hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < v) lo = mid + 1; else hi = mid;
  }
  return (lo / Math.max(1, sorted.length - 1)) * 100;
}

export function histogram(sorted: number[], bins = 30, clip = 0.01) {
  if (!sorted.length) return { edges: [] as number[], counts: [] as number[] };
  const lo = quantile(sorted, clip), hi = quantile(sorted, 1 - clip);
  const w = (hi - lo) / bins || 1;
  const counts = new Array(bins).fill(0);
  for (const x of sorted) {
    let b = Math.floor((x - lo) / w);
    b = Math.max(0, Math.min(bins - 1, b));
    counts[b]++;
  }
  return { edges: counts.map((_, i) => lo + i * w), counts, width: w };
}

/** Z-score matrix for the given columns; nulls imputed with column mean (0 after scaling). */
export function zMatrix(cols: Val[][]) {
  const stats = cols.map((c) => {
    const x = clean(c);
    return { m: mean(x), s: std(x) || 1 };
  });
  const n = cols[0]?.length ?? 0;
  const rows: number[][] = [];
  for (let i = 0; i < n; i++) rows.push(cols.map((c, j) => (c[i] === null ? 0 : ((c[i] as number) - stats[j].m) / stats[j].s)));
  return { rows, stats };
}

/** Seeded k-means++ clustering. */
export function kmeans(rows: number[][], k: number, iters = 40, seed = 7) {
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const d2 = (a: number[], b: number[]) => a.reduce((t, x, i) => t + (x - b[i]) ** 2, 0);
  const cents: number[][] = [rows[Math.floor(rand() * rows.length)].slice()];
  while (cents.length < k) {
    const dist = rows.map((r) => Math.min(...cents.map((c) => d2(r, c))));
    const tot = dist.reduce((a, b) => a + b, 0);
    let t = rand() * tot, idx = 0;
    while (t > dist[idx] && idx < dist.length - 1) t -= dist[idx++];
    cents.push(rows[idx].slice());
  }
  const assign = new Array(rows.length).fill(0);
  for (let it = 0; it < iters; it++) {
    let changed = false;
    rows.forEach((r, i) => {
      let best = 0, bd = Infinity;
      cents.forEach((c, j) => {
        const d = d2(r, c);
        if (d < bd) { bd = d; best = j; }
      });
      if (assign[i] !== best) { assign[i] = best; changed = true; }
    });
    const sums = cents.map(() => new Array(rows[0].length).fill(0));
    const cnt = new Array(k).fill(0);
    rows.forEach((r, i) => { cnt[assign[i]]++; r.forEach((x, j) => (sums[assign[i]][j] += x)); });
    sums.forEach((sm, j) => { if (cnt[j]) cents[j] = sm.map((x) => x / cnt[j]); });
    if (!changed) break;
  }
  return { assign, centroids: cents };
}

/** Ordinary least squares via normal equations (small p). Returns coefficients incl. intercept at [0]. */
export function ols(X: number[][], y: number[]) {
  const p = X[0].length + 1;
  const A = Array.from({ length: p }, () => new Array(p).fill(0));
  const b = new Array(p).fill(0);
  X.forEach((row, i) => {
    const r = [1, ...row];
    for (let a = 0; a < p; a++) {
      b[a] += r[a] * y[i];
      for (let c = 0; c < p; c++) A[a][c] += r[a] * r[c];
    }
  });
  for (let i = 0; i < p; i++) A[i][i] += 1e-6;
  // Gaussian elimination
  for (let i = 0; i < p; i++) {
    let mx = i;
    for (let r = i + 1; r < p; r++) if (Math.abs(A[r][i]) > Math.abs(A[mx][i])) mx = r;
    [A[i], A[mx]] = [A[mx], A[i]];
    [b[i], b[mx]] = [b[mx], b[i]];
    for (let r = i + 1; r < p; r++) {
      const f = A[r][i] / A[i][i];
      for (let c = i; c < p; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const x = new Array(p).fill(0);
  for (let i = p - 1; i >= 0; i--) {
    let t = b[i];
    for (let c = i + 1; c < p; c++) t -= A[i][c] * x[c];
    x[i] = t / A[i][i];
  }
  return x;
}
