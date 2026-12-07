import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { pearson } from '../lib/stats';
import Panel, { PageHeader } from '../components/Panel';
import MiniMap from '../components/MiniMap';
import USMap from '../components/USMap';
import BivariateLegend from '../components/BivariateLegend';
import { MetricSelect } from '../components/Pickers';
import { bivariate } from '../lib/bivariate';

const PAIRS = [['child_poverty', 'life_expectancy'], ['pct_rural', 'crash_deaths'], ['income', 'broadband'], ['wildfire_risk', 'job_growth'], ['smoking', 'obesity'], ['pm25', 'hazard_risk']];

export default function Gallery() {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const [x, setX] = useState('child_poverty');
  const [y, setY] = useState('life_expectancy');
  const bv = useMemo(() => bivariate(atlas, x, y), [atlas, x, y]);
  const r = useMemo(() => pearson(atlas.counties.values[x], atlas.counties.values[y]).r, [atlas, x, y]);
  const mx = atlas.metricByKey[x], my = atlas.metricByKey[y];
  const hotspots = useMemo(() => atlas.counties.fips.map((_, i) => i).filter((i) => bv.cell[i]?.[0] === 2 && bv.cell[i]?.[1] === 2).sort((a, b) => (atlas.counties.values.population[b] ?? 0) - (atlas.counties.values.population[a] ?? 0)).slice(0, 6), [atlas, bv]);
  return (
    <>
      <PageHeader eyebrow="Map gallery" title="Twenty maps of America">
        Every headline factor at a glance, side by side. Click any map to open its full dashboard, or overlay two factors to see where they overlap.
      </PageHeader>
      <div className="container section">
        <div className="gallery">
          {atlas.featured.map((m, k) => (
            <button key={m.key} className="gallery-card" onClick={() => nav(`/explore/${m.key}`)}>
              <div className="gallery-head"><span className="chip-num">{k + 1}</span><b>{m.label}</b></div>
              <MiniMap metric={m.key} />
              <div className="small muted">US: {fmt(m, atlas.us[m.key], { compact: true, unit: true })} · {m.category}</div>
            </button>
          ))}
        </div>
        <div style={{ height: 24 }} />
        <Panel title="Two-factor map" subtitle={`Each county is colored by where it falls on both factors (thirds of all counties). Correlation r = ${r.toFixed(2)}.`}>
          <div className="toolbar">
            <MetricSelect value={x} onChange={setX} label="Factor 1 (red)" exclude={y} />
            <MetricSelect value={y} onChange={setY} label="Factor 2 (blue)" exclude={x} />
            <div className="field"><span>Try a pairing</span>
              <div className="chips">{PAIRS.map(([a, b]) => <button key={a + b} className={`chip ${a === x && b === y ? 'on' : ''}`} onClick={() => { setX(a); setY(b); }}>{atlas.metricByKey[a].label} × {atlas.metricByKey[b].label}</button>)}</div>
            </div>
          </div>
          <div className="grid g-map">
            <USMap metric={x} categorical={{ colors: bv.colors, legend: [], label: (i) => `${mx.label}: ${fmt(mx, atlas.counties.values[x][i], { unit: true })} · ${my.label}: ${fmt(my, atlas.counties.values[y][i], { unit: true })}` }} showLegend={false} />
            <div>
              <BivariateLegend x={mx.label} y={my.label} counts={bv.counts} />
              <p className="small">Dark purple counties are high on both factors; red only on {mx.label.toLowerCase()}; blue only on {my.label.toLowerCase()}; grey low on both.</p>
              <h4>Largest counties high on both</h4>
              <ol className="rank-list">{hotspots.map((i) => <li key={i}><Link to={`/county/${atlas.counties.fips[i]}`}>{countyLabel(atlas, i)}</Link><b className="small muted">{fmt(atlas.metricByKey.population, atlas.counties.values.population[i], { compact: true })}</b></li>)}</ol>
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}
