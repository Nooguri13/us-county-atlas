import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { HAZ, hazColor, topThreat } from '../lib/hazards';
import { rankedOption, topCounties } from '../lib/charts';
import Panel, { Kpi, PageHeader, Segmented } from '../components/Panel';
import USMap from '../components/USMap';
import Chart from '../components/Chart';

export default function Disasters() {
  const { atlas } = useAtlas();
  const [sp, setSp] = useSearchParams();
  const key = HAZ.find((h) => h.key === sp.get('h'))?.key || 'hrcn_risk';
  const view = sp.get('v') === 'threat' ? 'threat' : 'hazard';
  const hz = HAZ.find((h) => h.key === key)!;
  const j = atlas.hazards.indexOf(hz.name);
  const lossM = atlas.metricByKey.hazard_loss;
  const loss = useMemo(() => atlas.counties.hazardLoss.map((r) => r?.[j] ?? 0), [atlas, j]);
  const totals = useMemo(() => atlas.hazards.map((n, k) => ({ n, v: atlas.counties.hazardLoss.reduce((t, r) => t + (r?.[k] ?? 0), 0) })).sort((a, b) => b.v - a.v), [atlas]);
  const threat = useMemo(() => topThreat(atlas), [atlas]);
  const threatCounts = useMemo(() => { const c: Record<string, number> = {}; threat.forEach((t) => t && (c[t] = (c[t] || 0) + 1)); return Object.entries(c).sort((a, b) => b[1] - a[1]); }, [threat]);
  const all = atlas.counties.fips.map((_, i) => i);
  const byLoss = all.filter((i) => loss[i] > 0).sort((a, b) => loss[b] - loss[a]).slice(0, 10);
  const byScore = topCounties(atlas, key, all, 10);
  const stateLoss = atlas.stateList.map((s) => ({ s, v: all.filter((i) => atlas.stateOf[i] === s).reduce((t, i) => t + loss[i], 0) })).sort((a, b) => b.v - a.v).slice(0, 12);
  const total = totals.find((t) => t.n === hz.name)?.v ?? 0;
  const high = atlas.counties.values[key].filter((v) => v !== null && v >= 90).length;
  const cat = useMemo(() => ({
    colors: threat.map((t) => (t ? hazColor(t) : null)),
    legend: threatCounts.slice(0, 10).map(([n, c]) => ({ label: `${n} (${c})`, color: hazColor(n) })),
    label: (i: number) => `Biggest threat: ${threat[i] ?? 'n/a'} · ${fmt(lossM, atlas.counties.hazardLoss[i]?.[atlas.hazards.indexOf(threat[i] || '')] ?? null, { compact: true })}/yr`
  }), [threat, threatCounts, atlas, lossM]);

  return (
    <>
      <div className="dz-top"><PageHeader eyebrow="Disaster explorer" title="Which disasters threaten America, and where">
        FEMA's National Risk Index models 18 natural hazards for every county: how likely, how damaging and how prepared each place is. Pick a hazard, or see which one is each county's biggest threat.
      </PageHeader></div>
      <div className="container section">
        <div className="dz-cards">
          {HAZ.map((h) => (
            <button key={h.key} className={`dz-card ${h.key === key && view === 'hazard' ? 'on' : ''}`} style={{ ['--hz' as any]: h.color }} onClick={() => setSp({ h: h.key }, { replace: true })}>
              <i /><b>{h.name}</b><small>${fmt(lossM, totals.find((t) => t.n === h.name)?.v ?? 0, { compact: true }).replace('$', '')}/yr</small>
            </button>
          ))}
          <button className={`dz-card threat ${view === 'threat' ? 'on' : ''}`} onClick={() => setSp({ h: key, v: 'threat' }, { replace: true })}><i /><b>Biggest threat map</b><small>All hazards</small></button>
        </div>

        {view === 'threat' ? (
          <div className="grid g-map" style={{ marginTop: 18 }}>
            <Panel title="Each county's biggest natural threat" subtitle="Colored by the hazard with the largest expected annual dollar loss"><USMap metric="hazard_loss" categorical={cat} /></Panel>
            <Panel title="Counties by biggest threat"><Chart height={460} option={rankedOption(threatCounts.slice(0, 12).map((t) => t[0]).reverse(), threatCounts.slice(0, 12).map((t) => t[1]).reverse(), { key: 'n', label: 'Counties', fmt: 'int', unit: 'counties' } as any, 'bar', '#1a4480')} /></Panel>
          </div>
        ) : (
          <>
            <div className="kpis" style={{ marginTop: 18 }}>
              <Kpi label={`${hz.name}: expected annual loss`} value={fmt(lossM, total, { compact: true })} sub="All US counties, per year" />
              <Kpi label="Share of all hazard losses" value={`${((total / totals.reduce((t, x) => t + x.v, 0)) * 100).toFixed(1)}%`} sub={`Rank #${totals.findIndex((t) => t.n === hz.name) + 1} of 18 hazards`} />
              <Kpi label="Counties in the top 10% of risk" value={high.toLocaleString()} sub="Risk score 90+ (national percentile)" />
              <Kpi label="Most exposed state" value={atlas.states[stateLoss[0].s].name} sub={`${fmt(lossM, stateLoss[0].v, { compact: true })} per year`} />
            </div>
            <div className="grid g-map" style={{ marginTop: 18 }}>
              <Panel title={`${hz.name} risk by county`} subtitle={atlas.metricByKey[key].description}><USMap metric={key} scheme="reds" /></Panel>
              <Panel title={`Largest expected ${hz.name.toLowerCase()} losses`} subtitle="Dollars per year">
                <ol className="rank-list">{byLoss.map((i) => <li key={i}><Link to={`/county/${atlas.counties.fips[i]}`}>{countyLabel(atlas, i)}</Link><b>{fmt(lossM, loss[i], { compact: true })}</b></li>)}</ol>
              </Panel>
            </div>
            <div className="grid g2" style={{ marginTop: 18 }}>
              <Panel title={`${hz.name} losses by state`}><Chart height={360} option={rankedOption(stateLoss.map((x) => atlas.states[x.s].name).reverse(), stateLoss.map((x) => x.v).reverse(), lossM, 'bar', hz.color)} /></Panel>
              <Panel title={`Highest ${hz.name.toLowerCase()} risk scores`}><Chart height={360} option={rankedOption(byScore.labels.slice().reverse(), byScore.values.slice().reverse(), atlas.metricByKey[key], 'bar', hz.color)} /></Panel>
            </div>
          </>
        )}
        <div style={{ height: 18 }} />
        <Panel title="America's costliest hazards" subtitle="Total expected annual loss across all counties (FEMA NRI)">
          <Chart height={380} option={{ tooltip: { trigger: 'item', valueFormatter: (v: any) => fmt(lossM, v) }, series: [{ type: 'treemap', roam: false, nodeClick: false, breadcrumb: { show: false }, label: { formatter: (p: any) => `${p.name}\n${fmt(lossM, p.value, { compact: true })}`, fontWeight: 700 }, data: totals.filter((t) => t.v > 0).map((t) => ({ name: t.n, value: t.v, itemStyle: { color: hazColor(t.n) } })) }] }} />
        </Panel>
      </div>
    </>
  );
}
