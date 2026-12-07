import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { countyLabel, scopeIdx, useAtlas } from '../lib/data';
import { fmt, ordinal } from '../lib/format';
import TrendPanel from '../components/TrendPanel';
import { StateReportPanel } from './ReportCard';
import Panel, { Kpi, PageHeader } from '../components/Panel';
import FavButton from '../components/FavButton';
import { FactorChips, MetricSelect } from '../components/Pickers';
import USMap from '../components/USMap';
import Chart from '../components/Chart';
import DataTable from '../components/DataTable';
import { histOption, pieOption, rankedOption, tierPie, topCounties } from '../lib/charts';

export default function StatePage() {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const { st = '' } = useParams();
  const [metric, setMetric] = useState('population');
  const S = atlas.states[st];
  const idx = useMemo(() => scopeIdx(atlas, st), [atlas, st]);
  if (!S) return <div className="container section"><h1>State not found</h1></div>;
  const m = atlas.metricByKey[metric];
  const top = topCounties(atlas, metric, idx, 10);
  const rankOf = (k: string) => {
    const l = atlas.stateList.filter((s) => atlas.states[s].values[k] != null).sort((a, b) => atlas.states[b].values[k]! - atlas.states[a].values[k]!);
    return { r: l.indexOf(st) + 1, n: l.length };
  };
  const industry = atlas.industries.map((name, j) => ({ name, value: idx.reduce((t, i) => t + (atlas.counties.industryEmp[i]?.[j] ?? 0), 0) })).sort((a, b) => b.value - a.value);
  const hazards = atlas.hazards.map((name, j) => ({ name, value: idx.reduce((t, i) => t + (atlas.counties.hazardLoss[i]?.[j] ?? 0), 0) })).sort((a, b) => b.value - a.value).slice(0, 8);

  return (
    <>
      <PageHeader eyebrow={`State profile · ${S.region} region`} title={S.name}>
        {idx.length} counties · population {fmt(atlas.metricByKey.population, S.values.population)} · <Link to={`/explore/${metric}?st=${st}`}>open in factor explorer</Link>
      <div style={{ marginTop: 10 }}><FavButton id={`s:${st}`} /></div></PageHeader>
      <div className="container section">
        <div className="kpis">
          {['population', 'income', 'unemployment', 'crash_deaths', 'wildfire_risk', 'pm25', 'life_expectancy', 'avg_pay'].map((k) => {
            const km = atlas.metricByKey[k];
            const r = rankOf(k);
            return <Kpi key={k} label={km.label} value={fmt(km, S.values[k], { compact: true })} sub={`${ordinal(r.r)} highest of ${r.n} · US ${fmt(km, atlas.us[k], { compact: true })}`} />;
          })}
        </div>
        <div style={{ marginTop: 18 }}><StateReportPanel st={st} /></div>
        <div style={{ margin: '18px 0' }}>
          <TrendPanel key={st} atlasIndex={atlas.index} entities={[{ name: S.name, state: st, bold: true, color: '#005ea2' }, { name: 'United States', us: true, dashed: true, color: '#162e51' }]} />
        </div>
        <Panel className="" title="Choose a factor" subtitle="Updates the map and charts below">
          <FactorChips value={metric} onChange={setMetric} />
          <div className="toolbar" style={{ marginTop: 10, marginBottom: 0 }}><MetricSelect label="All indicators" value={metric} onChange={setMetric} /></div>
        </Panel>
        <div className="grid g-map" style={{ marginTop: 18 }}>
          <Panel title={`${m.label} across ${S.name}`} subtitle={m.description}><USMap metric={metric} state={st} /></Panel>
          <div className="grid" style={{ alignContent: 'start' }}>
            <Panel title="Counties by national tier"><Chart option={tierPie(atlas, metric, idx)} height={260} /></Panel>
            <Panel title="Distribution"><Chart option={histOption(idx.map((i) => atlas.counties.values[metric][i]), m)} height={220} /></Panel>
          </div>
        </div>
        <div className="grid g3" style={{ marginTop: 18 }}>
          <Panel title={`Top 10 counties: ${m.label.toLowerCase()}`}>
            <Chart option={rankedOption(top.labels.map((l) => l.replace(/, [A-Z]{2}$/, '')), top.values, m)} height={330} onClick={(p) => nav(`/county/${atlas.counties.fips[top.idx[top.idx.length - 1 - p.dataIndex]]}`)} />
          </Panel>
          <Panel title="Jobs by industry" subtitle="Sum of county employment (BLS QCEW)"><Chart option={pieOption(industry, atlas.metricByKey.employment)} height={330} /></Panel>
          <Panel title="Natural hazard losses" subtitle="Expected annual loss by hazard (FEMA)"><Chart option={pieOption(hazards, atlas.metricByKey.hazard_loss)} height={330} /></Panel>
        </div>
        <div style={{ height: 18 }} />
        <Panel title={`Every county in ${S.name}`}><DataTable idx={idx} keys={[metric, 'population', 'income', 'unemployment', 'life_expectancy'].filter((k, i, a) => a.indexOf(k) === i)} /></Panel>
        <div style={{ height: 18 }} />
        <Panel title={`${S.name} vs the United States: all 20 factors`}>
          <div className="metric-row head"><span>Factor</span><span className="num">{S.abbr}</span><span className="num">US</span><span className="num">State rank</span><span>Largest county</span></div>
          {atlas.featured.map((f) => {
            const r = rankOf(f.key);
            const t = topCounties(atlas, f.key, idx, 1);
            return (
              <div className="metric-row" key={f.key}>
                <Link to={`/explore/${f.key}?st=${st}`}>{f.label}</Link>
                <span className="num">{fmt(f, S.values[f.key], { compact: true })}</span>
                <span className="num muted">{fmt(f, atlas.us[f.key], { compact: true })}</span>
                <span className="num">{r.r ? `${ordinal(r.r)} / ${r.n}` : '—'}</span>
                <span className="small muted">{t.idx[0] !== undefined ? `${countyLabel(atlas, t.idx[0]).replace(/, [A-Z]{2}$/, '')}: ${fmt(f, t.values[0], { compact: true })}` : '—'}</span>
              </div>
            );
          })}
        </Panel>
      </div>
    </>
  );
}
