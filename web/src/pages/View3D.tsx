import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { topCounties } from '../lib/charts';
import Panel, { PageHeader, Segmented } from '../components/Panel';
import { FactorChips, MetricSelect } from '../components/Pickers';
import Map3D from '../components/Map3D';

export default function View3D() {
  const { atlas } = useAtlas();
  const [sp, setSp] = useSearchParams();
  const metric = atlas.metricByKey[sp.get('m') || ''] ? sp.get('m')! : 'population';
  const setMetric = (k: string) => setSp({ m: k }, { replace: true });
  const [rotate, setRotate] = useState(true);
  const [ex, setEx] = useState(1);
  const [mode, setMode] = useState<'rank' | 'value'>('rank');
  const [dark, setDark] = useState(true);
  const m = atlas.metricByKey[metric];
  const all = atlas.counties.fips.map((_, i) => i);
  const top = topCounties(atlas, metric, all, 5);
  return (
    <>
      <PageHeader eyebrow="3D view" title="America in 3D">
        Every county rises by its value on the selected factor. Rotate, tilt and zoom to see where the peaks and valleys are.
      </PageHeader>
      <div className="container section">
        <Panel>
          <div style={{ marginBottom: 12 }}><FactorChips value={metric} onChange={setMetric} /></div>
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <MetricSelect label="All 88 indicators" value={metric} onChange={setMetric} />
            <label className="field"><span>Height from</span><Segmented value={mode} onChange={setMode} options={[{ value: 'rank', label: 'Percentile' }, { value: 'value', label: 'Actual value' }]} /></label>
            <label className="field"><span>Height ×{ex.toFixed(1)}</span><input type="range" min={0.3} max={3} step={0.1} value={ex} onChange={(e) => setEx(Number(e.target.value))} /></label>
            <label className="field"><span>Theme</span><Segmented value={dark ? 'd' : 'l'} onChange={(v) => setDark(v === 'd')} options={[{ value: 'd', label: 'Night' }, { value: 'l', label: 'Day' }]} /></label>
            <button className={`btn ${rotate ? 'gold' : 'ghost'}`} onClick={() => setRotate(!rotate)}>{rotate ? '❚❚ Stop rotation' : '⟳ Auto-rotate'}</button>
          </div>
        </Panel>
        <div className="grid g-map" style={{ marginTop: 18 }}>
          <Map3D metric={metric} height={640} autoRotate={rotate} exaggeration={ex} heightMode={mode} dark={dark} />
          <div className="grid" style={{ alignContent: 'start' }}>
            <Panel title={m.label} subtitle={`${m.description} Source: ${m.source}.`}>
              <div className="kpi-big">{fmt(m, atlas.us[metric], { compact: true, unit: true })}</div>
              <div className="small muted">United States</div>
            </Panel>
            <Panel title="Tallest peaks">
              <ol className="rank-list">{top.idx.map((i, r) => <li key={i}><Link to={`/county/${atlas.counties.fips[i]}`}>{countyLabel(atlas, i)}</Link><b>{fmt(m, top.values[r], { compact: true })}</b></li>)}</ol>
            </Panel>
            <Link className="btn" to={`/explore/${metric}`}>Open full 2D dashboard →</Link>
          </div>
        </div>
      </div>
    </>
  );
}
