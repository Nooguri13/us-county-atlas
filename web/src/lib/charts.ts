import type { EChartsOption } from 'echarts';
import type { Atlas, Metric, Val } from './data';
import { countyLabel } from './data';
import { fmt, compact } from './format';
import { histogram, pearson, summary } from './stats';
import { PALETTE, REGION_COLORS, quantileScale, schemeFor } from './colors';

const axisFmt = (m?: Metric) => (v: number) => (m ? fmt(m, v, { compact: true }) : compact(v));
const grid = { left: 8, right: 24, top: 30, bottom: 8, containLabel: true };
const tt = { confine: true, backgroundColor: '#fff', borderColor: '#dfe1e2', textStyle: { color: '#1b1b1b' } };

export type ListChart = 'bar' | 'column' | 'line' | 'pie' | 'rose' | 'funnel';

export function rankedOption(labels: string[], values: number[], m: Metric | undefined, kind: ListChart = 'bar', color = '#005ea2'): EChartsOption {
  const f = axisFmt(m);
  if (kind === 'pie' || kind === 'rose') {
    return {
      tooltip: { ...tt, trigger: 'item', valueFormatter: (v: any) => fmt(m, v) },
      legend: { type: 'scroll', bottom: 0 },
      color: PALETTE,
      series: [{ type: 'pie', radius: kind === 'rose' ? ['15%', '72%'] : ['38%', '70%'], roseType: kind === 'rose' ? 'radius' : undefined, center: ['50%', '45%'], itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 }, label: { show: labels.length <= 12, formatter: '{b}' }, data: labels.map((l, i) => ({ name: l, value: values[i] })) }],
    };
  }
  if (kind === 'funnel') {
    return {
      tooltip: { ...tt, trigger: 'item', valueFormatter: (v: any) => fmt(m, v) },
      color: PALETTE,
      series: [{ type: 'funnel', left: '10%', width: '80%', sort: 'descending', label: { formatter: '{b}' }, data: labels.map((l, i) => ({ name: l, value: values[i] })) }],
    };
  }
  if (kind === 'line' || kind === 'column') {
    return {
      grid: { ...grid, bottom: 60 },
      tooltip: { ...tt, trigger: 'axis', valueFormatter: (v: any) => fmt(m, v) },
      xAxis: { type: 'category', data: labels, axisLabel: { rotate: 40, fontSize: 10, interval: 0 } },
      yAxis: { type: 'value', axisLabel: { formatter: f }, scale: kind === 'line' },
      series: [{ type: kind === 'line' ? 'line' : 'bar', data: values, smooth: true, areaStyle: kind === 'line' ? { opacity: 0.12 } : undefined, itemStyle: { color, borderRadius: [3, 3, 0, 0] }, symbolSize: 7 }],
    };
  }
  return {
    grid,
    tooltip: { ...tt, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: any) => fmt(m, v) },
    xAxis: { type: 'value', axisLabel: { formatter: f }, splitLine: { lineStyle: { color: '#eef0f2' } } },
    yAxis: { type: 'category', data: labels.slice().reverse(), axisLabel: { fontSize: 11, width: 150, overflow: 'truncate' } },
    series: [{ type: 'bar', data: values.slice().reverse(), itemStyle: { color, borderRadius: [0, 3, 3, 0] }, label: { show: values.length <= 20, position: 'right', fontSize: 10, formatter: (p: any) => fmt(m, p.value, { compact: true }) } }],
  };
}

export function topCounties(a: Atlas, key: string, idx: number[], n: number, dir: 'desc' | 'asc' = 'desc') {
  const v = a.counties.values[key];
  const list = idx.filter((i) => v[i] !== null).sort((x, y) => (dir === 'desc' ? (v[y]! - v[x]!) : (v[x]! - v[y]!))).slice(0, n);
  return { idx: list, labels: list.map((i) => countyLabel(a, i)), values: list.map((i) => v[i] as number) };
}

