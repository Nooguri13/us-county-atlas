import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import Panel, { PageHeader, Segmented } from '../components/Panel';
import { FactorChips, MetricSelect } from '../components/Pickers';
import USMap from '../components/USMap';
import Chart from '../components/Chart';
import { pieOption, stateBarOption } from '../lib/charts';
import { REGION_COLORS } from '../lib/colors';

export default function States() {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const [metric, setMetric] = useState('income');
  const [sortKey, setSortKey] = useState('population');
  const [view, setView] = useState<'bar' | 'treemap'>('bar');
  const m = atlas.metricByKey[metric];
  const cols = ['population', 'income', 'unemployment', 'crash_deaths', 'wildfire_risk', 'pm25', 'life_expectancy', 'avg_pay'];
  const rows = useMemo(() => atlas.stateList.slice().sort((a, b) => (atlas.states[b].values[sortKey] ?? -Infinity) - (atlas.states[a].values[sortKey] ?? -Infinity)), [atlas, sortKey]);
  const regionAgg = useMemo(() => atlas.regionNames.map((r) => {
    const ss = atlas.stateList.filter((s) => atlas.states[s].region === r);
    const pop = ss.reduce((t, s) => t + (atlas.states[s].values.population ?? 0), 0);
    const val = m.agg === 'sum' ? ss.reduce((t, s) => t + (atlas.states[s].values[metric] ?? 0), 0) : ss.reduce((t, s) => t + (atlas.states[s].values[metric] ?? 0) * (atlas.states[s].values.population ?? 0), 0) / pop;
    return { name: r, value: val, itemStyle: { color: REGION_COLORS[r] } };
  }), [atlas, metric, m]);

  return (
    <>
      <PageHeader eyebrow="States" title="State-by-state comparison">
        All 50 states and the District of Columbia. Click a state on the map or in the table for its county-level dashboard. <Link to="/report-card">See every state's report card →</Link> · <Link to="/compare?lv=state&a=s:06&b=s:48">Compare two states ⚔</Link>
      </PageHeader>
      <div className="container section">
        <Panel>
          <FactorChips value={metric} onChange={setMetric} />
          <div className="toolbar" style={{ marginTop: 12, marginBottom: 0 }}><MetricSelect label="All indicators" value={metric} onChange={setMetric} /></div>
        </Panel>
        <div className="grid g-map" style={{ marginTop: 18 }}>
          <Panel title={`${m.label} by state`} subtitle={m.description}><USMap metric={metric} mode="state" /></Panel>
          <div className="grid" style={{ alignContent: 'start' }}>
            <Panel title={`${m.label} by region`}>
              <Chart height={260} option={m.agg === 'sum' ? pieOption(regionAgg, m) : { grid: { left: 8, right: 8, top: 20, bottom: 4, containLabel: true }, tooltip: { trigger: 'axis', valueFormatter: (v: any) => fmt(m, v) }, xAxis: { type: 'category', data: regionAgg.map((r) => r.name) }, yAxis: { type: 'value', scale: true }, series: [{ type: 'bar', data: regionAgg.map((r) => ({ value: r.value, itemStyle: r.itemStyle })), label: { show: true, position: 'top', formatter: (p: any) => fmt(m, p.value, { compact: true }) } }] }} />
            </Panel>
            <Panel title="Top 5 / bottom 5 states">
              {(() => {
                const l = atlas.stateList.filter((s) => atlas.states[s].values[metric] != null).sort((a, b) => atlas.states[b].values[metric]! - atlas.states[a].values[metric]!);
                return (
                  <div className="grid g2" style={{ gap: 10 }}>
                    <ol className="rank-list">{l.slice(0, 5).map((s) => <li key={s}><Link to={`/state/${s}`}>{atlas.states[s].name}</Link><b>{fmt(m, atlas.states[s].values[metric], { compact: true })}</b></li>)}</ol>
                    <ol className="rank-list" style={{ counterReset: `r ${l.length - 4}`, }}>{l.slice(-5).map((s) => <li key={s} style={{ counterIncrement: 'r' }}><Link to={`/state/${s}`}>{atlas.states[s].name}</Link><b>{fmt(m, atlas.states[s].values[metric], { compact: true })}</b></li>)}</ol>
                  </div>
                );
              })()}
            </Panel>
          </div>
        </div>
        <Panel title="States ranked" className="" actions={<Segmented value={view} onChange={setView} options={[{ value: 'bar', label: 'Bar' }, { value: 'treemap', label: 'Treemap' }]} />}>
          <Chart option={stateBarOption(atlas, metric, null, view)} height={view === 'treemap' ? 400 : 320} onClick={(p) => { const s = atlas.stateList.find((x) => atlas.states[x].abbr === p.name); if (s) nav(`/state/${s}`); }} />
        </Panel>
        <div style={{ height: 18 }} />
        <Panel title="State data table" subtitle="Click a column to sort">
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr>
                  <th className="num">#</th><th>State</th><th>Region</th>
                  {cols.map((c) => <th key={c} className="num sortable" onClick={() => setSortKey(c)}>{atlas.metricByKey[c].label} {sortKey === c ? '▾' : ''}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((s, i) => (
                  <tr key={s}>
                    <td className="num muted">{i + 1}</td>
                    <td><Link to={`/state/${s}`}>{atlas.states[s].name}</Link></td>
                    <td>{atlas.states[s].region}</td>
                    {cols.map((c) => <td key={c} className="num">{fmt(atlas.metricByKey[c], atlas.states[s].values[c])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  );
}
