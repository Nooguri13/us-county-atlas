import { useMemo, useState } from 'react';
import { useAtlas } from '../lib/data';
import { fmt, fmtNum } from '../lib/format';
import { EMPTY, activeCount, applyFilters, maskOf, useFilters, type Filters } from '../lib/filters';
import { sortedValues } from '../lib/derived';
import Panel, { Kpi, PageHeader } from '../components/Panel';
import FilterBar from '../components/FilterBar';
import USMap from '../components/USMap';
import Chart from '../components/Chart';
import DataTable from '../components/DataTable';
import { MetricSelect } from '../components/Pickers';
import { pieOption } from '../lib/charts';

type Preset = { name: string; d: string; f: (q: (k: string, p: number) => number) => Filters };
const PRESETS: Preset[] = [
  { name: 'Affordable & safe', d: 'Below-median housing problems, low crash and homicide rates', f: (q) => ({ ...EMPTY, rules: [{ key: 'housing_problems', min: null, max: q('housing_problems', 0.5) }, { key: 'crash_deaths', min: null, max: q('crash_deaths', 0.5) }, { key: 'homicides', min: null, max: q('homicides', 0.5) }] }) },
  { name: 'Booming job markets', d: 'Top 25% job growth and pay, 50,000+ residents', f: (q) => ({ ...EMPTY, rules: [{ key: 'job_growth', min: q('job_growth', 0.75), max: null }, { key: 'avg_pay', min: q('avg_pay', 0.75), max: null }, { key: 'population', min: 50000, max: null }] }) },
  { name: 'Wildfire danger zones', d: 'Top 10% wildfire risk with 25,000+ residents', f: (q) => ({ ...EMPTY, rules: [{ key: 'wildfire_risk', min: q('wildfire_risk', 0.9), max: null }, { key: 'population', min: 25000, max: null }] }) },
  { name: 'Clean air, long lives', d: 'Lowest 25% PM2.5 and top 25% life expectancy', f: (q) => ({ ...EMPTY, rules: [{ key: 'pm25', min: null, max: q('pm25', 0.25) }, { key: 'life_expectancy', min: q('life_expectancy', 0.75), max: null }] }) },
  { name: 'Rural & connected', d: 'Rural counties with top 25% broadband access', f: (q) => ({ ...EMPTY, urban: 'rural', rules: [{ key: 'broadband', min: q('broadband', 0.75), max: null }] }) },
  { name: 'Places under strain', d: 'Top 25% child poverty, unemployment and uninsured', f: (q) => ({ ...EMPTY, rules: [{ key: 'child_poverty', min: q('child_poverty', 0.75), max: null }, { key: 'unemployment', min: q('unemployment', 0.75), max: null }, { key: 'uninsured', min: q('uninsured', 0.75), max: null }] }) },
  { name: 'Big metros, high hazard', d: '1 million+ residents with a Very High FEMA rating', f: () => ({ ...EMPTY, size: 'xl', risk: 'Very High', rules: [] }) },
  { name: 'Retirement havens', d: 'Top 10% share of residents 65+, low violent deaths', f: (q) => ({ ...EMPTY, rules: [{ key: 'pct_65plus', min: q('pct_65plus', 0.9), max: null }, { key: 'homicides', min: null, max: q('homicides', 0.5) }] }) },
];