export function histOption(values: Val[], m: Metric | undefined, scheme = 'auto', marker?: { label: string; value: number }): EChartsOption {
  const s = summary(values);
  const h = histogram(s.sorted, 32);
  const sc = quantileScale(values, schemeFor(m, scheme));
  const markLines: any[] = [{ xAxis: binOf(h.edges, s.median), name: 'Median', label: { formatter: 'Median ' + fmt(m, s.median, { compact: true }) } }];
  if (marker) markLines.push({ xAxis: binOf(h.edges, marker.value), name: marker.label, lineStyle: { color: '#d83933' }, label: { formatter: marker.label } });
  return {
    grid: { ...grid, bottom: 10 },
    tooltip: { ...tt, trigger: 'axis', formatter: (p: any) => `${fmt(m, h.edges[p[0].dataIndex], { compact: true })} – ${fmt(m, h.edges[p[0].dataIndex] + (h.width ?? 0), { compact: true })}<br/><b>${p[0].value}</b> counties` },
    xAxis: { type: 'category', data: h.edges.map((e) => fmt(m, e, { compact: true })), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value', name: 'Counties', nameTextStyle: { fontSize: 10 } },
    series: [{ type: 'bar', barCategoryGap: '4%', data: h.counts.map((c, i) => ({ value: c, itemStyle: { color: sc.color(h.edges[i] + (h.width ?? 0) / 2) } })), markLine: { symbol: 'none', lineStyle: { color: '#1b1b1b', type: 'dashed' }, data: markLines } }],
  };
}
function binOf(edges: number[], v: number) {
  let b = 0;
  edges.forEach((e, i) => { if (v >= e) b = i; });
  return b;
}

export function boxByRegion(a: Atlas, key: string, idx: number[]): EChartsOption {
  const m = a.metricByKey[key];
  const v = a.counties.values[key];
  const regs = a.regionNames;
  const stats = regs.map((r) => summary(idx.filter((i) => a.regionOf[i] === r).map((i) => v[i])));
  return {
    grid,
    tooltip: { ...tt, trigger: 'item', formatter: (p: any) => { const s = stats[p.dataIndex]; return `<b>${regs[p.dataIndex]}</b><br/>Max ${fmt(m, s.max)}<br/>Q3 ${fmt(m, s.q3)}<br/>Median ${fmt(m, s.median)}<br/>Q1 ${fmt(m, s.q1)}<br/>Min ${fmt(m, s.min)}<br/>${s.n} counties`; } },
    xAxis: { type: 'category', data: regs },
    yAxis: { type: m?.agg === 'sum' || key === 'density' ? 'log' : 'value', axisLabel: { formatter: axisFmt(m) }, scale: true },
    series: [{ type: 'boxplot', data: stats.map((s, i) => ({ value: s.n ? [s.min, s.q1, s.median, s.q3, s.max] : [], itemStyle: { color: REGION_COLORS[regs[i]] + '33', borderColor: REGION_COLORS[regs[i]] } })) }],
  };
}

export function regionPie(a: Atlas, key: string, idx: number[]): { option: EChartsOption; title: string } {
  const m = a.metricByKey[key];
  const v = a.counties.values[key];
  const regs = a.regionNames;
  if (m.agg === 'sum') {
    const data = regs.map((r) => ({ name: r, value: idx.filter((i) => a.regionOf[i] === r).reduce((s, i) => s + (v[i] ?? 0), 0), itemStyle: { color: REGION_COLORS[r] } }));
    return { title: `Share of total ${m.label.toLowerCase()} by region`, option: pieOption(data, m) };
  }
  const sorted = idx.map((i) => v[i]).filter((x): x is number => x !== null).sort((x, y) => x - y);
  const cutoff = sorted[Math.floor(sorted.length * 0.8)];
  const bad = m.higherIsBetter === true ? false : true;
  const label = bad ? 'highest' : 'highest';
  const data = regs.map((r) => ({ name: r, value: idx.filter((i) => a.regionOf[i] === r && v[i] !== null && v[i]! >= cutoff).length, itemStyle: { color: REGION_COLORS[r] } }));
  return { title: `Where the top 20% (${label}) counties are, by region`, option: pieOption(data, undefined, 'counties') };
}

export function tierPie(a: Atlas, key: string, idx: number[], scheme = 'auto'): EChartsOption {
  const m = a.metricByKey[key];
  const v = idx.map((i) => a.counties.values[key][i]);
  const sc = quantileScale(a.counties.values[key], schemeFor(m, scheme), 5);
  const names = ['Very low', 'Low', 'Moderate', 'High', 'Very high'];
  const counts = new Array(sc.colors.length).fill(0);
  let nd = 0;
  v.forEach((x) => {
    if (x === null) { nd++; return; }
    let b = 0;
    sc.thresholds.forEach((t, j) => { if (x >= t) b = j + 1; });
    counts[b]++;
  });
  const data = counts.map((c, i) => ({ name: `${names[i] ?? 'Tier ' + (i + 1)} (${i === 0 ? '< ' + fmt(m, sc.thresholds[0], { compact: true }) : '≥ ' + fmt(m, sc.thresholds[i - 1], { compact: true })})`, value: c, itemStyle: { color: sc.colors[i] } }));
  if (nd) data.push({ name: 'No data', value: nd, itemStyle: { color: '#d0d4d9' } });
  return pieOption(data, undefined, 'counties');
}

export function pieOption(data: { name: string; value: number; itemStyle?: any }[], m?: Metric, unit = '', donut = true): EChartsOption {
  return {
    tooltip: { ...tt, trigger: 'item', formatter: (p: any) => `<b>${p.name}</b><br/>${m ? fmt(m, p.value) : p.value.toLocaleString() + ' ' + unit} (${p.percent}%)` },
    legend: { type: 'scroll', bottom: 0, textStyle: { fontSize: 11 } },
    color: PALETTE,
    series: [{ type: 'pie', radius: donut ? ['38%', '62%'] : '62%', center: ['50%', '44%'], minShowLabelAngle: 10, avoidLabelOverlap: true, itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 }, label: { formatter: '{d}%', fontSize: 11 }, labelLine: { length: 8, length2: 6 }, data: data.filter((d) => d.value > 0) }],
  };
}

