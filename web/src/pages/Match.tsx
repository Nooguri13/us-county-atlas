import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { pct } from '../lib/derived';
import { placeLabel, placePct, usePlaces } from '../lib/places';
import { cityTopoXY } from '../lib/project';
import { quantileScale } from '../lib/colors';
import * as chroma from 'd3-scale-chromatic';
import Panel, { PageHeader, Segmented } from '../components/Panel';
import MiniMap, { type MapPoint } from '../components/MiniMap';
import Chart from '../components/Chart';
import { radarOption } from '../lib/charts';

type Lv = 'city' | 'county';
type Spec = [string, 1 | -1][];
interface Pri { id: string; label: string; hint: string; city?: Spec; viaCounty?: Spec; county: Spec }
const PRI: Pri[] = [
  { id: 'afford', label: 'Affordable housing', hint: 'Home values, rent, housing burden', city: [['home_value', -1], ['rent', -1]], county: [['housing_problems', -1], ['child_care_cost', -1]] },
  { id: 'jobs', label: 'Strong job market', hint: 'Low unemployment, job growth', city: [['unemployment', -1]], viaCounty: [['job_growth', 1]], county: [['unemployment', -1], ['job_growth', 1]] },
  { id: 'income', label: 'High incomes', hint: 'Household income, low poverty', city: [['income', 1], ['poverty', -1]], county: [['income', 1], ['child_poverty', -1]] },
  { id: 'safety', label: 'Safety', hint: 'Homicides, traffic deaths, firearm deaths', viaCounty: [['homicides', -1], ['crash_deaths', -1], ['firearm_fatalities', -1]], county: [['homicides', -1], ['crash_deaths', -1], ['firearm_fatalities', -1]] },
  { id: 'edu', label: 'Education', hint: "Degrees and graduation rates", city: [['bachelors', 1]], county: [['hs_completion', 1]] },
  { id: 'health', label: 'Healthy living', hint: 'Obesity, activity, life expectancy', city: [['obesity', -1], ['inactivity', -1], ['smoking', -1]], viaCounty: [['life_expectancy', 1]], county: [['life_expectancy', 1], ['obesity', -1], ['smoking', -1]] },
  { id: 'air', label: 'Clean air', hint: 'Fine-particle pollution (PM2.5)', viaCounty: [['pm25', -1]], county: [['pm25', -1]] },
  { id: 'hazard', label: 'Low disaster risk', hint: 'FEMA hazard and wildfire risk', viaCounty: [['hazard_risk', -1], ['wildfire_risk', -1]], county: [['hazard_risk', -1], ['wildfire_risk', -1]] },
  { id: 'net', label: 'Fast internet', hint: 'Broadband access', city: [['broadband', 1]], county: [['broadband', 1]] },
  { id: 'commute', label: 'Short commutes', hint: 'Few 45+ minute commutes', city: [['long_commute', -1]], county: [['long_commute', -1]] },
  { id: 'insured', label: 'Health coverage', hint: 'Low uninsured rate', city: [['uninsured', -1]], county: [['uninsured', -1]] },
  { id: 'growth', label: 'Growing & dynamic', hint: 'Population and job growth', city: [['growth', 1]], viaCounty: [['job_growth', 1]], county: [['job_growth', 1], ['establishments', 1]] }
];
const LEVELS = ['Skip', 'Nice', 'Important', 'Must-have'];
const DEFAULT = 'afford:2,jobs:2,safety:2,health:1,air:1,hazard:1';
const SIZES: Record<Lv, { v: string; l: string; min: number; max: number }[]> = {
  city: [{ v: 'any', l: 'Any size (10K+)', min: 10000, max: 1e9 }, { v: 'all', l: 'Include small towns', min: 0, max: 1e9 }, { v: 'big', l: 'Big city 250K+', min: 250000, max: 1e9 }, { v: 'mid', l: 'Mid-size 50–250K', min: 50000, max: 250000 }, { v: 'small', l: 'Small city 10–50K', min: 10000, max: 50000 }],
  county: [{ v: 'any', l: 'Any size', min: 0, max: 1e9 }, { v: 'big', l: 'Metro 500K+', min: 500000, max: 1e9 }, { v: 'mid', l: 'Mid 100–500K', min: 100000, max: 500000 }, { v: 'small', l: 'Rural <100K', min: 0, max: 100000 }]
};

