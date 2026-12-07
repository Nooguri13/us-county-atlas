import type { EChartsOption } from 'echarts';
import Chart from './Chart';
import { fmtTS, type Series, type TV } from '../lib/timeseries';
import { PALETTE } from '../lib/colors';

export interface TrendLine { name: string; data: TV[] | null; color?: string; bold?: boolean; dashed?: boolean }
export type TrendMode = 'value' | 'index' | 'yoy';

export function transform(data: TV[], mode: TrendMode): TV[] {
  if (mode === 'value') return data;
  if (mode === 'index') {
    const b = data.find((v) => v !== null && v !== 0);
    return data.map((v) => (v === null || !b ? null : Math.round((v / b) * 1000) / 10));
  }
  return data.map((v, i) => (i === 0 || v === null || data[i - 1] === null || !data[i - 1] ? null : Math.round(((v / data[i - 1]!) - 1) * 1000) / 10));
}

export default function TrendChart({ series, lines, mode = 'value', log = false, height = 380, area = false, zoom = true, events }: { series: Series; lines: TrendLine[]; mode?: TrendMode; log?: boolean; height?: number; area?: boolean; zoom?: boolean; events?: { year: number; label: string }[] }) {
  const shown = lines.filter((l) => l.data && l.data.some((v) => v !== null));
  const fmtV = (v: number) => (mode === 'value' ? fmtTS(series, v, true) : mode === 'index' ? v.toFixed(0) : v.toFixed(1) + '%');
  const option: EChartsOption = {
    color: PALETTE,
    grid: { left: 8, right: 24, top: 36, bottom: zoom ? 64 : 24, containLabel: true },
    legend: { top: 0, type: 'scroll' },
    tooltip: { trigger: 'axis', valueFormatter: (v: any) => (v === null || v === undefined ? '—' : mode === 'value' ? fmtTS(series, v) : fmtV(v)) },
    toolbox: { right: 0, top: 0, feature: { saveAsImage: { title: 'Save PNG', name: series.key } } },
    xAxis: { type: 'category', data: series.years.map(String), boundaryGap: false, axisLabel: { hideOverlap: true } },
    yAxis: { type: log && mode === 'value' ? 'log' : 'value', scale: mode !== 'yoy', axisLabel: { formatter: (v: number) => fmtV(v) }, splitLine: { lineStyle: { color: '#eef0f2' } } },
    dataZoom: zoom ? [{ type: 'inside' }, { type: 'slider', height: 22, bottom: 8, labelFormatter: (_: any, s: any) => s }] : undefined,
    series: shown.map((l, k) => ({
      name: l.name, type: 'line', smooth: 0.25, showSymbol: false, connectNulls: false,
      data: transform(l.data!, mode),
      lineStyle: { width: l.bold ? 3.5 : 2, type: l.dashed ? 'dashed' : 'solid' },
      itemStyle: l.color ? { color: l.color } : undefined,
      areaStyle: area && k === 0 ? { opacity: 0.12 } : undefined,
      emphasis: { focus: 'series' },
      markLine: k === 0 && events?.length ? { symbol: 'none', silent: true, label: { formatter: '{b}', fontSize: 10, color: '#5c6b7a' }, lineStyle: { color: '#c9cdd2', type: 'dotted' }, data: events.filter((e) => series.years.includes(e.year)).map((e) => ({ name: e.label, xAxis: String(e.year) })) } : undefined,
      markPoint: mode === 'value' && l.bold ? { symbolSize: 34, label: { fontSize: 9, formatter: (p: any) => fmtTS(series, p.value, true) }, data: [{ type: 'max', name: 'Peak' }, { type: 'min', name: 'Low' }] } : undefined
    })) as any
  };
  return <Chart option={option} height={height} />;
}

export const EVENTS: Record<string, { year: number; label: string }[]> = {
  unemployment_rate: [{ year: 1991, label: 'Early-90s recession' }, { year: 2001, label: 'Dot-com bust' }, { year: 2009, label: 'Great Recession' }, { year: 2020, label: 'COVID-19' }],
  employment: [{ year: 1982, label: '1982 recession' }, { year: 2009, label: 'Great Recession' }, { year: 2020, label: 'COVID-19' }],
  per_capita_income: [{ year: 1982, label: '1982 recession' }, { year: 2009, label: 'Great Recession' }, { year: 2020, label: 'COVID-19' }],
  personal_income: [{ year: 2009, label: 'Great Recession' }, { year: 2020, label: 'COVID-19' }],
  crash_rate: [{ year: 1974, label: '55 mph limit' }, { year: 1984, label: 'Seat-belt laws begin' }, { year: 2020, label: 'COVID-19' }],
  crash_deaths_total: [{ year: 1984, label: 'Seat-belt laws begin' }, { year: 2020, label: 'COVID-19' }],
  population: [{ year: 2000, label: 'Census 2000' }, { year: 2010, label: 'Census 2010' }, { year: 2020, label: 'Census 2020' }]
};
