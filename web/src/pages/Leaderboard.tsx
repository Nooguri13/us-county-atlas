import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { countyLabel, useAtlas, type Val } from '../lib/data';
import { fmt } from '../lib/format';
import { placeLabel, usePlaces } from '../lib/places';
import { LEVEL_LABEL, levelMetrics, type AMetric, type Level } from '../lib/areas';
import Panel, { PageHeader, Segmented } from '../components/Panel';
import { StateSelect } from '../components/Pickers';
import Chart from '../components/Chart';
import { rankedOption } from '../lib/charts';

interface Row { ref: string; link: string; name: string; st: string; v: (k: string) => Val }
const EXTRA: Record<Level, string[]> = { city: ['population', 'income', 'poverty', 'home_value'], county: ['population', 'income', 'unemployment', 'life_expectancy'], state: ['population', 'income', 'unemployment', 'life_expectancy'] };
const PAGE = 50;

export default function Leaderboard() {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const level = (sp.get('lv') as Level) || 'city';
  const places = usePlaces(level === 'city');
  const metrics = levelMetrics(level, atlas, places);
  const metric = metrics.find((m) => m.key === sp.get('m'))?.key || 'population';
  const set = (o: Record<string, string>) => setSp({ lv: level, m: metric, ...o }, { replace: true });
  const [st, setSt] = useState<string | null>(null);
  const [minPop, setMinPop] = useState(0);
  const [q, setQ] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [dir, setDir] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(0);
  const [pick, setPick] = useState<string[]>([]);
  const sk = sortKey || metric;
  const mByKey = useMemo(() => Object.fromEntries(metrics.map((m) => [m.key, m])), [metrics]) as Record<string, AMetric>;
  const m = mByKey[metric];
  const abbr = (s: string) => atlas.states[s]?.abbr || s;

  const rows: Row[] = useMemo(() => {
    if (level === 'city') {
      if (!places) return [];
      return places.geoid.map((g, i) => ({ ref: `p:${g}`, link: `/city/${g}`, name: placeLabel(places, i, abbr), st: g.slice(0, 2), v: (k: string) => places.values[k]?.[i] ?? null }));
    }
    if (level === 'county') return atlas.counties.fips.map((f, i) => ({ ref: `c:${f}`, link: `/county/${f}`, name: countyLabel(atlas, i), st: atlas.stateOf[i], v: (k: string) => atlas.counties.values[k]?.[i] ?? null }));
    return atlas.stateList.map((s) => ({ ref: `s:${s}`, link: `/state/${s}`, name: atlas.states[s].name, st: s, v: (k: string) => atlas.states[s].values[k] ?? null }));
  }, [level, places, atlas]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => (!st || r.st === st) && (r.v('population') ?? 0) >= minPop && (!s || r.name.toLowerCase().includes(s)) && r.v(sk) !== null)
      .sort((a, b) => (dir === 'desc' ? b.v(sk)! - a.v(sk)! : a.v(sk)! - b.v(sk)!));
  }, [rows, st, minPop, q, sk, dir]);

  const top = list.slice(0, 15);
  const cols = [metric, ...EXTRA[level].filter((k) => k !== metric && mByKey[k])];
  const sortBy = (k: string) => { if (k === sk) setDir(dir === 'desc' ? 'asc' : 'desc'); else { setSortKey(k); setDir('desc'); } setPage(0); };
  const toggle = (ref: string) => setPick((p) => (p.includes(ref) ? p.filter((x) => x !== ref) : [...p, ref].slice(-2)));
  const best = m?.higherIsBetter === null ? null : m?.higherIsBetter ? 'desc' : 'asc';

  return (
    <>
      <PageHeader eyebrow="Leaderboards" title="Rank every city, county and state">
        Sort {level === 'city' ? `${places?.n.toLocaleString() || '10,000+'} cities and towns` : level === 'county' ? '3,144 counties' : '51 states'} by any of {metrics.length} indicators. Click any column to re-sort, tick two rows to compare them head-to-head. <Link to="/rankings">Top-10 dashboard →</Link>
      </PageHeader>
      <div className="container section">
        <Panel>
          <div className="toolbar" style={{ alignItems: 'flex-end' }}>
            <label className="field"><span>Level</span><Segmented value={level} onChange={(v) => { setSp({ lv: v, m: 'population' }, { replace: true }); setSortKey(null); setPage(0); setPick([]); }} options={(['city', 'county', 'state'] as Level[]).map((l) => ({ value: l, label: LEVEL_LABEL[l] }))} /></label>
            <label className="field"><span>Rank by</span>
              <select value={metric} onChange={(e) => { set({ m: e.target.value }); setSortKey(null); setPage(0); }}>
                {[...new Set(metrics.map((x) => x.category))].map((c) => <optgroup key={c} label={c}>{metrics.filter((x) => x.category === c).map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</optgroup>)}
              </select>
            </label>
            <label className="field"><span>Order</span><Segmented value={dir} onChange={(v) => { setDir(v); setPage(0); }} options={[{ value: 'desc', label: 'Highest first' }, { value: 'asc', label: 'Lowest first' }]} /></label>
            {level !== 'state' && <StateSelect value={st} onChange={(v) => { setSt(v); setPage(0); }} label="State" allLabel="All states" />}
            {level !== 'state' && <label className="field"><span>Minimum population</span><select value={minPop} onChange={(e) => { setMinPop(Number(e.target.value)); setPage(0); }}>{[0, 10000, 50000, 100000, 250000, 500000, 1000000].map((n) => <option key={n} value={n}>{n ? n.toLocaleString() + '+' : 'Any'}</option>)}</select></label>}
            <label className="field"><span>Filter by name</span><input className="input" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="e.g. Springfield" /></label>
          </div>
          {best && <p className="note" style={{ margin: 0 }}>For {m?.label.toLowerCase()}, {best === 'desc' ? 'higher' : 'lower'} is better.{dir !== best && ' You are viewing the least favorable first.'}</p>}
        </Panel>

        <div className="grid g-map" style={{ marginTop: 18 }}>
          <Panel title={`${list.length.toLocaleString()} ${LEVEL_LABEL[level].toLowerCase()} ranked by ${mByKey[sk]?.label.toLowerCase()}`}
            actions={pick.length === 2 ? <button className="btn gold" onClick={() => nav(`/compare?lv=${level}&a=${pick[0]}&b=${pick[1]}`)}>Compare selected ⚔</button> : <span className="small muted">Tick 2 rows to compare</span>}>
            <div className="table-scroll">
              <table className="data lb">
                <thead><tr><th></th><th>#</th><th>Name</th>{cols.map((k) => <th key={k} className={`num sortable ${k === sk ? 'on' : ''}`} onClick={() => sortBy(k)}>{mByKey[k]?.label}{k === sk ? (dir === 'desc' ? ' ▼' : ' ▲') : ''}</th>)}</tr></thead>
                <tbody>
                  {list.slice(page * PAGE, page * PAGE + PAGE).map((r, j) => (
                    <tr key={r.ref} className={pick.includes(r.ref) ? 'picked' : ''}>
                      <td><input type="checkbox" checked={pick.includes(r.ref)} onChange={() => toggle(r.ref)} aria-label="Select to compare" /></td>
                      <td className="rank">{page * PAGE + j < 3 ? <span className={`medal m${page * PAGE + j}`}>{page * PAGE + j + 1}</span> : page * PAGE + j + 1}</td>
                      <td><Link to={r.link}>{r.name}</Link></td>
                      {cols.map((k) => <td key={k} className="num" style={{ fontWeight: k === sk ? 800 : 400 }}>{fmt(mByKey[k] as any, r.v(k), { compact: k === 'population' ? false : true })}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <button className="btn ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>← Prev</button>
              <span className="small muted">Page {page + 1} of {Math.max(1, Math.ceil(list.length / PAGE))}</span>
              <button className="btn ghost" disabled={(page + 1) * PAGE >= list.length} onClick={() => setPage(page + 1)}>Next →</button>
            </div>
          </Panel>
          <Panel title={`Top 15: ${mByKey[sk]?.label}`} subtitle={mByKey[sk]?.source}>
            <Chart option={rankedOption(top.map((r) => r.name).reverse(), top.map((r) => r.v(sk)!).reverse(), mByKey[sk] as any, 'bar', '#1a4480')} height={560} onClick={(p) => p.dataIndex !== undefined && nav(top[top.length - 1 - p.dataIndex].link)} />
          </Panel>
        </div>
      </div>
    </>
  );
}