export default function Match() {
  const { atlas, topo } = useAtlas();
  const [sp, setSp] = useSearchParams();
  const lv = (sp.get('lv') as Lv) || 'city';
  const size = sp.get('sz') || 'any';
  const region = sp.get('rg') || 'any';
  const w: Record<string, number> = Object.fromEntries((sp.get('w') ?? DEFAULT).split(',').filter(Boolean).map((x) => { const [k, v] = x.split(':'); return [k, Number(v)]; }));
  const places = usePlaces(lv === 'city');
  const upd = (o: Record<string, string>) => setSp({ lv, sz: size, rg: region, w: Object.entries(w).filter(([, v]) => v > 0).map(([k, v]) => `${k}:${v}`).join(','), ...o }, { replace: true });
  const setW = (id: string, v: number) => { const n = { ...w, [id]: v }; upd({ w: Object.entries(n).filter(([, x]) => x > 0).map(([k, x]) => `${k}:${x}`).join(',') }); };
  const active = PRI.filter((p) => (w[p.id] || 0) > 0);
  const abbr = (s: string) => atlas.states[s]?.abbr || s;

  const result = useMemo(() => {
    if (lv === 'city' && !places) return null;
    const sz = SIZES[lv].find((s) => s.v === size) || SIZES[lv][0];
    const n = lv === 'city' ? places!.n : atlas.n;
    const out: { i: number; score: number; comps: number[] }[] = [];
    const cpct = (key: string, ci: number | undefined, dir: number) => { if (ci === undefined) return NaN; const p = pct(atlas, key, atlas.counties.values[key]?.[ci]); return dir > 0 ? p : 100 - p; };
    for (let i = 0; i < n; i++) {
      const popv = lv === 'city' ? places!.values.population[i] : atlas.counties.values.population[i];
      if ((popv ?? 0) < sz.min || (popv ?? 0) >= sz.max) continue;
      const st = lv === 'city' ? places!.geoid[i].slice(0, 2) : atlas.stateOf[i];
      if (region !== 'any' && atlas.states[st]?.region !== region) continue;
      const ci = lv === 'city' ? (places!.county[i] ? atlas.index[places!.county[i]!] : undefined) : i;
      let tw = 0, ts = 0, ok = true;
      const comps = active.map((p) => {
        const vals: number[] = [];
        if (lv === 'city') {
          (p.city || []).forEach(([k, d]) => { const x = placePct(places!, k, places!.values[k]?.[i]); if (Number.isFinite(x)) vals.push(d > 0 ? x : 100 - x); });
          (p.viaCounty || []).forEach(([k, d]) => { const x = cpct(k, ci, d); if (Number.isFinite(x)) vals.push(x); });
        } else p.county.forEach(([k, d]) => { const x = cpct(k, ci, d); if (Number.isFinite(x)) vals.push(x); });
        const c = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 35;
        const wt = w[p.id] === 3 ? 4 : w[p.id];
        if (w[p.id] === 3 && c < 50) ok = false;
        tw += wt; ts += wt * c;
        return c;
      });
      if (!ok || !tw) continue;
      out.push({ i, score: ts / tw, comps });
    }
    out.sort((a, b) => b.score - a.score);
    return { list: out, n: out.length };
  }, [lv, places, atlas, size, region, sp.get('w')]);

  const nameOf = (i: number) => (lv === 'city' ? placeLabel(places!, i, abbr) : countyLabel(atlas, i));
  const linkOf = (i: number) => (lv === 'city' ? `/city/${places!.geoid[i]}` : `/county/${atlas.counties.fips[i]}`);
  const refOf = (i: number) => (lv === 'city' ? `p:${places!.geoid[i]}` : `c:${atlas.counties.fips[i]}`);
  const top = result?.list.slice(0, 12) || [];

  const map = useMemo(() => {
    if (!result) return null;
    if (lv === 'county') {
      const s: (number | null)[] = new Array(atlas.n).fill(null);
      result.list.forEach((r) => (s[r.i] = r.score));
      const sc = quantileScale(s, chroma.interpolateYlGnBu);
      const pts: MapPoint[] = [];
      return { colors: s.map((v) => (v === null ? '#eceff2' : sc.color(v))), points: pts };
    }
    const xy = cityTopoXY(atlas, topo, places!);
    const pts: MapPoint[] = result.list.slice(0, 30).reverse().map((r, k, arr) => { const rank = arr.length - k; return { x: xy[2 * r.i], y: xy[2 * r.i + 1], r: rank <= 3 ? 7 : 4.5, color: rank <= 3 ? '#e5a000' : '#d83933', label: rank <= 5 ? `${rank}. ${placeLabel(places!, r.i, abbr).split(',')[0]}` : undefined }; });
    return { colors: new Array(atlas.n).fill('#dde3ea'), points: pts };
  }, [result, lv, atlas, topo, places]);

  const strengths = (r: { comps: number[] }) => active.map((p, k) => ({ p, c: r.comps[k] })).sort((a, b) => b.c - a.c);
  const best = top[0];
  return (
    <>
      <div className="match-top"><PageHeader eyebrow="Find your place" title="Where in America should you live?">
        Tell us what matters to you. We score {lv === 'city' ? '10,216 cities and towns' : 'all 3,144 counties'} on {PRI.length} life factors using official data and rank your best matches instantly.
      </PageHeader></div>
      <div className="container section">
        <div className="match-layout">
          <Panel title="1. What matters to you?" subtitle="Must-have = must be better than half of all places">
            <div className="toolbar" style={{ marginBottom: 10 }}>
              <Segmented value={lv} onChange={(v) => upd({ lv: v, sz: 'any' })} options={[{ value: 'city', label: 'Cities & towns' }, { value: 'county', label: 'Counties' }]} />
            </div>
            <div className="pri-list">
              {PRI.map((p) => (
                <div key={p.id} className={`pri ${(w[p.id] || 0) > 0 ? 'on' : ''}`}>
                  <div><b>{p.label}</b><small>{p.hint}</small></div>
                  <div className="pri-levels">{LEVELS.map((l, k) => <button key={l} className={(w[p.id] || 0) === k ? `on l${k}` : ''} onClick={() => setW(p.id, k)}>{l}</button>)}</div>
                </div>
              ))}
            </div>
            <div className="toolbar" style={{ marginTop: 12, marginBottom: 0 }}>
              <label className="field"><span>2. Size</span><select value={size} onChange={(e) => upd({ sz: e.target.value })}>{SIZES[lv].map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}</select></label>
              <label className="field"><span>3. Region</span><select value={region} onChange={(e) => upd({ rg: e.target.value })}><option value="any">Anywhere</option>{['Northeast', 'Midwest', 'South', 'West'].map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
              <button className="btn ghost" onClick={() => setSp({ lv }, { replace: true })}>Reset</button>
            </div>
          </Panel>

          <div>
            {!result && <Panel><p className="muted">Loading 10,216 cities…</p></Panel>}
            {result && !active.length && <Panel><p>Pick at least one priority to see your matches.</p></Panel>}
            {result && active.length > 0 && !best && <Panel><p>No places meet all your must-haves. Try relaxing one.</p></Panel>}
            {result && best && (
              <>
                <div className="match-hero">
                  <div className="ring" style={{ background: `conic-gradient(#ffbe2e ${best.score * 3.6}deg, rgba(255,255,255,.15) 0)` }}><span>{Math.round(best.score)}%</span></div>
                  <div>
                    <div className="eyebrow">Your #1 match · out of {result.n.toLocaleString()} {lv === 'city' ? 'places' : 'counties'}</div>
                    <h2><Link to={linkOf(best.i)}>{nameOf(best.i)}</Link></h2>
                    <div className="tags">{strengths(best).slice(0, 3).map((s) => <span key={s.p.id} className="good">✓ {s.p.label} · {Math.round(s.c)}</span>)}{strengths(best).slice(-1).filter((s) => s.c < 50).map((s) => <span key={s.p.id} className="bad">Trade-off: {s.p.label} · {Math.round(s.c)}</span>)}</div>
                    <div style={{ marginTop: 10 }}><Link className="btn gold" to={linkOf(best.i)}>Open profile</Link> {top[1] && <Link className="btn ghost light" to={`/compare?lv=${lv}&a=${refOf(best.i)}&b=${refOf(top[1].i)}`}>Compare #1 vs #2 ⚔</Link>}</div>
                  </div>
                </div>
                <div className="grid g2" style={{ marginTop: 14 }}>
                  <Panel title="Your top matches on the map" subtitle={lv === 'city' ? 'Top 30 shown; gold = top 3' : 'Darker = better match'}>{map && <MiniMap colors={map.colors} points={map.points} />}</Panel>
                  <Panel title="Top 3 side by side" subtitle="Score on each of your priorities (0–100)">
                    <Chart height={300} option={radarOption(active.map((p) => p.label), top.slice(0, 3).map((r, k) => ({ name: nameOf(r.i), color: ['#e5a000', '#d83933', '#005ea2'][k], values: r.comps.map((c) => Math.round(c)) })))} />
                  </Panel>
                </div>
                <div className="match-list">
                  {top.map((r, k) => (
                    <div key={r.i} className="match-card">
                      <div className="rank">{k + 1}</div>
                      <div className="mini-ring" style={{ background: `conic-gradient(#1a4480 ${r.score * 3.6}deg, #e6e9ee 0)` }}><span>{Math.round(r.score)}</span></div>
                      <div className="body">
                        <Link to={linkOf(r.i)}><b>{nameOf(r.i)}</b></Link>
                        <small>{lv === 'city' ? `Pop. ${(places!.values.population[r.i] ?? 0).toLocaleString()}` : `Pop. ${(atlas.counties.values.population[r.i] ?? 0).toLocaleString()}`}</small>
                        <div className="tags">{strengths(r).slice(0, 2).map((s) => <span key={s.p.id} className="good">{s.p.label}</span>)}{strengths(r).slice(-1).filter((s) => s.c < 45).map((s) => <span key={s.p.id} className="bad">{s.p.label}</span>)}</div>
                      </div>
                      {k > 0 && <Link className="small" to={`/compare?lv=${lv}&a=${refOf(best.i)}&b=${refOf(r.i)}`}>vs #1 ⚔</Link>}
                    </div>
                  ))}
                </div>
                <p className="note">Match % is the weighted average of national percentiles on your chosen factors (100 = best in the country). City scores use city data where available and home-county data for safety, air, hazards and job growth.</p>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
