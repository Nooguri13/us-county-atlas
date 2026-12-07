import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { topCounties } from '../lib/charts';
import Panel, { PageHeader, Segmented } from '../components/Panel';
import { FactorChips, MetricSelect } from '../components/Pickers';
import Map3D from '../components/Map3D';
import { placeLabel, usePlaces } from '../lib/places';

export default function View3D() {
  const { atlas } = useAtlas();
  const [sp, setSp] = useSearchParams();
  const metric = atlas.metricByKey[sp.get('m') || ''] ? sp.get('m')! : 'population';
  const setMetric = (k: string) => setSp({ m: k }, { replace: true });
  const setCity = (o: Record<string, string>) => setSp({ m: metric, layer: 'cities', cm: sp.get('cm') || 'population', ...o }, { replace: true });
  const [rotate, setRotate] = useState(true);
  const [ex, setEx] = useState(1);
  const [mode, setMode] = useState<'rank' | 'value'>('rank');
  const [dark, setDark] = useState(true);
  const layer = sp.get('layer') === 'cities' ? 'cities' : 'counties';
  const cityMetric = sp.get('cm') || 'population';
  const places = usePlaces(layer === 'cities');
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
          <div className="toolbar" style={{ marginBottom: 10 }}>
            <label className="field"><span>Show</span><Segmented value={layer} onChange={(v) => (v === 'cities' ? setCity({}) : setMetric(metric))} options={[{ value: 'counties', label: '3,144 counties' }, { value: 'cities', label: '10,216 cities (spikes)' }]} /></label>
            {layer === 'cities' && places && <label className="field"><span>City spikes by</span><select value={cityMetric} onChange={(e) => setCity({ cm: e.target.value })}>{places.metrics.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>}
          </div>
          {layer === 'counties' && <div style={{ marginBottom: 12 }}><FactorChips value={metric} onChange={setMetric} /></div>}
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <MetricSelect label="All 88 indicators" value={metric} onChange={setMetric} />
            <label className="field"><span>Height from</span><Segmented value={mode} onChange={setMode} options={[{ value: 'rank', label: 'Percentile' }, { value: 'value', label: 'Actual value' }]} /></label>
            <label className="field"><span>Height ×{ex.toFixed(1)}</span><input type="range" min={0.3} max={3} step={0.1} value={ex} onChange={(e) => setEx(Number(e.target.value))} /></label>
            <label className="field"><span>Theme</span><Segmented value={dark ? 'd' : 'l'} onChange={(v) => setDark(v === 'd')} options={[{ value: 'd', label: 'Night' }, { value: 'l', label: 'Day' }]} /></label>
            <button className={`btn ${rotate ? 'gold' : 'ghost'}`} onClick={() => setRotate(!rotate)}>{rotate ? '❚❚ Stop rotation' : '⟳ Auto-rotate'}</button>
          </div>
        </Panel>
        <div className="grid g-map" style={{ marginTop: 18 }}>
          <Map3D metric={metric} height={640} autoRotate={rotate} exaggeration={ex} heightMode={mode} dark={dark} places={places} cityMetric={layer === 'cities' ? cityMetric : null} />
          <div className="grid" style={{ alignContent: 'start' }}>
            {layer === 'cities' && places && (() => { const v = places.values[cityMetric]; const ids = places.geoid.map((_, i) => i).filter((i) => v[i] !== null).sort((a, b) => v[b]! - v[a]!).slice(0, 8); const cm = places.metricByKey[cityMetric];
              return <Panel title={`Tallest city spikes: ${cm.label.toLowerCase()}`} subtitle={cm.source}><ol className="rank-list">{ids.map((i) => <li key={i}><Link to={`/city/${places.geoid[i]}`}>{placeLabel(places, i, (s) => atlas.states[s]?.abbr || s)}</Link><b>{fmt(cm as any, v[i], { compact: true })}</b></li>)}</ol></Panel>; })()}
            {layer === 'counties' && <>
            <Panel title={m.label} subtitle={`${m.description} Source: ${m.source}.`}>
              <div className="kpi-big">{fmt(m, atlas.us[metric], { compact: true, unit: true })}</div>
              <div className="small muted">United States</div>
            </Panel>
            <Panel title="Tallest peaks">
              <ol className="rank-list">{top.idx.map((i, r) => <li key={i}><Link to={`/county/${atlas.counties.fips[i]}`}>{countyLabel(atlas, i)}</Link><b>{fmt(m, top.values[r], { compact: true })}</b></li>)}</ol>
            </Panel>
            </>}
            <Link className="btn" to={`/explore/${metric}`}>Open full 2D dashboard →</Link>
          </div>
        </div>
      </div>
    </>
  );
}
