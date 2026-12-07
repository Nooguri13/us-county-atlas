import { useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { scopeIdx, scopeName, scopeValue, useAtlas } from '../lib/data';
import { fmt, fmtNum } from '../lib/format';
import { summary } from '../lib/stats';
import USMap from '../components/USMap';
import Chart from '../components/Chart';
import TrendPanel from '../components/TrendPanel';
import { METRIC_TO_SERIES } from '../lib/timeseries';
import DataTable from '../components/DataTable';
import Panel, { Kpi, PageHeader, Segmented } from '../components/Panel';
import { FactorChips, MetricSelect, SchemeSelect, StateSelect } from '../components/Pickers';
import { boxByRegion, histOption, rankedOption, regionPie, scatterOption, stateBarOption, tierPie, topCounties, type ListChart } from '../lib/charts';
import { schemeFor } from '../lib/colors';
import FilterBar from '../components/FilterBar';
import { applyFilters, activeCount, maskOf, useFilters } from '../lib/filters';

export default function Explore() {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const { metric: pm } = useParams();
  const [sp, setSp] = useSearchParams();
  const metric = pm && atlas.metricByKey[pm] ? pm : 'population';
  const m = atlas.metricByKey[metric];
  const st = sp.get('st');
  const mode = (sp.get('mode') as 'county' | 'state') || 'county';
  const scheme = sp.get('scheme') || 'auto';
  const chart = (sp.get('chart') as ListChart) || 'bar';
  const n = Number(sp.get('n') || 15);
  const vs = sp.get('vs') || (metric === 'income' ? 'life_expectancy' : 'income');
  const stateChart = (sp.get('sc') as 'bar' | 'treemap') || 'bar';
  const set = (k: string, v: string | null) => { const p = new URLSearchParams(sp); if (v === null || v === '') p.delete(k); else p.set(k, v); setSp(p, { replace: true }); };
  const setMetric = (k: string) => nav(`/explore/${k}?${sp.toString()}`);

  const [flt, setFlt] = useFilters();
  const base = useMemo(() => scopeIdx(atlas, st), [atlas, st]);
  const idx = useMemo(() => applyFilters(atlas, flt, base), [atlas, flt, base]);
  const filtered = activeCount(flt) > 0;
  const mask = useMemo(() => (filtered ? maskOf(atlas, idx) : undefined), [filtered, atlas, idx]);
  const scopeLabel = scopeName(atlas, st) + (filtered ? ' · filtered' : '');
  const values = useMemo(() => idx.map((i) => atlas.counties.values[metric][i]), [idx, atlas, metric]);
  const s = useMemo(() => summary(values), [values]);
  const top = useMemo(() => topCounties(atlas, metric, idx, n, 'desc'), [atlas, metric, idx, n]);
  const bottom = useMemo(() => topCounties(atlas, metric, idx, n, 'asc'), [atlas, metric, idx, n]);
  const sc = useMemo(() => scatterOption(atlas, vs, metric, idx), [atlas, vs, metric, idx]);
  const rp = useMemo(() => regionPie(atlas, metric, idx), [atlas, metric, idx]);
  const color = schemeFor(m, scheme)(0.75);
  const scopeV = scopeValue(atlas, metric, st);
  const badTone = (high: boolean) => (m.higherIsBetter === null ? undefined : high === m.higherIsBetter ? 'good' : 'bad');

  return (
    <>
      <PageHeader eyebrow={`Factor explorer · ${m.category}`} title={m.label}>
        {m.description} Source: {m.source}. Choose any factor below to rebuild every map and chart on this page.
      </PageHeader>
      <div className="container section">
        <Panel>
          <div style={{ marginBottom: 12 }}><FactorChips value={metric} onChange={setMetric} /></div>
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <MetricSelect label="All 88 indicators" value={metric} onChange={setMetric} />
            <StateSelect value={st} onChange={(v) => set('st', v)} />
            <label className="field"><span>Map level</span>
              <Segmented value={st ? 'county' : mode} onChange={(v) => set('mode', v)} options={[{ value: 'county', label: 'Counties' }, { value: 'state', label: 'States' }]} />
            </label>
            <SchemeSelect value={scheme} onChange={(v) => set('scheme', v)} />
            <label className="field"><span>Ranked chart type</span>
              <Segmented value={chart} onChange={(v) => set('chart', v)} options={[{ value: 'bar', label: 'Bar' }, { value: 'column', label: 'Column' }, { value: 'line', label: 'Line' }, { value: 'pie', label: 'Pie' }, { value: 'rose', label: 'Rose' }, { value: 'funnel', label: 'Funnel' }]} />
            </label>
            <label className="field"><span>Show top {n}</span>
              <input type="range" min={5} max={30} value={n} onChange={(e) => set('n', e.target.value)} />
            </label>
          </div>
          <FilterBar f={flt} onChange={setFlt} matched={idx.length} total={base.length} />
        </Panel>

        <div className="kpis" style={{ margin: '18px 0' }}>
          <Kpi label={scopeName(atlas, st)} value={fmt(m, scopeV, { compact: true })} sub={m.agg === 'sum' ? 'Total' : 'Overall rate'} />
          <Kpi label="Median county" value={fmt(m, s.median, { compact: true })} sub={`Middle 50%: ${fmt(m, s.q1, { compact: true })} – ${fmt(m, s.q3, { compact: true })}`} />
          <Kpi label="Highest" value={fmt(m, top.values[0], { compact: true })} sub={top.labels[0]} tone={badTone(true)} />
          <Kpi label="Lowest" value={fmt(m, bottom.values[0], { compact: true })} sub={bottom.labels[0]} tone={badTone(false)} />
          <Kpi label="Coverage" value={`${fmtNum(s.n)}`} sub={`of ${fmtNum(idx.length)} counties have data`} />
        </div>

        <div className="grid g-map">
          <Panel title={`${m.label} by ${st || mode === 'county' ? 'county' : 'state'}`} subtitle={`${scopeLabel} · 7 quantile classes${filtered ? ' · grey = filtered out' : ''}`}>
            <USMap metric={metric} mode={filtered ? 'county' : mode} state={st} scheme={scheme} mask={mask} onSelect={(id) => (id.length === 2 && !st ? set('st', id) : nav(`/county/${id}`))} />
            <p className="note">Tip: click a state in state view to drill into its counties.{st && <> <button className="btn ghost" style={{ padding: '2px 8px', marginLeft: 6 }} onClick={() => set('st', null)}>Back to United States</button></>}</p>
          </Panel>
          <div className="grid" style={{ alignContent: 'start' }}>
            <Panel title="Counties by level" subtitle="National quintile tiers"><Chart option={tierPie(atlas, metric, idx, scheme)} height={270} /></Panel>
            <Panel title={rp.title}><Chart option={rp.option} height={250} /></Panel>
          </div>
        </div>
        <div style={{ marginTop: 18 }}>
          <TrendPanel key={metric + (st || '')} atlasIndex={atlas.index} initial={METRIC_TO_SERIES[metric] || 'population'}
            entities={[...(st ? [{ name: atlas.states[st].name, state: st, bold: true }] : []), { name: 'United States', us: true, bold: !st, dashed: !!st, color: '#162e51' }]} />
        </div>

        <div className="grid g2" style={{ marginTop: 18 }}>
          <Panel title={`Highest ${n} counties`} subtitle={scopeLabel}>
            <Chart option={rankedOption(top.labels, top.values, m, chart, color)} height={Math.max(320, chart === 'bar' ? n * 22 : 380)} onClick={(p) => p.dataIndex !== undefined && nav(`/county/${atlas.counties.fips[top.idx[chart === 'bar' ? top.idx.length - 1 - p.dataIndex : p.dataIndex]]}`)} />
          </Panel>
          <Panel title={`Lowest ${n} counties`} subtitle={scopeLabel}>
            <Chart option={rankedOption(bottom.labels, bottom.values, m, chart, '#5c6b7a')} height={Math.max(320, chart === 'bar' ? n * 22 : 380)} onClick={(p) => p.dataIndex !== undefined && nav(`/county/${atlas.counties.fips[bottom.idx[chart === 'bar' ? bottom.idx.length - 1 - p.dataIndex : p.dataIndex]]}`)} />
          </Panel>
          <Panel title="Distribution across counties" subtitle="Histogram, colored by map class">
            <Chart option={histOption(values, m, scheme)} height={300} />
          </Panel>
          <Panel title="Spread by region" subtitle="Box plot of county values: min, quartiles, max">
            <Chart option={boxByRegion(atlas, metric, idx)} height={300} />
          </Panel>
          <Panel
            className="span2"
            title={`All states ranked: ${m.label.toLowerCase()}`}
            subtitle="Dashed line marks the national figure"
            actions={<Segmented value={stateChart} onChange={(v) => set('sc', v)} options={[{ value: 'bar', label: 'Bar' }, { value: 'treemap', label: 'Treemap' }]} />}
          >
            <Chart option={stateBarOption(atlas, metric, st, stateChart)} height={stateChart === 'treemap' ? 380 : 320} onClick={(p) => { const s2 = atlas.stateList.find((x) => atlas.states[x].abbr === p.name); if (s2) set('st', s2); }} />
          </Panel>
          <Panel
            className="span2"
            title="Relationship with another factor"
            subtitle={`Each dot is a county, sized by population. Correlation r = ${Number.isFinite(sc.r) ? sc.r.toFixed(2) : '—'} (${Math.abs(sc.r) > 0.5 ? 'strong' : Math.abs(sc.r) > 0.3 ? 'moderate' : 'weak'})`}
            actions={<MetricSelect value={vs} onChange={(v) => set('vs', v)} exclude={metric} label="Compare against" />}
          >
            <Chart option={sc.option} height={420} />
          </Panel>
          <Panel className="span2" title="County data table" subtitle="Sort any column, filter by name, or download as CSV">
            <DataTable idx={idx} keys={[metric, 'population', vs].filter((k, i, a) => a.indexOf(k) === i)} />
          </Panel>
        </div>
        <p className="note">Want the story behind the numbers? <Link to="/ai">Open AI insights</Link> or <Link to="/compare">compare counties side by side</Link>.</p>
      </div>
    </>
  );
}
