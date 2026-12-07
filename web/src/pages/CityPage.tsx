import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { ordinal } from '../lib/format';
import { placeGoodPct, placeLabel, placePct, usePlaces } from '../lib/places';
import { quantile } from '../lib/stats';
import Panel, { Kpi, PageHeader } from '../components/Panel';
import Chart from '../components/Chart';
import TrendPanel from '../components/TrendPanel';
import { CityShare } from '../components/ShareButtons';
import FavButton from '../components/FavButton';
import { radarOption } from '../lib/charts';

const KPIS = ['income', 'poverty', 'unemployment', 'home_value', 'rent', 'bachelors', 'uninsured', 'obesity'];
const RADAR: [string, string][] = [['income', 'Income'], ['poverty', 'Low poverty'], ['unemployment', 'Jobs'], ['bachelors', 'Education'], ['broadband', 'Broadband'], ['uninsured', 'Insured'], ['obesity', 'Healthy weight'], ['long_commute', 'Short commutes'], ['owner_occupied', 'Homeownership']];
const SIM = ['income', 'poverty', 'bachelors', 'median_age', 'home_value', 'density', 'owner_occupied', 'hispanic', 'black', 'white', 'wfh'];

export default function CityPage() {
  const { geoid = '' } = useParams();
  const { atlas } = useAtlas();
  const p = usePlaces(true);
  const abbr = (s: string) => atlas.states[s]?.abbr || s;
  const i = p?.index[geoid];
  const similar = useMemo(() => {
    if (!p || i === undefined) return [];
    const stats = SIM.map((k) => { const v = p.values[k].filter((x): x is number => x !== null); const mu = v.reduce((a, b) => a + b, 0) / v.length; const sd = Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / v.length) || 1; return { k, mu, sd }; });
    const z = (j: number) => stats.map(({ k, mu, sd }) => { const v = p.values[k][j]; return v === null ? 0 : (k === 'density' || k === 'home_value' ? (Math.log1p(v) - Math.log1p(mu)) * 2 : (v - mu) / sd); });
    const me = z(i);
    const out: { j: number; d: number }[] = [];
    for (let j = 0; j < p.n; j++) if (j !== i && (p.values.population[j] ?? 0) > 10000) { const zj = z(j); out.push({ j, d: zj.reduce((t, x, q) => t + (x - me[q]) ** 2, 0) }); }
    return out.sort((a, b) => a.d - b.d).slice(0, 8);
  }, [p, i]);
  if (!p) return <div className="container section">Loading city data…</div>;
  if (i === undefined) return <div className="container section"><h1>City not found</h1><Link to="/leaderboard?lv=city">Browse all cities</Link></div>;
  const name = placeLabel(p, i, abbr);
  const st = geoid.slice(0, 2), S = atlas.states[st];
  const fips = p.county[i], ci = fips ? atlas.index[fips] : undefined;
  const v = (k: string) => p.values[k]?.[i] ?? null;
  return (
    <>
      <PageHeader eyebrow={`City profile · ${S?.name}`} title={name}>
        <span className="tag">Population {fmt(p.metricByKey.population as any, v('population'))}</span>
        <span className="tag">{fmt(p.metricByKey.density as any, v('density'))} people / sq mi</span>
        {v('growth') !== null && <span className="tag">{(v('growth')! >= 0 ? '+' : '') + v('growth')!.toFixed(1)}% since 2020</span>}
        <span className="tag">Median age {v('median_age')}</span>
        <div style={{ marginTop: 10 }}>
          <Link className="btn gold" to={`/compare?lv=city&a=p:${geoid}&b=p:${geoid === '3651000' ? '0644000' : '3651000'}`}>Compare with another city ⚔</Link>{' '}
          {ci !== undefined && <Link className="btn ghost" to={`/county/${fips}`}>{countyLabel(atlas, ci)}</Link>}{' '}
          <Link className="btn ghost" to={`/state/${st}`}>{S?.name}</Link>{' '}<CityShare i={i} places={p} /> <FavButton id={`p:${p.geoid[i]}`} />
        </div>
      </PageHeader>
      <div className="container section">
        <div className="kpis">
          {KPIS.map((k) => { const m = p.metricByKey[k]; const g = placeGoodPct(p, k, v(k)); const pc = placePct(p, k, v(k));
            return <Kpi key={k} label={m.label} value={fmt(m as any, v(k), { compact: true })} sub={Number.isFinite(pc) ? `${ordinal(Math.round(pc))} percentile of ${p.n.toLocaleString()} cities` : 'No data'} tone={!Number.isFinite(g) || m.higherIsBetter === null ? undefined : g >= 50 ? 'good' : 'bad'} />; })}
        </div>
        <div className="grid g2" style={{ marginTop: 18 }}>
          <Panel title="City profile" subtitle="Percentile among US cities and towns (100 = most favorable)">
            <Chart height={340} option={radarOption(RADAR.map((r) => r[1]), [{ name, color: '#d83933', values: RADAR.map(([k]) => Math.round(placeGoodPct(p, k, v(k)) || 0)) }])} />
          </Panel>
          <Panel title="Most similar cities" subtitle="Closest match on income, education, housing, age, density and demographics">
            <ol className="rank-list">{similar.map(({ j }) => <li key={j}><Link to={`/city/${p.geoid[j]}`}>{placeLabel(p, j, abbr)}</Link><Link className="small" to={`/compare?lv=city&a=p:${geoid}&b=p:${p.geoid[j]}`}>compare ⚔</Link></li>)}</ol>
          </Panel>
        </div>
        <div style={{ height: 18 }} />
        <Panel title={`All ${p.metrics.length} indicators`} subtitle="Bar shows where this city ranks among all US cities and towns with 2,500+ residents">
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>Indicator</th><th className="num">{name}</th><th>Percentile among cities</th><th className="num">Typical US city</th></tr></thead>
              <tbody>
                {[...new Set(p.metrics.map((m) => m.category))].flatMap((c) => [
                  <tr key={c}><td colSpan={4} className="vs-cat-row">{c}</td></tr>,
                  ...p.metrics.filter((m) => m.category === c).map((m) => { const pc = placePct(p, m.key, v(m.key)); const g = placeGoodPct(p, m.key, v(m.key));
                    return <tr key={m.key}><td><Link to={`/leaderboard?lv=city&m=${m.key}`}>{m.label}</Link></td><td className="num"><b>{fmt(m as any, v(m.key), { compact: true })}</b></td>
                      <td><div className="pbar"><i style={{ width: `${Number.isFinite(pc) ? pc : 0}%`, background: m.higherIsBetter === null ? '#1a4480' : g >= 50 ? '#008817' : '#d83933' }} /><span>{Number.isFinite(pc) ? ordinal(Math.round(pc)) : '—'}</span></div></td>
                      <td className="num muted">{fmt(m as any, quantile(p.sorted[m.key], 0.5), { compact: true })}</td></tr>; })
                ])}
              </tbody>
            </table>
          </div>
          <p className="note">Sources: Census ACS 2019–2023 5-year estimates; Census Vintage 2024 population estimates; CDC PLACES 2024 (model-based health estimates).</p>
        </Panel>
        {ci !== undefined && fips && (
          <div style={{ marginTop: 18 }}>
            <TrendPanel atlasIndex={atlas.index} title={`Long-run history of ${countyLabel(atlas, ci)}, home county of ${name.split(',')[0]}`} entities={[{ name: countyLabel(atlas, ci), fips, bold: true, color: '#d83933' }, { name: S.name, state: st, color: '#005ea2' }, { name: 'United States', us: true, dashed: true, color: '#162e51' }]} />
          </div>
        )}
      </div>
    </>
  );
}
