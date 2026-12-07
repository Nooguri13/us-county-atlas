import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import Panel, { Kpi, PageHeader } from './Panel';
import { FactorChips, StateSelect } from './Pickers';
import USMap from './USMap';
import Chart from './Chart';
import FilterBar from './FilterBar';
import { applyFilters, activeCount, maskOf, useFilters } from '../lib/filters';
import { boxByRegion, stateBarOption, tierPie, topCounties } from '../lib/charts';

export default function TopicPage({ eyebrow, title, lede, keys, kpis, children }: { eyebrow: string; title: string; lede: ReactNode; keys: string[]; kpis: string[]; children?: ReactNode }) {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const [metric, setMetric] = useState(keys[0]);
  const [st, setSt] = useState<string | null>(null);
  const m = atlas.metricByKey[metric];
  const [flt, setFlt] = useFilters();
  const base = useMemo(() => atlas.counties.fips.map((_, i) => i).filter((i) => !st || atlas.stateOf[i] === st), [atlas, st]);
  const idx = useMemo(() => applyFilters(atlas, flt, base), [atlas, flt, base]);
  const mask = useMemo(() => (activeCount(flt) ? maskOf(atlas, idx) : undefined), [flt, atlas, idx]);
  const top = topCounties(atlas, metric, idx, 10);
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title}>{lede}</PageHeader>
      <div className="container section">
        <div className="kpis" style={{ marginBottom: 18 }}>
          {kpis.map((k) => <Kpi key={k} label={atlas.metricByKey[k].label} value={fmt(atlas.metricByKey[k], atlas.us[k], { compact: true })} sub="United States" />)}
        </div>
        <Panel>
          <FactorChips value={metric} onChange={setMetric} keys={keys} />
          <div className="toolbar" style={{ marginTop: 10, marginBottom: 0 }}><StateSelect value={st} onChange={setSt} /></div>
          <FilterBar f={flt} onChange={setFlt} matched={idx.length} total={base.length} />
        </Panel>
        <div className="grid g-map" style={{ marginTop: 18 }}>
          <Panel title={m.label} subtitle={`${m.description} Source: ${m.source}.`} actions={<Link to={`/explore/${metric}${st ? '?st=' + st : ''}`}>Full dashboard →</Link>}>
            <USMap metric={metric} state={st} mask={mask} />
          </Panel>
          <div className="grid" style={{ alignContent: 'start' }}>
            <Panel title="Counties by level"><Chart option={tierPie(atlas, metric, idx)} height={250} /></Panel>
            <Panel title={`Top 10: ${m.label.toLowerCase()}`}>
              <ol className="rank-list">
                {top.idx.map((i, r) => <li key={i}><Link to={`/county/${atlas.counties.fips[i]}`}>{countyLabel(atlas, i)}</Link><b>{fmt(m, top.values[r], { compact: true })}</b></li>)}
              </ol>
            </Panel>
          </div>
        </div>
        <div className="grid g2" style={{ marginTop: 18 }}>
          <Panel title="States ranked"><Chart option={stateBarOption(atlas, metric, st)} height={300} onClick={(p) => { const s = atlas.stateList.find((x) => atlas.states[x].abbr === p.name); if (s) nav(`/state/${s}`); }} /></Panel>
          <Panel title="Spread by region"><Chart option={boxByRegion(atlas, metric, idx)} height={300} /></Panel>
          {children}
        </div>
      </div>
    </>
  );
}
