import { useAtlas } from '../lib/data';
import { usePlaces } from '../lib/places';
import { useSeriesIndex } from '../lib/timeseries';
import Panel, { PageHeader } from '../components/Panel';

function dl(name: string, text: string, type = 'text/csv') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const esc = (v: unknown) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (head: string[], rows: unknown[][]) => [head, ...rows].map((r) => r.map(esc).join(',')).join('\n');

export default function DataCenter() {
  const { atlas } = useAtlas();
  const places = usePlaces(true);
  const ts = useSeriesIndex();
  const keys = atlas.metrics.map((m) => m.key);
  const counties = () => dl('us-county-atlas-counties.csv', csv(['fips', 'county', 'state', ...keys], atlas.counties.fips.map((f, i) => [f, atlas.counties.name[i], atlas.states[atlas.stateOf[i]].abbr, ...keys.map((k) => atlas.counties.values[k][i])])));
  const states = () => dl('us-county-atlas-states.csv', csv(['fips', 'state', 'abbr', 'region', ...keys], atlas.stateList.map((s) => [s, atlas.states[s].name, atlas.states[s].abbr, atlas.states[s].region, ...keys.map((k) => atlas.states[s].values[k] ?? '')])));
  const cities = () => places && dl('us-county-atlas-cities.csv', csv(['geoid', 'name', 'state', 'county_fips', 'lat', 'lon', ...places.metrics.map((m) => m.key)], places.geoid.map((g, i) => [g, places.name[i], atlas.states[g.slice(0, 2)]?.abbr, places.county[i], places.lat[i], places.lon[i], ...places.metrics.map((m) => places.values[m.key][i])])));
  const dict = () => dl('us-county-atlas-dictionary.csv', csv(['level', 'key', 'label', 'category', 'unit', 'higher_is_better', 'source', 'description'], [...atlas.metrics.map((m) => ['county/state', m.key, m.label, m.category, m.unit, m.higherIsBetter, m.source, m.description]), ...(places?.metrics || []).map((m) => ['city', m.key, m.label, m.category, '', m.higherIsBetter, m.source, ''])]));
  const items = [
    { t: 'Counties', d: `${atlas.n.toLocaleString()} rows × ${keys.length} indicators`, f: counties, j: `${import.meta.env.BASE_URL}data/atlas.json` },
    { t: 'States', d: `51 rows × ${keys.length} indicators`, f: states, j: `${import.meta.env.BASE_URL}data/atlas.json` },
    { t: 'Cities & towns', d: `${places?.n.toLocaleString() || '10,216'} rows × ${places?.metrics.length || 32} indicators`, f: cities, j: `${import.meta.env.BASE_URL}data/places.json` },
    { t: 'Data dictionary', d: 'Every indicator: definition, unit, direction, source', f: dict, j: null },
  ];
  return (
    <>
      <PageHeader eyebrow="Open data" title="Download center">All data behind the atlas, free to download. Built from public sources: Census, CDC, FEMA, BLS, BEA, NHTSA and County Health Rankings.</PageHeader>
      <div className="container section">
        <div className="dl-grid">
          {items.map((x) => <div key={x.t} className="dl-card"><b>{x.t}</b><small>{x.d}</small><div><button className="btn" onClick={x.f}>⤓ CSV</button>{x.j && <a className="btn ghost" href={x.j} download>⤓ JSON</a>}</div></div>)}
        </div>
        <div style={{ height: 18 }} />
        <Panel title="Long-run time series (JSON)" subtitle="Every county, state and the US, every year">
          <div className="dl-grid">{(ts || []).map((m) => <div key={m.key} className="dl-card"><b>{m.label}</b><small>{m.start}–{m.end} · {m.counties.toLocaleString()} counties · {m.source}</small><div><a className="btn ghost" href={`${import.meta.env.BASE_URL}data/ts/${m.key}.json`} download>⤓ JSON</a></div></div>)}</div>
        </Panel>
        <div style={{ height: 18 }} />
        <Panel title={`Data dictionary: ${atlas.metrics.length + (places?.metrics.length || 0)} indicators`}>
          <div className="table-scroll"><table className="data"><thead><tr><th>Level</th><th>Indicator</th><th>Category</th><th>Better</th><th>Source</th></tr></thead><tbody>
            {atlas.metrics.map((m) => <tr key={'c' + m.key}><td className="small muted">County/state</td><td><b>{m.label}</b><div className="small muted">{m.description}</div></td><td className="small">{m.category}</td><td className="small">{m.higherIsBetter === null ? '—' : m.higherIsBetter ? 'Higher' : 'Lower'}</td><td className="small">{m.source}</td></tr>)}
            {(places?.metrics || []).map((m) => <tr key={'p' + m.key}><td className="small muted">City</td><td><b>{m.label}</b></td><td className="small">{m.category}</td><td className="small">{m.higherIsBetter === null ? '—' : m.higherIsBetter ? 'Higher' : 'Lower'}</td><td className="small">{m.source}</td></tr>)}
          </tbody></table></div>
        </Panel>
      </div>
    </>
  );
}