export function scatterOption(a: Atlas, xKey: string, yKey: string, idx: number[]): { option: EChartsOption; r: number } {
  const mx = a.metricByKey[xKey], my = a.metricByKey[yKey];
  const X = a.counties.values[xKey], Y = a.counties.values[yKey], P = a.counties.values.population;
  const pts = idx.filter((i) => X[i] !== null && Y[i] !== null);
  const fit = pearson(pts.map((i) => X[i]), pts.map((i) => Y[i]));
  const xs = pts.map((i) => X[i] as number);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const logX = mx.agg === 'sum' || xKey === 'density';
  const series: any[] = a.regionNames.map((r) => ({
    name: r,
    type: 'scatter',
    symbolSize: (d: number[]) => Math.max(3, Math.min(22, Math.sqrt((d[2] ?? 1) / 4000))),
    itemStyle: { color: REGION_COLORS[r], opacity: 0.55 },
    data: pts.filter((i) => a.regionOf[i] === r).map((i) => [X[i], Y[i], P[i], countyLabel(a, i)]),
  }));
  if (!logX && Number.isFinite(fit.slope)) series.push({ name: 'Trend', type: 'line', symbol: 'none', lineStyle: { color: '#1b1b1b', type: 'dashed', width: 1.5 }, data: [[x0, fit.intercept + fit.slope * x0], [x1, fit.intercept + fit.slope * x1]] });
  return {
    r: fit.r,
    option: {
      grid: { ...grid, top: 40, bottom: 30 },
      legend: { top: 0 },
      tooltip: { ...tt, trigger: 'item', formatter: (p: any) => (p.seriesName === 'Trend' ? 'Linear trend' : `<b>${p.data[3]}</b><br/>${mx.label}: ${fmt(mx, p.data[0])}<br/>${my.label}: ${fmt(my, p.data[1])}`) },
      xAxis: { type: logX ? 'log' : 'value', name: mx.label, nameLocation: 'middle', nameGap: 28, scale: true, axisLabel: { formatter: axisFmt(mx) }, splitLine: { lineStyle: { color: '#eef0f2' } } },
      yAxis: { type: my.agg === 'sum' || yKey === 'density' ? 'log' : 'value', name: my.label, scale: true, axisLabel: { formatter: axisFmt(my) }, splitLine: { lineStyle: { color: '#eef0f2' } } },
      dataZoom: [{ type: 'inside', xAxisIndex: 0 }, { type: 'inside', yAxisIndex: 0 }],
      series,
    },
  };
}

