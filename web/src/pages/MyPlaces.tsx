import { Link } from 'react-router-dom';
import { useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { usePlaces } from '../lib/places';
import { areaPct, areaValue, headlineKeys, levelMetrics, LEVEL_LABEL, parseRef, type Area, type Level } from '../lib/areas';
import { toggleFav, useFavs } from '../lib/favs';
import Panel, { PageHeader } from '../components/Panel';
import AreaSearch from '../components/AreaSearch';

export default function MyPlaces() {
  const { atlas } = useAtlas();
  const favs = useFavs();
  const p = usePlaces(favs.some((f) => f.startsWith('p:')));
  const areas = favs.map((r) => parseRef(r, atlas, p)).filter((x): x is Area => !!x);
  const levels: Level[] = ['city', 'county', 'state'];
  return (
    <>
      <PageHeader eyebrow="Your watchlist" title="My places">Save any city, county or state with the ☆ Save button on its page, or add one here. Your list is stored in this browser.</PageHeader>
      <div className="container section">
        <div style={{ maxWidth: 520, marginBottom: 18 }}><AreaSearch placeholder="Add a city, county or state…" onPick={(r) => { if (!favs.includes(r)) toggleFav(r); }} /></div>
        {!favs.length && <Panel title="Nothing saved yet"><p className="muted" style={{ margin: 0 }}>Try adding your hometown, the city you'd like to move to and your state.</p></Panel>}
        {levels.map((lv) => {
          const xs = areas.filter((a) => a.level === lv);
          if (!xs.length) return null;
          const ms = levelMetrics(lv, atlas, p); const keys = headlineKeys(lv, atlas, p).slice(0, 9);
          const mb = Object.fromEntries(ms.map((m) => [m.key, m]));
          return (
            <Panel key={lv} title={`${LEVEL_LABEL[lv]} (${xs.length})`} actions={xs.length >= 2 ? <Link className="btn gold" to={`/compare?lv=${lv}&a=${xs[0].ref}&b=${xs[1].ref}`}>Compare first two ⚔</Link> : undefined}>
              <div className="table-scroll"><table className="data"><thead><tr><th>Place</th>{keys.map((k) => <th key={k} className="num">{mb[k]?.label}</th>)}<th></th></tr></thead><tbody>
                {xs.map((a) => <tr key={a.ref}><td><Link to={a.link}><b>{a.name}</b></Link><div className="small muted">{a.sub}</div></td>
                  {keys.map((k) => { const pc = areaPct(a, k, atlas, p); const good = mb[k]?.higherIsBetter === null ? null : mb[k]?.higherIsBetter ? pc : 100 - pc; return <td key={k} className="num" style={{ background: good == null || isNaN(good) ? undefined : `hsla(${good * 1.2}, 70%, 50%, .16)` }}>{fmt(mb[k] as any, areaValue(a, k, atlas, p))}</td>; })}
                  <td><button className="btn ghost small" onClick={() => toggleFav(a.ref)}>Remove</button></td></tr>)}
              </tbody></table></div>
              <p className="small muted" style={{ marginBottom: 0 }}>Cell shading: green = better than most US {lv === 'city' ? 'cities' : lv === 'county' ? 'counties' : 'states'}, red = worse.</p>
            </Panel>
          );
        })}
      </div>
    </>
  );
}
