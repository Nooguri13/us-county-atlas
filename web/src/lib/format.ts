import type { Metric, Val } from './data';

const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function compact(v: number, digits = 1) {
  const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(digits) + 'T';
  if (a >= 1e9) return (v / 1e9).toFixed(digits) + 'B';
  if (a >= 1e6) return (v / 1e6).toFixed(digits) + 'M';
  if (a >= 1e4) return (v / 1e3).toFixed(digits) + 'K';
  return nf0.format(v);
}

export function fmt(m: Metric | undefined, v: Val | undefined, opts: { compact?: boolean; unit?: boolean } = {}) {
  if (v === null || v === undefined || !Number.isFinite(v) || !m) return '—';
  const unit = opts.unit && m.unit && !['%', 'USD', 'score', 'people'].includes(m.unit) ? ' ' + m.unit : '';
  switch (m.fmt) {
    case 'int':
      return (opts.compact ? compact(v) : nf0.format(v)) + unit;
    case 'usd':
      return '$' + (opts.compact || Math.abs(v) >= 1e7 ? compact(v) : nf0.format(v));
    case 'pct':
      return v.toFixed(1) + '%';
    case 'dec2':
      return v.toFixed(2) + unit;
    case 'score':
      return v.toFixed(1);
    default:
      return (Math.abs(v) >= 1e4 ? compact(v) : v.toFixed(1)) + unit;
  }
}

export function fmtNum(v: number, d = 0) {
  return Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }) : '—';
}

export function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