export function stateBarOption(a: Atlas, key: string, highlight?: string | null, kind: 'bar' | 'treemap' = 'bar'): EChartsOption {
  const m = a.metricByKey[key];
  const list = a.stateList.filter((s) => a.states[s].values[key] !== null && a.states[s].values[key] !== undefined).sort((x, y) => (a.states[y].values[key]! - a.states[x].values[key]!));
  const sc = quantileScale(list.map((s) => a.states[s].values[key]), schemeFor(m));
  if (kind === 'treemap') {
    return {
      tooltip: { ...tt, formatter: (p: any) => `<b>${p.name}</b><br/>${m.label}: ${fmt(m, p.value)}` },
      series: [{ type: 'treemap', roam: false, nodeClick: false, breadcrumb: { show: false }, width: '100%', height: '100%', label: { formatter: '{b}', fontSize: 11 }, itemStyle: { borderColor: '#fff', borderWidth: 1, gapWidth: 1 }, data: list.map((s) => ({ name: a.states[s].abbr, value: a.states[s].values[key] as number, itemStyle: { color: sc.color(a.states[s].values[key]) } })) }],
    };
  }
  return {
    grid: { ...grid, bottom: 4 },
    tooltip: { ...tt, trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (p: any) => `<b>${a.states[list[p[0].dataIndex]].name}</b><br/>${m.label}: ${fmt(m, p[0].value)}<br/>Rank ${p[0].dataIndex + 1} of ${list.length}` },
    xAxis: { type: 'category', data: list.map((s) => a.states[s].abbr), axisLabel: { interval: 0, fontSize: 9, rotate: 90 } },
    yAxis: { type: 'value', axisLabel: { formatter: axisFmt(m) }, splitLine: { lineStyle: { color: '#eef0f2' } } },
    series: [{ type: 'bar', data: list.map((s) => ({ value: a.states[s].values[key], itemStyle: { color: s === highlight ? '#1b1b1b' : sc.color(a.states[s].values[key]) } })), markLine: a.us[key] !== null ? { symbol: 'none', lineStyle: { color: '#d83933', type: 'dashed' }, label: { formatter: 'US ' + fmt(m, a.us[key], { compact: true }), position: 'insideEndTop' }, data: [{ yAxis: a.us[key] as number }] } : undefined }],
  };
}

export function radarOption(indicators: string[], series: { name: string; values: number[]; color?: string }[]): EChartsOption {
  return {
    tooltip: { ...tt, trigger: 'item' },
    legend: { bottom: 0 },
    color: PALETTE,
    radar: { indicator: indicators.map((n) => ({ name: n, max: 100 })), radius: '62%', center: ['50%', '48%'], axisName: { color: '#3d4551', fontSize: 11 }, splitArea: { areaStyle: { color: ['#f7f9fa', '#fff'] } } },
    series: [{ type: 'radar', data: series.map((s) => ({ name: s.name, value: s.values.map((v) => Math.round(v)), areaStyle: { opacity: 0.15 }, lineStyle: { width: 2, color: s.color }, itemStyle: { color: s.color } })) }],
  };
}

export function heatmapOption(labels: string[], matrix: number[][]): EChartsOption {
  const data: [number, number, number][] = [];
  matrix.forEach((row, i) => row.forEach((v, j) => data.push([j, i, Math.round(v * 100) / 100])));
  return {
    grid: { left: 8, right: 8, top: 8, bottom: 70, containLabel: true },
    tooltip: { ...tt, formatter: (p: any) => `${labels[p.data[1]]} × ${labels[p.data[0]]}<br/>Correlation <b>${p.data[2].toFixed(2)}</b>` },
    xAxis: { type: 'category', data: labels, axisLabel: { rotate: 55, fontSize: 10, interval: 0 }, splitArea: { show: true } },
    yAxis: { type: 'category', data: labels, axisLabel: { fontSize: 10, interval: 0 }, splitArea: { show: true } },
    visualMap: { min: -1, max: 1, calculable: true, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 220, inRange: { color: ['#b2182b', '#f4a582', '#f7f7f7', '#92c5de', '#2166ac'] } },
    series: [{ type: 'heatmap', data, label: { show: labels.length <= 12, fontSize: 9, formatter: (p: any) => p.data[2].toFixed(1) } }],
  };
}

export { axisFmt, grid, tt };