export default function Finder() {
  const { atlas } = useAtlas();
  const [flt, setFlt] = useFilters();
  const [color, setColor] = useState('population');
  const [copied, setCopied] = useState(false);
  const all = useMemo(() => atlas.counties.fips.map((_, i) => i), [atlas]);
  const idx = useMemo(() => applyFilters(atlas, flt, all), [atlas, flt, all]);
  const on = activeCount(flt) > 0;
  const mask = useMemo(() => (on ? maskOf(atlas, idx) : undefined), [on, atlas, idx]);
  const q = (k: string, p: number) => { const s = sortedValues(atlas, k); return +s[Math.floor(p * (s.length - 1))].toPrecision(4); };
  const V = atlas.counties.values;
  const pop = idx.reduce((t, i) => t + (V.population[i] ?? 0), 0);
  const diffs = useMemo(() => atlas.featured.filter((m) => m.agg !== 'sum' && m.key !== 'density').map((m) => {
    let s = 0, w = 0;
    idx.forEach((i) => { const v = V[m.key][i], p = V.population[i] ?? 0; if (v !== null) { s += v * p; w += p; } });
    const v = w ? s / w : NaN, us = atlas.us[m.key] ?? NaN;
    return { m, v, us, d: us ? ((v - us) / Math.abs(us)) * 100 : NaN };
  }), [atlas, idx, V]);
  const byState = useMemo(() => {
    const c: Record<string, number> = {};
    idx.forEach((i) => (c[atlas.stateOf[i]] = (c[atlas.stateOf[i]] ?? 0) + 1));
    const l = Object.entries(c).sort((a, b) => b[1] - a[1]);
    const top = l.slice(0, 9).map(([s, v]) => ({ name: atlas.states[s].name, value: v }));
    const rest = l.slice(9).reduce((t, [, v]) => t + v, 0);
    return rest ? [...top, { name: 'Other states', value: rest }] : top;
  }, [atlas, idx]);
  const cols = ['population', ...flt.rules.map((r) => r.key), 'income', 'unemployment', 'crash_deaths', 'wildfire_risk', 'pm25'].filter((k, i, a) => a.indexOf(k) === i && atlas.metricByKey[k]).slice(0, 7);

  return (
    <>
      <PageHeader eyebrow="County finder" title="Find counties that match your criteria">
        Combine any of the 88 indicators with region, size, urban/rural and hazard filters. Start from a preset or build your own; the link updates as you go so you can share it.
      </PageHeader>
      <div className="container section">
        <Panel title="Start from a preset">
          <div className="grid g4" style={{ gap: 10 }}>
            {PRESETS.map((p) => <button key={p.name} className="preset" onClick={() => setFlt(p.f(q))}><b>{p.name}</b><span className="small muted">{p.d}</span></button>)}
          </div>
          <FilterBar f={flt} onChange={setFlt} matched={idx.length} total={all.length} defaultOpen />
          <div style={{ marginTop: 10 }}>
            <button className="btn ghost" onClick={() => { navigator.clipboard?.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Link copied' : 'Copy share link'}</button>{' '}
            <button className="btn ghost" onClick={() => window.print()}>Print / save PDF</button>
          </div>
        </Panel>
        <div className="kpis" style={{ margin: '18px 0' }}>
          <Kpi label="Matching counties" value={fmtNum(idx.length)} sub={`${((idx.length / all.length) * 100).toFixed(1)}% of all counties`} />
          <Kpi label="People living there" value={fmt(atlas.metricByKey.population, pop, { compact: true })} sub={`${((pop / (atlas.us.population ?? 1)) * 100).toFixed(1)}% of the US`} />
          <Kpi label="States represented" value={fmtNum(new Set(idx.map((i) => atlas.stateOf[i])).size)} sub="including DC" />
          <Kpi label="Household income" value={fmt(atlas.metricByKey.income, diffs.find((d) => d.m.key === 'income')?.v ?? null, { compact: true })} sub="Population-weighted" />
        </div>
        {idx.length === 0 ? <Panel><p>No counties match. Loosen a filter or clear them.</p></Panel> : (
          <>
            <div className="grid g-map">
              <Panel title="Matching counties" subtitle={on ? 'Grey counties are filtered out' : 'Add a filter to narrow the map'} actions={<MetricSelect value={color} onChange={setColor} label="Color by" />}>
                <USMap metric={color} mask={mask} />
              </Panel>
              <Panel title="Where they are" subtitle="Matching counties by state"><Chart option={pieOption(byState, undefined, 'counties')} height={420} /></Panel>
            </div>
            <div className="grid g2" style={{ marginTop: 18 }}>
              <Panel className="span2" title="How the matches compare with the US" subtitle="Population-weighted average of matching counties vs. the national figure">
                <Chart height={480} option={{
                  grid: { left: 8, right: 60, top: 8, bottom: 4, containLabel: true },
                  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (p: any) => { const d = diffs[diffs.length - 1 - p[0].dataIndex]; return `<b>${d.m.label}</b><br/>Matches: ${fmt(d.m, d.v, { unit: true })}<br/>US: ${fmt(d.m, d.us, { unit: true })}`; } },
                  xAxis: { type: 'value', axisLabel: { formatter: '{value}%' } },
                  yAxis: { type: 'category', data: diffs.map((d) => d.m.label).reverse() },
                  series: [{ type: 'bar', data: diffs.map((d) => { const good = d.m.higherIsBetter === null ? null : (d.d > 0) === d.m.higherIsBetter; return { value: Number.isFinite(d.d) ? Math.round(d.d * 10) / 10 : 0, itemStyle: { color: good === null ? '#1a4480' : good ? '#008817' : '#d83933' } }; }).reverse(), label: { show: true, position: 'right', formatter: (p: any) => (p.value > 0 ? '+' : '') + p.value + '%', fontSize: 10 } }],
                }} />
                <p className="note">Green = better than the national figure, red = worse, blue = neutral.</p>
              </Panel>
              <Panel className="span2" title="Results" subtitle="Sort, search and download the matching counties"><DataTable idx={idx} keys={cols} /></Panel>
            </div>
          </>
        )}
      </div>
    </>
  );
}
