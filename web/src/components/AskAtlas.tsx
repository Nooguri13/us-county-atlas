import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Chart from './Chart';
import { useSeries, fmtTS } from '../lib/timeseries';
import { countyLabel, useAtlas, type Atlas, type Val } from '../lib/data';
import { fmt } from '../lib/format';
import { loadPlaces, placeGoodPct, placeLabel, placePct, type Places } from '../lib/places';
import { goodPct } from '../lib/derived';
import { areaValue, headlineKeys, levelMetrics, parseRef } from '../lib/areas';
import { letter, stateGrades } from '../lib/grades';
import { topCounties } from '../lib/charts';
import { cityTopoXY } from '../lib/project';
import { parse } from '../pages/AIInsights';
import MiniMap from './MiniMap';

export interface Reply { body: ReactNode; follow?: string[]; trace?: string[]; q?: string }
export interface Msg extends Reply { me?: boolean; typing?: boolean }
interface Found { t: 'p' | 'c' | 's'; i: number; alts: number[]; city?: number }
interface Topic { label: string; words: string[]; city: string[]; county: string[] }
interface JaxZip { zip: string; city: string; n: number; med: number; sf_n: number; sf_med: number | null; homestead: number | null; sale_med: number | null; sale_n: number }
interface Jax { parcels: number; zips: JaxZip[]; groups: Record<string, { n: number; med: number; sale_med: number; sale_n: number }> }

export const EXAMPLES = ['Where is Jacksonville?', 'ZIP codes in Jacksonville', 'Are homes overpriced in Jacksonville?', 'Is Austin a good place to live?', 'Compare Austin and Denver', 'Florida vs Texas', 'Most car accidents in Texas', 'Cheapest cities in Florida', 'Report card for Ohio', 'Where should I live?'];

const TOPICS: Topic[] = [
  { label: 'child care', words: ['child care', 'childcare', 'daycare', 'day care'], city: [], county: ['child_care_cost'] },
  { label: 'rent', words: ['rent', 'rents', 'rental', 'rentals', 'renting', 'renter', 'renters', 'apartment', 'apartments', 'lease'], city: ['rent', 'owner_occupied'], county: ['housing_cost_burden', 'homeownership'] },
  { label: 'housing', words: ['house', 'houses', 'home', 'homes', 'housing', 'property', 'properties', 'real estate', 'price', 'prices', 'cost', 'costs', 'expensive', 'afford', 'affordable', 'affordability', 'mortgage', 'value', 'values', 'cheap', 'cheapest', 'condo', 'condos'], city: ['home_value', 'rent', 'owner_occupied', 'vacancy'], county: ['housing_cost_burden', 'homeownership', 'housing_problems'] },
  { label: 'crashes', words: ['crash', 'crashes', 'accident', 'accidents', 'car', 'cars', 'fatal', 'driving', 'drunk', 'dui', 'road', 'roads'], city: [], county: ['crash_deaths', 'alcohol_driving', 'traffic_volume'] },
  { label: 'income', words: ['income', 'incomes', 'salary', 'salaries', 'earn', 'earnings', 'wage', 'wages', 'pay', 'paid', 'rich', 'richest', 'wealthy', 'wealthiest', 'wealth', 'money'], city: ['income', 'per_capita_income', 'poverty'], county: ['income', 'avg_pay', 'child_poverty'] },
  { label: 'poverty', words: ['poverty', 'poor', 'poorest'], city: ['poverty', 'income'], county: ['child_poverty', 'income'] },
  { label: 'jobs', words: ['job', 'jobs', 'unemployment', 'unemployed', 'employment', 'work', 'economy', 'economic', 'business', 'businesses', 'career'], city: ['unemployment', 'wfh'], county: ['unemployment', 'job_growth', 'employment', 'avg_pay'] },
  { label: 'crime', words: ['crime', 'crimes', 'murder', 'murders', 'homicide', 'homicides', 'safe', 'safety', 'safest', 'dangerous', 'violence', 'violent', 'gun', 'guns', 'shooting', 'shootings', 'firearm'], city: [], county: ['homicides', 'firearm_fatalities'] },
  { label: 'wildfire', words: ['fire', 'fires', 'wildfire', 'wildfires'], city: [], county: ['wildfire_risk', 'wildfire_loss'] },
  { label: 'pollution', words: ['pollution', 'polluted', 'air', 'smog', 'pm25', 'air quality', 'dirty', 'cleanest', 'clean'], city: [], county: ['pm25', 'water_violations'] },
  { label: 'hurricanes', words: ['hurricane', 'hurricanes'], city: [], county: ['hrcn_risk'] },
  { label: 'floods', words: ['flood', 'floods', 'flooding'], city: [], county: ['ifld_risk', 'cfld_risk'] },
  { label: 'tornadoes', words: ['tornado', 'tornadoes', 'tornados'], city: [], county: ['trnd_risk'] },
  { label: 'earthquakes', words: ['earthquake', 'earthquakes'], city: [], county: ['erqk_risk'] },
  { label: 'heat', words: ['heat', 'heatwave', 'heatwaves', 'hot', 'hottest'], city: [], county: ['hwav_risk'] },
  { label: 'natural disasters', words: ['disaster', 'disasters', 'hazard', 'hazards', 'natural', 'weather', 'storm', 'storms', 'risk', 'risks', 'climate'], city: [], county: ['hazard_risk', 'hazard_loss', 'social_vulnerability'] },
  { label: 'insurance', words: ['insurance', 'insured', 'uninsured'], city: ['uninsured'], county: ['uninsured'] },
  { label: 'obesity', words: ['obesity', 'obese', 'overweight'], city: ['obesity'], county: ['obesity'] },
  { label: 'smoking', words: ['smoking', 'smoke', 'smokers', 'tobacco', 'cigarettes'], city: ['smoking'], county: ['smoking'] },
  { label: 'drugs', words: ['drug', 'drugs', 'overdose', 'overdoses', 'opioid', 'opioids', 'fentanyl'], city: [], county: ['overdose'] },
  { label: 'mental health', words: ['mental', 'depression', 'depressed', 'suicide', 'suicides', 'lonely', 'loneliness', 'stress'], city: ['depression', 'mental_distress'], county: ['suicides', 'mental_distress', 'loneliness'] },
  { label: 'health', words: ['health', 'healthy', 'healthiest', 'sick', 'hospital', 'hospitals', 'doctor', 'doctors', 'life expectancy', 'lifespan', 'longevity', 'diabetes'], city: ['uninsured', 'obesity', 'diabetes'], county: ['life_expectancy', 'premature_death', 'poor_health', 'primary_care'] },
  { label: 'education', words: ['education', 'educated', 'college', 'degree', 'degrees', 'school', 'schools', 'graduates', 'graduation', 'university', 'smart', 'smartest'], city: ['bachelors'], county: ['hs_completion', 'hs_graduation', 'some_college'] },
  { label: 'internet', words: ['internet', 'broadband', 'wifi', 'online'], city: ['broadband'], county: ['broadband'] },
  { label: 'commute', words: ['commute', 'commutes', 'commuting', 'transit', 'bus', 'remote', 'traffic'], city: ['long_commute', 'transit', 'wfh'], county: ['long_commute', 'traffic_volume'] },
  { label: 'age', words: ['age', 'old', 'older', 'oldest', 'young', 'younger', 'youngest', 'retirees', 'retire', 'retirement', 'seniors', 'elderly', 'kids', 'children'], city: ['median_age'], county: ['pct_65plus', 'pct_under18'] },
  { label: 'diversity', words: ['diversity', 'diverse', 'race', 'racial', 'ethnic', 'ethnicity', 'hispanic', 'latino', 'asian', 'demographics'], city: ['diversity', 'hispanic', 'white', 'black', 'asian'], county: ['pct_white', 'pct_black', 'pct_hispanic', 'pct_asian'] },
  { label: 'population', words: ['population', 'people', 'residents', 'populous', 'populated', 'big', 'biggest', 'largest', 'large', 'size', 'crowded', 'dense', 'density', 'grow', 'growing', 'growth', 'fastest', 'live there', 'many'], city: ['population', 'growth', 'density'], county: ['population', 'density'] },
];
const STOP = new Set('near nearby far distance miles capital capitals zip zips zipcode zipcodes code codes postal overrated overpriced overvalued good nice bad living move moving think you your worth buy buying market a an the is are was were be of in on at for to from and or with by about tell me show give what whats which who how much many does do did can could would should i my it its this that there their than vs versus please info information data stats statistics like near around city town place places county counties state states us usa america american united'.split(' '));
const CMD = ['zipcode', 'zipcodes', 'capital', 'distance', 'nearby', 'overrated', 'overpriced', 'overvalued', 'where', 'located', 'location', 'compare', 'versus', 'highest', 'lowest', 'most', 'least', 'fewest', 'best', 'worst', 'top', 'rank', 'ranking', 'rankings', 'report', 'card', 'grade', 'cities', 'counties', 'states', 'towns', 'smallest', 'greatest', 'better', 'worse', 'live'];
const VOCAB = new Set([...STOP, ...CMD, ...TOPICS.flatMap((t) => t.words.filter((w) => !w.includes(' ')))]);
const FIXABLE = [...new Set([...CMD, ...TOPICS.flatMap((t) => t.words.filter((w) => !w.includes(' ') && w.length >= 4))])];
const SUP = /\b(most|highest|top|largest|biggest|lowest|least|fewest|best|worst|cheapest|safest|richest|poorest|smallest|rank|ranking|rankings|greatest|expensive|affordable|dangerous|healthiest|cleanest|youngest|oldest|wealthiest|smartest|hottest|which)\b/;
const LOWQ = /\b(lowest|least|fewest|smallest|cheapest|affordable|cheap|safest|cleanest|poorest|youngest|low|less)\b/;

const norm = (x: string) => x.toLowerCase().replace(/[.'’]/g, '').replace(/\bsaint\b/g, 'st').replace(/\bmount\b/g, 'mt').replace(/\s+/g, ' ').trim();
const SUFFIX = / (city and borough|consolidated government|metropolitan government|metro government|unified government|urban county|city|town|village|borough|cdp|municipality)$/;
const cityKeys = (name: string) => {
  const b = norm(name).replace(/\s*\(balance\)$/, '').replace(SUFFIX, '').replace(SUFFIX, '');
  const first = b.split(/[-/]/)[0].trim();
  return first && first !== b ? [b, first] : [b];
};

function osa(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}
const tol = (w: string) => (w.length >= 8 ? 2 : 1);

interface Index { city: Map<string, number[]>; county: Map<string, number[]>; state: Map<string, string>; abbr: Map<string, string>; fuzzy: [string, 'p' | 's', number | string][] }
let idxCache: { a: Atlas; p: Places | null; idx: Index } | null = null;
function getIndex(a: Atlas, p: Places | null): Index {
  if (idxCache && idxCache.a === a && idxCache.p === p) return idxCache.idx;
  const city = new Map<string, number[]>(), county = new Map<string, number[]>(), state = new Map<string, string>(), abbr = new Map<string, string>();
  const fuzzy: Index['fuzzy'] = [];
  a.stateList.forEach((s) => { state.set(norm(a.states[s].name), s); abbr.set(a.states[s].abbr.toLowerCase(), s); fuzzy.push([norm(a.states[s].name), 's', s]); });
  state.set('dc', '11'); state.set('washington dc', '11');
  const add = (m: Map<string, number[]>, k: string, i: number) => { const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); };
  for (let i = 0; i < a.n; i++) add(county, norm(a.counties.name[i]), i);
  for (const l of county.values()) l.sort((x, y) => (a.counties.values.population[y] ?? 0) - (a.counties.values.population[x] ?? 0));
  if (p) {
    for (let i = 0; i < p.n; i++) for (const k of cityKeys(p.name[i])) add(city, k, i);
    for (const l of city.values()) l.sort((x, y) => (p.values.population[y] ?? 0) - (p.values.population[x] ?? 0));
    for (const [k, l] of city) if ((p.values.population[l[0]] ?? 0) >= 20000) fuzzy.push([k, 'p', l[0]]);
  }
  const idx = { city, county, state, abbr, fuzzy };
  idxCache = { a, p, idx };
  return idx;
}

function understand(a: Atlas, p: Places | null, q: string) {
  const idx = getIndex(a, p);
  const tok = norm(q).replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(Boolean);
  const used = new Array(tok.length).fill(false);
  const hits: (Found & { at: number })[] = [];
  const qualifier = (j: number): [string, number] | null => {
    for (let n = 3; n >= 1; n--) { if (j + n > tok.length || used.slice(j, j + n).some(Boolean)) continue; const s = idx.state.get(tok.slice(j, j + n).join(' ')); if (s) return [s, n]; }
    if (j < tok.length && !used[j] && tok[j].length === 2 && idx.abbr.has(tok[j])) return [idx.abbr.get(tok[j])!, 1];
    return null;
  };
  const take = (i: number, n: number) => { for (let k = i; k < i + n; k++) used[k] = true; };
  const cityOf = (l: number[], st: string | null) => (st ? l.filter((x) => p!.geoid[x].startsWith(st)) : l);
  for (let n = Math.min(5, tok.length); n >= 1; n--) for (let i = 0; i + n <= tok.length; i++) {
    if (used.slice(i, i + n).some(Boolean)) continue;
    const ph = tok.slice(i, i + n).join(' ');
    if (n === 1 && (VOCAB.has(ph) || ph.length < 3)) continue;
    const nx = tok[i + n];
    if (nx && /^(county|parish|borough|counties|parishes)$/.test(nx)) {
      const l = idx.county.get(ph + ' ' + nx.replace(/ies$/, 'y').replace(/es$/, '')) || idx.county.get(ph + ' county');
      if (l) { take(i, n + 1); const qf = qualifier(i + n + 1); let c = l; if (qf) { const f = l.filter((x) => a.stateOf[x] === qf[0]); if (f.length) { c = f; take(i + n + 1, qf[1]); } } hits.push({ t: 'c', i: c[0], alts: c.slice(1), at: i }); continue; }
    }
    const cl = idx.city.get(ph);
    const qf = cl ? qualifier(i + n) : null;
    if (cl && qf && cityOf(cl, qf[0]).length) { const c = cityOf(cl, qf[0]); take(i, n); take(i + n, qf[1]); hits.push({ t: 'p', i: c[0], alts: cl.filter((x) => x !== c[0]), at: i }); continue; }
    const st = idx.state.get(ph);
    if (st && nx !== 'city') { take(i, n); const big = cl?.[0]; hits.push({ t: 's', i: a.stateList.indexOf(st), alts: [], at: i, city: big != null && (p!.values.population[big] ?? 0) >= 100000 ? big : undefined }); continue; }
    if (cl) { take(i, n + (nx === 'city' ? 1 : 0)); hits.push({ t: 'p', i: cl[0], alts: cl.slice(1), at: i }); continue; }
    if (n <= 2 && !p) { const l = idx.county.get(ph + ' county'); if (l && (a.counties.values.population[l[0]] ?? 0) > 200000) { take(i, n); hits.push({ t: 'c', i: l[0], alts: [], at: i }); } }
  }
  const fixed: string[] = [];
  tok.forEach((w, k) => {
    if (used[k] || VOCAB.has(w) || w.length < 4 || /\d/.test(w)) return;
    let best: string | null = null, bd = 9;
    for (const v of FIXABLE) { const d = osa(w, v, tol(v)); if (d <= tol(v) && d < bd) { bd = d; best = v; } }
    if (best) { fixed.push(`${w}→${best}`); tok[k] = best; used[k] = true; }
  });
  if (!hits.length) {
    for (let n = 2; n >= 1 && !hits.length; n--) for (let i = 0; i + n <= tok.length; i++) {
      if (used.slice(i, i + n).some(Boolean)) continue;
      const ph = tok.slice(i, i + n).join(' ');
      if (ph.length < 5 || (n === 1 && VOCAB.has(ph))) continue;
      let best: Index['fuzzy'][number] | null = null, bd = 9;
      for (const f of idx.fuzzy) { const d = osa(ph, f[0], tol(f[0])); if (d <= tol(f[0]) && (d < bd || (d === bd && best && f[1] === 'p' && best[1] === 'p' && (p!.values.population[f[2] as number] ?? 0) > (p!.values.population[best[2] as number] ?? 0)))) { bd = d; best = f; } }
      if (best) {
        take(i, n); fixed.push(`${ph}→${best[0]}`);
        if (best[1] === 's') hits.push({ t: 's', i: a.stateList.indexOf(best[2] as string), alts: [], at: i });
        else { const qf = qualifier(i + n); const cl = idx.city.get(best[0])!; const c = qf && cityOf(cl, qf[0]).length ? cityOf(cl, qf[0]) : cl; if (qf && c !== cl) take(i + n, qf[1]); hits.push({ t: 'p', i: c[0], alts: cl.filter((x) => x !== c[0]), at: i }); }
        break;
      }
    }
  }
  if (!hits.some((h) => h.t === 's')) { const m = q.match(/\b(?:in|of)\s+([A-Z]{2})\b/); if (m && a.stateByAbbr[m[1]]) hits.push({ t: 's', i: a.stateList.indexOf(a.stateByAbbr[m[1]]), alts: [], at: 99 }); }
  hits.sort((x, y) => x.at - y.at);
  const s = ' ' + tok.join(' ') + ' ';
  const topic = TOPICS.find((t) => t.words.some((w) => (w.includes(' ') ? s.includes(' ' + w + ' ') : tok.includes(w)))) || null;
  const zip = tok.find((w) => /^\d{5}$/.test(w)) || null;
  return { places: hits as Found[], topic, s: s.trim(), fixed, zip };
}

const refOf = (a: Atlas, p: Places | null, f: Found) => (f.t === 's' ? `s:${a.stateList[f.i]}` : f.t === 'c' ? `c:${a.counties.fips[f.i]}` : `p:${p!.geoid[f.i]}`);
const ord = (n: number) => { const r = Math.round(n); const s = ['th', 'st', 'nd', 'rd'], v = r % 100; return r + (s[(v - 20) % 10] || s[v] || s[0]); };
const usd = (v: number | null | undefined) => (v == null ? '—' : v >= 1e9 ? `$${(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v).toLocaleString()}`);
const rankIn = (vals: Val[], v: Val) => (v == null ? null : 1 + vals.filter((x) => x != null && x > v).length);
const fmtLL = (lat: number, lon: number) => `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`;

type Zips = Record<string, [number, number, number, string | null, string[]]>;
let zipPromise: Promise<Zips | null> | null = null;
const loadZips = (): Promise<Zips | null> => (zipPromise ||= fetch(`${import.meta.env.BASE_URL}data/zips.json`).then((r) => r.json()).catch(() => null));
let monPromise: Promise<Record<string, Record<string, [number, number]>> | null> | null = null;
const loadJaxMonth = (): Promise<Record<string, Record<string, [number, number]>> | null> => (monPromise ||= fetch(`${import.meta.env.BASE_URL}data/jax_month.json`).then((r) => r.json()).catch(() => null));
const miles = (a1: number, o1: number, a2: number, o2: number) => { const r = Math.PI / 180; const h = Math.sin(((a2 - a1) * r) / 2) ** 2 + Math.cos(a1 * r) * Math.cos(a2 * r) * Math.sin(((o2 - o1) * r) / 2) ** 2; return 2 * 3958.8 * Math.asin(Math.sqrt(h)); };
const CAPITALS: Record<string, string> = { AL: 'Montgomery', AK: 'Juneau', AZ: 'Phoenix', AR: 'Little Rock', CA: 'Sacramento', CO: 'Denver', CT: 'Hartford', DE: 'Dover', FL: 'Tallahassee', GA: 'Atlanta', HI: 'Urban Honolulu', ID: 'Boise City', IL: 'Springfield', IN: 'Indianapolis', IA: 'Des Moines', KS: 'Topeka', KY: 'Frankfort', LA: 'Baton Rouge', ME: 'Augusta', MD: 'Annapolis', MA: 'Boston', MI: 'Lansing', MN: 'St. Paul', MS: 'Jackson', MO: 'Jefferson City', MT: 'Helena', NE: 'Lincoln', NV: 'Carson City', NH: 'Concord', NJ: 'Trenton', NM: 'Santa Fe', NY: 'Albany', NC: 'Raleigh', ND: 'Bismarck', OH: 'Columbus', OK: 'Oklahoma City', OR: 'Salem', PA: 'Harrisburg', RI: 'Providence', SC: 'Columbia', SD: 'Pierre', TN: 'Nashville', TX: 'Austin', UT: 'Salt Lake City', VT: 'Montpelier', VA: 'Richmond', WA: 'Olympia', WV: 'Charleston', WI: 'Madison', WY: 'Cheyenne' };
let jaxPromise: Promise<Jax | null> | null = null;
const loadJax = (): Promise<Jax | null> => (jaxPromise ||= fetch(`${import.meta.env.BASE_URL}data/jax.json`).then((r) => r.json()).catch(() => null));

function LocMap({ a, topo, p, f }: { a: Atlas; topo: any; p: Places | null; f: Found }) {
  const st = f.t === 's' ? a.stateList[f.i] : f.t === 'c' ? a.stateOf[f.i] : p!.geoid[f.i].slice(0, 2);
  const ci = f.t === 'c' ? f.i : f.t === 'p' && p!.county[f.i] ? a.index[p!.county[f.i]!] : -1;
  const colors = a.counties.fips.map((_, i) => (i === ci ? '#d83933' : a.stateOf[i] === st ? (f.t === 's' ? '#1a4480' : '#9bb5da') : '#e3e7ed'));
  let points;
  if (f.t === 'p' && p) { const xy = cityTopoXY(a, topo, p); points = [{ x: xy[2 * f.i], y: xy[2 * f.i + 1], r: 7, color: '#ffbe2e' }]; }
  return <div className="ask-map"><MiniMap colors={colors} points={points} borderColor="#ffffff" /></div>;
}

function rows(list: [string, ReactNode, string?][]) {
  return <table className="ask-table"><tbody>{list.map(([l, v, n]) => <tr key={l}><td>{l}{n && <small className="ask-sub">{n}</small>}</td><td>{v}</td></tr>)}</tbody></table>;
}

async function answer(a: Atlas, topo: any, p: Places | null, q: string): Promise<Reply> {
  const raw = q.trim();
  const { places: F, topic, s, fixed, zip } = understand(a, p, raw);
  const abbr = (x: string) => a.states[x]?.abbr || x;
  const nameOf = (f: Found) => (f.t === 's' ? a.states[a.stateList[f.i]].name : f.t === 'c' ? countyLabel(a, f.i) : placeLabel(p!, f.i, abbr));
  const linkOf = (f: Found) => (f.t === 's' ? `/state/${a.stateList[f.i]}` : f.t === 'c' ? `/county/${a.counties.fips[f.i]}` : `/city/${p!.geoid[f.i]}`);
  const stOf = (f: Found) => (f.t === 's' ? a.stateList[f.i] : f.t === 'c' ? a.stateOf[f.i] : p!.geoid[f.i].slice(0, 2));
  const cntOf = (f: Found) => (f.t === 'c' ? f.i : f.t === 'p' && p!.county[f.i] ? a.index[p!.county[f.i]!] ?? -1 : -1);
  const isJax = (f: Found) => cntOf(f) === a.index['12031'] || (f.t === 'p' && p!.geoid[f.i] === '1235000');
  const note = fixed.length ? <div className="ask-fix">Reading that as: {fixed.map((x) => x.split('→')[1]).join(', ')}</div> : null;
  const trace = [
    fixed.length ? `Fixed spelling: ${fixed.join(', ')}` : '',
    F.length ? `Found ${F.slice(0, 2).map((f) => `${nameOf(f)} (${f.t === 's' ? 'state' : f.t === 'c' ? 'county' : 'city'})`).join(' and ')}` : zip ? `Found ZIP code ${zip}` : 'No specific place mentioned',
    topic ? `Topic: ${topic.label}` : '',
    `Searched ${F.some((f) => f.t === 'p') || !F.length ? '10,216 cities, ' : ''}3,144 counties and 51 states`,
  ].filter(Boolean);
  const trendFor = F.length === 1 && !topic && !zip ? (F[0].t === 's' && F[0].city == null ? { st: a.stateList[F[0].i], label: a.states[a.stateList[F[0].i]].name } : cntOf(F[0]) >= 0 ? { ci: cntOf(F[0]), label: countyLabel(a, cntOf(F[0])) } : null) : null;
  const wrap = (body: ReactNode, follow?: string[]): Reply => ({ body: <>{note}{body}{trendFor && <PopTrend a={a} {...trendFor} />}</>, follow, trace, q: raw });
  const cm = (key: string) => a.metricByKey[key];
  const pm = (key: string) => p?.metricByKey[key];

  if (/^(hi|hello|hey|yo|hiya|good (morning|afternoon|evening))\b/.test(s) && !F.length) return wrap(<>Hi! Ask me about any US city, county or state: where it is, home prices, jobs, crashes, pollution, health, or how two places compare.</>, ['Where is Jacksonville?', 'Florida vs Texas']);
  if (/^(thanks|thank you|thx|ty)\b/.test(s)) return wrap(<>You're welcome! Anything else you'd like to look up?</>);
  if (/^(help|what can you do|how does this work)/.test(s)) return wrap(<>I understand questions like these:<ul className="ask-list"><li>"Where is Boise?" or just "Boise"</li><li>"House cost in Jacksonville" or "rent in Austin"</li><li>"Compare Austin and Denver"</li><li>"Most car accidents in Texas" or "cheapest cities in Ohio"</li><li>"Report card for Ohio"</li></ul>Spelling mistakes are fine.</>, EXAMPLES.slice(0, 4));
  const cmpWord = /\b(vs|versus|compare|compared|comparison|against|difference|better)\b/.test(s);
  const idx = getIndex(a, p);
  const zipQ = /\b(zip|zips|zipcode|zipcodes|postal)\b/.test(s);
  const whereQ = /\b(where|located|location|locate|which state|what state|which county|what county)\b/.test(s);
  const asCity = (f: Found): Found => (f.t === 's' && f.city != null ? { t: 'p', i: f.city, alts: [] } : f);
  const capitalOf = (st: string) => { const nm = CAPITALS[a.states[st].abbr]; const l = nm && p ? idx.city.get(norm(nm))?.filter((x) => p.geoid[x].startsWith(st)) : null; return l && l.length ? l[0] : -1; };
  const llOf = (f: Found): [number, number] | null => {
    if (f.t === 'p') return [p!.lat[f.i], p!.lon[f.i]];
    if (f.t === 'c') { const la = a.counties.lat[f.i], lo = a.counties.lon[f.i]; return la != null && lo != null ? [la, lo] : null; }
    const c = p ? capitalOf(a.stateList[f.i]) : -1; return c >= 0 ? [p!.lat[c], p!.lon[c]] : null;
  };

  if (/\b(weather|temperature|forecast|time is it|news|sports|president|stocks?|restaurants?|hotels?|flights?)\b/.test(s)) return wrap(<>I answer from the atlas's official public data: people, housing, jobs, safety, health, environment and disasters for every US city, county and state. I can't look up live information like weather, news or businesses.{F.length ? <> Here's <Link to={linkOf(F[0])}>{nameOf(F[0])}</Link>'s profile instead.</> : null}</>, F.length ? [`Tell me about ${nameOf(F[0])}`] : ['Where is Jacksonville?']);
  if (/\bnear me\b/.test(s) && !F.length) return wrap(<>Use the <b>Near me</b> button next to the search box at the top of the page. It finds your nearest city and opens its profile.</>);

  // state capitals
  if (/\bcapitals?\b/.test(s)) {
    const st = F.length ? stOf(F[0]) : null;
    if (st && st !== '11' && p) {
      const c = capitalOf(st), S = a.states[st], nm = CAPITALS[S.abbr];
      return wrap(<>The capital of <b>{S.name}</b> is <b>{c >= 0 ? <Link to={`/city/${p.geoid[c]}`}>{nm}</Link> : nm}</b>{c >= 0 && p.values.population[c] != null && <>, a city of {p.values.population[c]!.toLocaleString()} people</>}.{F[0].t === 'p' && (F[0].i === c ? <> So yes, {nameOf(F[0])} is the capital.</> : <> {nameOf(F[0])} is not the capital.</>)}</>, c >= 0 ? [`Where is ${placeLabel(p, c, abbr)}?`, `Tell me about ${placeLabel(p, c, abbr)}`] : []);
    }
    return wrap(<>The capital of the United States is <Link to="/city/1150000">Washington, DC</Link>. Ask about a state too, like "capital of Texas".</>, ['Capital of Florida', 'Capital of California']);
  }

  // distance
  if (/\b(how far|distance|miles|kilometers|km|drive)\b/.test(s) && F.length >= 2) {
    const x = asCity(F[0]), y = asCity(F[1]), A = llOf(x), B = llOf(y);
    if (A && B) { const mi = miles(A[0], A[1], B[0], B[1]); return wrap(<><b>{nameOf(x)}</b> and <b>{nameOf(y)}</b> are about <b>{Math.round(mi).toLocaleString()} miles</b> ({Math.round(mi * 1.609).toLocaleString()} km) apart in a straight line. Road distance is longer.</>, [`Compare ${nameOf(x)} and ${nameOf(y)}`]); }
  }

  // counts of counties / cities
  if (/\bhow many\b/.test(s) && /\b(counties|county|parishes|cities|city|towns|town|places)\b/.test(s) && !zipQ) {
    if (F.length && F[0].t === 'c' && p) { const n = p.county.filter((c) => c === a.counties.fips[F[0].i]).length; return wrap(<><b>{nameOf(F[0])}</b> has {n} cities and towns with 2,500+ residents in the atlas.</>, [`ZIP codes in ${nameOf(F[0])}`]); }
    const st = F.length ? stOf(F[0]) : null;
    const nCity = p ? p.geoid.filter((g) => !st || g.startsWith(st)).length : 10216;
    const nC = st ? a.stateOf.filter((x) => x === st).length : a.n;
    return wrap(<>{st ? <b>{a.states[st].name}</b> : 'The United States'} has <b>{nC.toLocaleString()}</b> counties or county-equivalents and <b>{nCity.toLocaleString()}</b> cities and towns with 2,500+ residents.</>, st ? [`Largest cities in ${a.states[st].name}`, `Where is ${a.states[st].name}?`] : ['Largest cities in Texas']);
  }

  // a single ZIP code
  if (zip) {
    const [J, Z] = await Promise.all([loadJax(), loadZips()]);
    const jz = J?.zips.find((x) => x.zip === zip), z = Z?.[zip];
    if (z || jz) {
      const pl = (z?.[4] || []).map((g) => p?.index[g]).filter((i): i is number => i !== undefined);
      const ci = z?.[3] ? a.index[z[3]] : undefined;
      const f: Found | null = pl.length ? { t: 'p', i: pl[0], alts: [] } : ci !== undefined ? { t: 'c', i: ci, alts: [] } : null;
      return wrap(<><b>ZIP {zip}</b> is in {pl.length ? pl.slice(0, 4).map((i, k) => <span key={i}>{k ? ', ' : ''}<Link to={`/city/${p!.geoid[i]}`}>{placeLabel(p!, i, abbr)}</Link></span>) : jz ? `${jz.city}, FL` : 'an area outside any city'}{ci !== undefined && <> ({countyLabel(a, ci)})</>}{z && <>, centered at {fmtLL(z[0], z[1])} and covering {z[2]} sq mi of land</>}.
        {jz && <div className="ask-jax"><b>Duval County Property Appraiser data</b>{rows([['Parcels', jz.n.toLocaleString()], ['Single-family homes', jz.sf_n.toLocaleString()], ['Median single-family just value', usd(jz.sf_med)], ['Median sale price, 2024–26', usd(jz.sale_med), `${jz.sale_n.toLocaleString()} sales`], ['Homestead share', jz.homestead != null ? jz.homestead + '%' : '—']])}<Link className="ask-link" to="/jacksonville">Open the Jacksonville property explorer →</Link></div>}
        {f && <LocMap a={a} topo={topo} p={p} f={f} />}</>, f ? [`ZIP codes in ${nameOf(f)}`, `Tell me about ${nameOf(f)}`] : []);
    }
    return wrap(<>I couldn't find ZIP {zip}. It may be a PO-box-only or business ZIP, which the Census doesn't map.</>);
  }

  // all ZIP codes in a place
  if (zipQ && F.length) {
    const f = asCity(F[0]);
    const [Z, J] = await Promise.all([loadZips(), isJax(f) && f.t !== 's' ? loadJax() : Promise.resolve(null)]);
    if (Z) {
      const keys = Object.keys(Z);
      const list = f.t === 'p' ? keys.filter((z) => Z[z][4].includes(p!.geoid[f.i])) : f.t === 'c' ? keys.filter((z) => Z[z][3] === a.counties.fips[f.i]) : keys.filter((z) => Z[z][3]?.startsWith(a.stateList[f.i]));
      const jx = J ? [...J.zips].filter((x) => x.sf_med != null && x.sf_n >= 200).sort((x, y) => y.sf_med! - x.sf_med!) : [];
      const zl = (xs: JaxZip[]) => xs.map((x) => `${x.zip} ${x.city} (${usd(x.sf_med)})`).join(', ');
      return wrap(<><b>{nameOf(f)}</b> has <b>{list.length.toLocaleString()} ZIP codes</b>{f.t === 'p' ? ' that overlap the city' : ''}{f.t === 's' ? <>. That's too many to list here; ask about a city or county.</> : ':'}
        {f.t !== 's' && <div className="ask-zips">{list.slice(0, 120).map((z) => <span key={z}>{z}</span>)}{list.length > 120 && <span>+{list.length - 120} more</span>}</div>}
        {J && <div className="ask-jax"><b>The Duval County Property Appraiser covers {J.zips.length} ZIP codes.</b> Highest median home value: {zl(jx.slice(0, 3))}. Lowest: {zl(jx.slice(-3).reverse())}. <Link className="ask-link" to="/jacksonville">See every ZIP in the property explorer →</Link></div>}
        <div className="ask-sub">Source: Census 2020 ZIP Code Tabulation Areas. PO-box-only ZIPs aren't mapped.</div></>, list.slice(0, 3).map((z) => `ZIP ${z}`));
    }
  }

  // "New York", "Washington": both a big city and a state
  if (F.length === 1 && F[0].t === 's' && F[0].city != null && p && (whereQ || (!topic && !SUP.test(s))) && !/\b(grade|report card|score)\b/.test(s)) {
    const c = F[0].city, st = a.stateList[F[0].i], S = a.states[st], cf: Found = { t: 'p', i: c, alts: [] }, ci = cntOf(cf), cap = capitalOf(st), pop = p.values.population[c];
    return wrap(<>"{S.name}" can mean two places:
      <p className="ask-p"><b>{placeLabel(p, c, abbr)}</b>, the city, is {p.geoid[c] === '3651000' ? <>spread across five counties (its five boroughs), in {S.name} State,</> : p.geoid[c].slice(0, 2) !== st ? <>a separate place, the District of Columbia, not part of {S.name} State. It sits</> : <>in {ci >= 0 ? <Link to={`/county/${a.counties.fips[ci]}`}>{countyLabel(a, ci).split(',')[0]}</Link> : 'its county'}, {S.name} State,</>} at {fmtLL(p.lat[c], p.lon[c])}.{pop != null && <> It has {pop.toLocaleString()} people, #{rankIn(p.values.population, pop)} of US cities.</>}</p>
      <p className="ask-p"><b>{S.name} State</b> is in the {S.region} region, with {a.stateOf.filter((x) => x === st).length} counties and {fmt(a.metricByKey.population, S.values.population)} people.{cap >= 0 && <> Its capital is {placeLabel(p, cap, abbr).split(',')[0]}.</>}</p>
      <LocMap a={a} topo={topo} p={p} f={cf} />
      <Link className="ask-link" to={`/city/${p.geoid[c]}`}>City profile →</Link> · <Link className="ask-link" to={`/state/${st}`}>State profile →</Link></>, [`Tell me about ${placeLabel(p, c, abbr)}`, `ZIP codes in ${placeLabel(p, c, abbr)}`, `Report card for ${S.name}`]);
  }

  // nearby cities
  if (/\b(near|nearby|close to|closest|around|next to|neighbou?ring|surrounding|close by)\b/.test(s) && F.length === 1 && p && !topic) {
    const f = asCity(F[0]), o = llOf(f);
    if (o) {
      const l = p.geoid.map((_, i) => i).filter((i) => (p.values.population[i] ?? 0) >= 10000 && !(f.t === 'p' && i === f.i)).map((i) => [i, miles(o[0], o[1], p.lat[i], p.lon[i])] as [number, number]).sort((x, y) => x[1] - y[1]).slice(0, 8);
      return wrap(<><b>Cities near {nameOf(f)}</b> <small className="ask-sub">10K+ residents, straight-line distance</small><ol className="ask-list">{l.map(([i, d]) => <li key={i}><Link to={`/city/${p.geoid[i]}`}>{placeLabel(p, i, abbr)}</Link> <span>{Math.round(d)} mi</span></li>)}</ol></>, l.slice(0, 2).map(([i]) => `${nameOf(f)} vs ${placeLabel(p, i, abbr)}`));
    }
  }

  // are homes overpriced?
  const OPIN = /\b(overrated|over rated|overpriced|over priced|overvalued|undervalued|bubble|worth (it|buying)|good time to buy|good investment|too expensive|fair(ly)? priced|reasonable|affordable|expensive|cheap|drop|fall|crash|going (up|down)|buy or rent|rent or buy|should i buy)\b/;
  if (F.length && p && OPIN.test(s) && (topic?.label === 'housing' || topic?.label === 'rent' || /\b(price|prices|home|homes|house|houses|housing|real estate|market|buy|rent)\b/.test(s)) && !(SUP.test(s) && F.every((f) => f.t === 's'))) {
    const f = asCity(F[0]);
    const hv = p.values.home_value, inc = p.values.income, rent = p.values.rent;
    const med = (l: number[], fn: (i: number) => number | null) => { const v = l.map(fn).filter((x): x is number => x != null && Number.isFinite(x)).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
    const pti = (i: number) => (hv[i] != null && inc[i] ? hv[i]! / inc[i]! : null);
    const ptr = (i: number) => (hv[i] != null && rent[i] ? hv[i]! / (rent[i]! * 12) : null);
    const pick = (st?: string, cf?: string, min = 10000) => p.geoid.map((_, i) => i).filter((i) => (p.values.population[i] ?? 0) >= min && (!st || p.geoid[i].startsWith(st)) && (!cf || p.county[i] === cf));
    const st = stOf(f), us = pick(), stl = pick(st);
    const mine = f.t === 'p' ? [f.i] : pick(f.t === 's' ? st : undefined, f.t === 'c' ? a.counties.fips[f.i] : undefined, 2500);
    const who = f.t === 'p' ? nameOf(f) : `the typical city in ${nameOf(f)}`;
    const mP = med(mine, pti), mR = med(mine, ptr), uP = med(us, pti)!, uR = med(us, ptr)!, sP = med(stl, pti);
    if (mP != null) {
      const rel = mP / uP, pctl = Math.round(100 * us.filter((i) => (pti(i) ?? Infinity) < mP).length / us.length);
      const verdict = rel >= 1.3 ? 'Yes, by the numbers homes look expensive for local incomes.' : rel >= 1.1 ? 'Somewhat. Homes cost a bit more relative to incomes than in the typical US city.' : rel > 0.9 ? 'Not really. Prices are about in line with local incomes, close to the US norm.' : 'No. Homes look like good value for local incomes compared with most US cities.';
      let pulse: ReactNode = null;
      if (isJax(F[0]) && F[0].t !== 's') {
        const M = await loadJaxMonth(); const d = M?.['Single-family'];
        if (d) {
          const ms = Object.keys(d).sort().slice(0, -2);
          const roll = ms.map((_, i) => { const xs = ms.slice(Math.max(0, i - 2), i + 1).map((m) => d[m][1]).filter((v) => v != null); return xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : 0; });
          const r0 = roll[roll.length - 1], r1 = roll[roll.length - 13], pk = Math.max(...roll), yoy = r1 ? (100 * (r0 - r1)) / r1 : 0;
          pulse = <div className="ask-jax"><b>Jacksonville market trend (Duval Property Appraiser sales)</b> The single-family median sale price is {usd(Math.round(r0))} (3-month average), {yoy >= 0 ? 'up' : 'down'} {Math.abs(yoy).toFixed(1)}% from a year earlier and {Math.round((100 * (pk - r0)) / pk)}% below its {usd(Math.round(pk))} peak since 2015. {yoy < 0 ? 'Prices are cooling, not running hot.' : 'Prices are still rising.'} <Link className="ask-link" to="/jacksonville">Open the market pulse →</Link></div>;
        }
      }
      return wrap(<><b>Are homes overpriced in {nameOf(f)}?</b><p className="ask-p">{verdict}</p>
        {rows([['Median home value', f.t === 'p' ? fmt(pm('home_value') as any, hv[f.i], { compact: true }) : usd(med(mine, (i) => hv[i]))], ['Median household income', f.t === 'p' ? fmt(pm('income') as any, inc[f.i], { compact: true }) : usd(med(mine, (i) => inc[i]))], ['Price-to-income ratio', `${mP.toFixed(1)}×`, `US cities ${uP.toFixed(1)}× · ${a.states[st].name} ${sP?.toFixed(1)}× · pricier than ${pctl}% of US cities`], ['Price-to-rent ratio', mR != null ? `${mR.toFixed(1)} yrs` : '—', `years of rent to equal the price · US ${uR.toFixed(1)}`]])}
        {mR != null && <p className="ask-p">{mR > uR * 1.15 ? 'Renting is relatively cheap here compared with buying.' : mR < uR * 0.85 ? 'Buying is relatively cheap here compared with renting.' : 'Renting and buying are priced about as they are nationally.'}</p>}
        {pulse}
        <div className="ask-sub">Based on Census ACS 2019–2023 medians for cities of 10K+. A data comparison, not financial advice.</div></>, [`Rent in ${nameOf(f)}`, `Is ${nameOf(f)} a good place to live?`]);
    }
  }

  // pros and cons
  const LIVEQ = /\b(good place|good to live|nice place|place to live|worth (moving|living)|pros|cons|strengths?|weakness(es)?|like living|should i (move|live)|good (city|town|county|state)|nice (city|town)|bad (city|place)|quality of life|livable|liveable|good for (families|retirees|retirement|young|students)|known for|best things|worst things|safe to live|is it (good|nice|bad|safe))\b/;
  if (F.length && LIVEQ.test(s) && !cmpWord) {
    const f = asCity(F[0]);
    type It = { label: string; gp: number; v: string };
    const its: It[] = [];
    if (f.t === 'p' && p) {
      for (const m of p.metrics) { if (m.higherIsBetter == null) continue; const v = p.values[m.key][f.i]; if (v == null) continue; its.push({ label: m.label, gp: placeGoodPct(p, m.key, v), v: fmt(m as any, v, { compact: true }) }); }
      const ci = cntOf(f);
      if (ci >= 0) for (const k of ['crash_deaths', 'homicides', 'pm25', 'life_expectancy', 'hazard_risk', 'job_growth']) { const m = cm(k), v = a.counties.values[k]?.[ci]; if (m && v != null) its.push({ label: `${m.label} (county)`, gp: goodPct(a, k, v), v: fmt(m, v, { compact: true }) }); }
    } else if (f.t === 'c') {
      for (const m of a.metrics) { if (m.higherIsBetter == null) continue; const v = a.counties.values[m.key][f.i]; if (v == null) continue; its.push({ label: m.label, gp: goodPct(a, m.key, v), v: fmt(m, v, { compact: true }) }); }
    } else {
      const st = a.stateList[f.i];
      for (const m of a.metrics) { if (m.higherIsBetter == null) continue; const v = a.states[st].values[m.key]; if (v == null) continue; const all = a.stateList.map((x) => a.states[x].values[m.key]).filter((x): x is number => x != null); const below = all.filter((x) => (m.higherIsBetter ? x < v : x > v)).length; its.push({ label: m.label, gp: (100 * below) / Math.max(1, all.length - 1), v: fmt(m, v, { compact: true }) }); }
    }
    if (its.length) {
      its.sort((x, y) => y.gp - x.gp);
      const avg = its.reduce((t, x) => t + x.gp, 0) / its.length;
      const tone = avg >= 60 ? 'scores well overall' : avg >= 45 ? 'is about average overall' : 'trails most places overall';
      const peer = f.t === 'p' ? 'US cities' : f.t === 'c' ? 'US counties' : 'states';
      const li = (x: It) => <li key={x.label}>{x.label} <span>{x.v} · better than {Math.round(x.gp)}%</span></li>;
      return wrap(<><b>Is {nameOf(f)} a good place to live?</b><p className="ask-p">On the {its.length} measures where better is clear, {nameOf(f)} {tone}: it does better than {Math.round(avg)}% of {peer} on average. It depends on what matters to you:</p>
        <div className="ask-sub">Strengths</div><ol className="ask-list ask-good">{its.slice(0, 4).map(li)}</ol>
        <div className="ask-sub">Weak spots</div><ol className="ask-list ask-bad">{its.slice(-4).reverse().map(li)}</ol>
        <Link className="ask-link" to="/match">Rank places by what matters to you →</Link></>, [`House cost in ${nameOf(f)}`, `Where is ${nameOf(f)}?`, `Cities near ${nameOf(f)}`]);
    }
  }

  if (!F.length && /where should i live|best place(s)? (to|for me to) live|move to|find (me )?a place|where to live/.test(s)) return wrap(<>Try the matchmaker: rate what matters to you and it ranks 10,216 cities. <Link className="ask-link" to="/match">Open Find your place →</Link></>);
  if (/\b(cost of living|moving|relocat|salary (in|to))\b/.test(s) && F.filter((f) => f.t === 'p').length >= 2) return wrap(<>The Moving calculator shows the salary you'd need to keep the same standard of living. <Link className="ask-link" to="/moving">Open the Moving calculator →</Link></>);

  // compare
  if (F.length >= 2 && (cmpWord || /\b(and|or|with)\b/.test(s))) {
    let [x, y] = F;
    if (x.t !== y.t) {
      const toC = (f: Found): Found | null => (f.t === 'c' ? f : f.t === 'p' && cntOf(f) >= 0 ? { t: 'c', i: cntOf(f), alts: [] } : null);
      const toS = (f: Found): Found => ({ t: 's', i: a.stateList.indexOf(stOf(f)), alts: [] });
      if (x.t === 's' || y.t === 's') { x = toS(x); y = toS(y); } else { const cx = toC(x), cy = toC(y); if (cx && cy) { x = cx; y = cy; } }
    }
    if (x.t === y.t && !(x.t === y.t && x.i === y.i)) {
      const ra = refOf(a, p, x), rb = refOf(a, p, y);
      const A = parseRef(ra, a, p)!, B = parseRef(rb, a, p)!;
      const ms = levelMetrics(A.level, a, p); const mk = Object.fromEntries(ms.map((m) => [m.key, m]));
      let wa = 0, wb = 0;
      headlineKeys(A.level, a, p).forEach((k) => { const va = areaValue(A, k, a, p), vb = areaValue(B, k, a, p); const m = mk[k]; if (va === null || vb === null || va === vb || !m || m.higherIsBetter === null) return; if ((va > vb) === m.higherIsBetter) wa++; else wb++; });
      const tk = topic ? (A.level === 'city' ? topic.city : topic.county).filter((k) => mk[k]) : [];
      const show = tk.length ? tk.slice(0, 4) : (A.level === 'city' ? ['population', 'income', 'home_value', 'rent', 'unemployment', 'bachelors'] : ['population', 'income', 'unemployment', 'life_expectancy', 'crash_deaths', 'pm25']).filter((k) => mk[k]);
      return wrap(<div>
        <b>{A.name}</b> vs <b>{B.name}</b>: {wa === wb ? `dead even, ${wa}–${wb}` : `${wa > wb ? A.name : B.name} wins ${Math.max(wa, wb)}–${Math.min(wa, wb)}`} on factors where better is clear.
        <table className="ask-table"><thead><tr><td></td><td>{A.name.split(',')[0]}</td><td>{B.name.split(',')[0]}</td></tr></thead><tbody>{show.map((k) => <tr key={k}><td>{mk[k].label}</td><td>{fmt(mk[k] as any, areaValue(A, k, a, p), { compact: true })}</td><td>{fmt(mk[k] as any, areaValue(B, k, a, p), { compact: true })}</td></tr>)}</tbody></table>
        <Link className="ask-link" to={`/compare?lv=${A.level}&a=${ra}&b=${rb}`}>Open the full head-to-head →</Link>
      </div>, [`Where is ${nameOf(x)}?`, `Where is ${nameOf(y)}?`]);
    }
  }
  if (cmpWord && F.length < 2 && /\b(vs|versus|compare)\b/.test(s)) return wrap(<>I could only find {F.length ? <b>{nameOf(F[0])}</b> : 'no places'} in that. Try "Austin vs Denver", "Cook County vs Harris County" or "Ohio vs Michigan".</>);

  // grades
  if (/\b(grade|grades|report card|graded|score)\b/.test(s)) {
    const st = F.length ? stOf(F[0]) : null;
    if (st) { const g = stateGrades(a).grades[st]; return wrap(<><b>{a.states[st].name}</b> earns an overall <b>{letter(g.overall)}</b>, ranking #{g.rank} of 51 on the atlas's state report card. <Link className="ask-link" to={`/state/${st}`}>See its report card →</Link></>, [`Where is ${a.states[st].name}?`]); }
    return wrap(<>Every state has a letter grade. <Link className="ask-link" to="/report-card">Open the state report card →</Link></>);
  }

  const where = /\b(where|located|location|locate|map|which state|what state|which county|what county|find)\b/.test(s);
  const sup = SUP.test(s);
  const scope = F.find((f) => f.t === 's') || null;

  // where is X
  if (F.length && where && !(sup && topic)) {
    const f = F[0], st = stOf(f), S = a.states[st];
    const altChips = f.alts.slice(0, 4).map((x) => `Where is ${f.t === 'p' ? placeLabel(p!, x, abbr) : countyLabel(a, x)}?`);
    if (f.t === 'p') {
      const ci = cntOf(f), pop = p!.values.population[f.i];
      return wrap(<><b>{nameOf(f)}</b> is a city {p!.geoid[f.i] === '3651000' ? 'spread across five counties (its five boroughs)' : <>in {ci >= 0 ? <Link to={`/county/${a.counties.fips[ci]}`}>{countyLabel(a, ci).split(',')[0]}</Link> : 'its county'}</>}, <Link to={`/state/${st}`}>{S.name}</Link>, in the {S.region} region of the United States, at {fmtLL(p!.lat[f.i], p!.lon[f.i])}.
        {pop != null && <> About {pop.toLocaleString()} people live there, #{rankIn(p!.values.population, pop)} of {p!.n.toLocaleString()} US cities by population.</>}
        <LocMap a={a} topo={topo} p={p} f={f} />
        <Link className="ask-link" to={linkOf(f)}>Open the city profile →</Link>{isJax(f) && <> · <Link className="ask-link" to="/jacksonville">Property explorer →</Link></>}
        {f.alts.length > 0 && <div className="ask-sub">Other places called {nameOf(f).split(',')[0]}: {f.alts.length}. Tap one below.</div>}</>, [...altChips, `House cost in ${nameOf(f)}`]);
    }
    if (f.t === 'c') {
      const big = p ? p.geoid.map((_, i) => i).filter((i) => p.county[i] === a.counties.fips[f.i]).sort((x, y) => (p.values.population[y] ?? 0) - (p.values.population[x] ?? 0)) : [];
      const lat = a.counties.lat[f.i], lon = a.counties.lon[f.i];
      return wrap(<><b>{nameOf(f)}</b> is in <Link to={`/state/${st}`}>{S.name}</Link> ({S.region} region){lat != null && lon != null && <>, centered at {fmtLL(lat, lon)}</>}. It has {fmt(cm('population'), a.counties.values.population[f.i])} people over {fmt(cm('land_area'), a.counties.values.land_area?.[f.i], { unit: true })}.
        {big.length > 0 && <> Its largest city is <Link to={`/city/${p!.geoid[big[0]]}`}>{placeLabel(p!, big[0], abbr).split(',')[0]}</Link>{big.length > 1 && <> ({big.length} cities and towns of 2,500+ in all)</>}.</>}
        <LocMap a={a} topo={topo} p={p} f={f} />
        <Link className="ask-link" to={linkOf(f)}>Open the county profile →</Link>{isJax(f) && <> · <Link className="ask-link" to="/jacksonville">Property explorer →</Link></>}</>, altChips);
    }
    const nC = a.stateOf.filter((x) => x === st).length;
    const big = p ? p.geoid.map((_, i) => i).filter((i) => p.geoid[i].startsWith(st)).sort((x, y) => (p.values.population[y] ?? 0) - (p.values.population[x] ?? 0)).slice(0, 3) : [];
    return wrap(<><b>{S.name}</b> ({S.abbr}) is in the {S.region} region of the United States. It has {nC} counties and {fmt(cm('population'), S.values.population)} people{big.length > 0 && <>; its largest cities are {big.map((i, k) => <span key={i}>{k ? ', ' : ''}<Link to={`/city/${p!.geoid[i]}`}>{placeLabel(p!, i, abbr).split(',')[0]}</Link></span>)}</>}.
      <LocMap a={a} topo={topo} p={p} f={f} /><Link className="ask-link" to={linkOf(f)}>Open the state profile →</Link></>, [`Report card for ${S.name}`]);
  }

  // rankings
  const topicOnly = topic && !F.some((f) => f.t !== 's');
  if (topicOnly && (sup || !F.length || /\b(cities|counties|states|towns)\b/.test(s))) {
    let lvl: 'city' | 'county' | 'state' = /\b(cities|city|towns|town|places)\b/.test(s) ? 'city' : /\bstates\b/.test(s) && !scope ? 'state' : 'county';
    if (lvl === 'city' && !topic.city.some((k) => pm(k))) lvl = 'county';
    if (lvl !== 'city' && !topic.county.length && topic.city.length) lvl = 'city';
    const key = lvl === 'city' ? topic.city.find((k) => pm(k))! : topic.county[0];
    const m: any = lvl === 'city' ? pm(key) : cm(key);
    if (m) {
      let dir: 'asc' | 'desc' = LOWQ.test(s) ? 'asc' : 'desc';
      if (/\bbest\b/.test(s) && m.higherIsBetter === false) dir = 'asc';
      if (/\bworst\b/.test(s) && m.higherIsBetter === true) dir = 'asc';
      if (/\bsafest\b/.test(s)) dir = m.higherIsBetter === false ? 'asc' : 'desc';
      const st = scope ? a.stateList[scope.i] : null;
      const inSt = st ? ` in ${a.states[st].name}` : '';
      const title = `${dir === 'desc' ? 'Highest' : 'Lowest'} ${m.label.toLowerCase()}`;
      const flipQ = `${dir === 'desc' ? 'Lowest' : 'Highest'} ${topic.label} ${lvl === 'city' ? 'cities' : lvl === 'state' ? 'states' : 'counties'}${inSt}`;
      if (lvl === 'state') {
        const l = a.stateList.filter((x) => a.states[x].values[key] != null).sort((x, y) => (dir === 'desc' ? 1 : -1) * (a.states[y].values[key]! - a.states[x].values[key]!)).slice(0, 5);
        return wrap(<><b>{title} by state:</b><ol className="ask-list">{l.map((x) => <li key={x}><Link to={`/state/${x}`}>{a.states[x].name}</Link> <span>{fmt(m, a.states[x].values[key], { compact: true })}</span></li>)}</ol><Link className="ask-link" to={`/explore/${key}`}>Open the {m.label.toLowerCase()} map →</Link></>, [flipQ]);
      }
      if (lvl === 'city' && p) {
        let min = 50000;
        const pick = () => p.geoid.map((_, i) => i).filter((i) => (!st || p.geoid[i].startsWith(st)) && (p.values.population[i] ?? 0) >= min && p.values[key][i] != null);
        let l = pick(); if (l.length < 5) { min = 10000; l = pick(); }
        l = l.sort((x, y) => (dir === 'desc' ? 1 : -1) * (p.values[key][y]! - p.values[key][x]!)).slice(0, 5);
        return wrap(<><b>{title}{inSt}</b> <small className="ask-sub">cities with {min / 1000}K+ residents</small><ol className="ask-list">{l.map((i) => <li key={i}><Link to={`/city/${p.geoid[i]}`}>{placeLabel(p, i, abbr)}</Link> <span>{fmt(m, p.values[key][i], { compact: true })}</span></li>)}</ol><Link className="ask-link" to="/rankings">Open full rankings →</Link></>, [flipQ, l[0] != null ? `Where is ${placeLabel(p, l[0], abbr)}?` : ''].filter(Boolean));
      }
      const all = a.counties.fips.map((_, i) => i).filter((i) => !st || a.stateOf[i] === st);
      const t = topCounties(a, key, all, 5, dir);
      return wrap(<><b>{title}{inSt}</b> <small className="ask-sub">by county</small><ol className="ask-list">{t.idx.map((i, k) => <li key={i}><Link to={`/county/${a.counties.fips[i]}`}>{countyLabel(a, i)}</Link> <span>{fmt(m, t.values[k], { compact: true })}</span></li>)}</ol><Link className="ask-link" to={`/explore/${key}${st ? `?st=${st}` : ''}`}>Open the full {m.label.toLowerCase()} dashboard →</Link></>, [flipQ, ...(topic.city.some((k) => pm(k)) ? [`${dir === 'desc' ? 'Highest' : 'Lowest'} ${topic.label} cities${inSt}`] : [])]);
    }
  }

  // a single place, maybe with a topic
  if (F.length) {
    const f = F[0];
    const name = nameOf(f);
    const jaxBits = async () => {
      if (!isJax(f) || !topic || !['housing', 'rent'].includes(topic.label)) return null;
      const J = await loadJax(); const g = J?.groups['Single-family']; if (!J || !g) return null;
      return <div className="ask-jax"><b>Duval County Property Appraiser data</b>{rows([['Single-family homes', g.n.toLocaleString()], ['Median just (market) value', usd(g.med)], ['Median sale price, 2024–26', usd(g.sale_med), `${g.sale_n.toLocaleString()} sales`]])}<Link className="ask-link" to="/jacksonville">Open the Jacksonville property explorer →</Link></div>;
    };
    if (f.t === 'p') {
      const ci = cntOf(f);
      const rival = p!.geoid.map((_, i) => i).filter((i) => i !== f.i && p!.geoid[i].startsWith(stOf(f))).sort((x, y) => (p!.values.population[y] ?? 0) - (p!.values.population[x] ?? 0))[0] ?? -1;
      const cityK = topic ? topic.city.filter((k) => pm(k)) : ['population', 'income', 'home_value', 'rent', 'unemployment', 'poverty', 'bachelors', 'median_age'].filter((k) => pm(k));
      const cntK = topic ? topic.county.filter((k) => cm(k)) : [];
      const cr = cityK.map((k): [string, ReactNode, string?] => { const v = p!.values[k][f.i]; return [pm(k)!.label, fmt(pm(k) as any, v, { compact: true }), v != null ? (placePct(p!, k, v) >= 99.5 ? 'top 1% of US cities' : `higher than ${Math.round(placePct(p!, k, v))}% of US cities`) : undefined]; });
      const kr = ci >= 0 ? cntK.slice(0, 3).map((k): [string, ReactNode, string?] => { const v = a.counties.values[k][ci]; const r = rankIn(a.counties.values[k], v); return [cm(k).label, fmt(cm(k), v, { compact: true }), r ? `#${r.toLocaleString()} of ${a.n.toLocaleString()} counties` : undefined]; }) : [];
      const jb = await jaxBits();
      return wrap(<>
        {topic ? <><b>{name}</b>: {topic.label}</> : <p className="ask-p"><b>{name}</b> is a city in {p!.geoid[f.i] === '3651000' ? 'five counties (boroughs), ' : ci >= 0 ? countyLabel(a, ci).split(',')[0] + ', ' : ''}{a.states[stOf(f)].name}{p!.values.population[f.i] != null && <>, home to {p!.values.population[f.i]!.toLocaleString()} people</>}.</p>}
        {cr.length > 0 && rows(cr)}
        {kr.length > 0 && <>{cr.length ? <div className="ask-sub">{countyLabel(a, ci)} (county data):</div> : <div className="ask-sub">This is tracked by county, so here is {countyLabel(a, ci)}:</div>}{rows(kr)}</>}
        {jb}
        {!topic && <LocMap a={a} topo={topo} p={p} f={f} />}
        <Link className="ask-link" to={linkOf(f)}>Open the full city profile →</Link>
      </>, topic ? [`Where is ${name}?`, `${name} jobs`, ...(rival >= 0 ? [`${name} vs ${placeLabel(p!, rival, abbr)}`] : [])] : [`House cost in ${name}`, `Where is ${name}?`, `Car accidents in ${name}`, ...f.alts.slice(0, 2).map((x) => placeLabel(p!, x, abbr))]);
    }
    const keys = topic ? topic.county.filter((k) => cm(k)) : ['population', 'income', 'unemployment', 'life_expectancy', 'crash_deaths', 'pm25', 'wildfire_risk', 'housing_cost_burden'].filter((k) => cm(k));
    if (f.t === 'c') {
      const r = keys.map((k): [string, ReactNode, string?] => { const v = a.counties.values[k][f.i]; const rk = rankIn(a.counties.values[k], v); return [cm(k).label, fmt(cm(k), v, { compact: true }), rk ? `#${rk.toLocaleString()} of ${a.n.toLocaleString()} counties · US ${fmt(cm(k), a.us[k], { compact: true })}` : undefined]; });
      const jb = await jaxBits();
      const noCity = topic && !topic.county.length;
      return wrap(<><b>{name}</b>{topic && <>: {topic.label}</>}{noCity ? <div>That one is tracked for cities, not counties. Try a city in {name.split(',')[0]}.</div> : rows(r)}{jb}{!topic && <LocMap a={a} topo={topo} p={p} f={f} />}<Link className="ask-link" to={linkOf(f)}>Open the full county profile →</Link></>, topic ? [`Where is ${name}?`] : [`Where is ${name}?`, `Housing in ${name}`, `Jobs in ${name}`]);
    }
    const st = a.stateList[f.i], S = a.states[st];
    const sk = topic ? [...topic.county].filter((k) => S.values[k] != null) : keys.filter((k) => S.values[k] != null);
    const r = sk.map((k): [string, ReactNode, string?] => { const v = S.values[k]; const rk = rankIn(a.stateList.map((x) => a.states[x].values[k]), v); return [cm(k).label, fmt(cm(k), v, { compact: true }), rk ? `#${rk} of 51 · US ${fmt(cm(k), a.us[k], { compact: true })}` : undefined]; });
    if (topic && !r.length && topic.city.some((k) => pm(k))) {
      const key = topic.city.find((k) => pm(k))!; const m = pm(key)!;
      const l = p!.geoid.map((_, i) => i).filter((i) => p!.geoid[i].startsWith(st) && (p!.values.population[i] ?? 0) >= 50000 && p!.values[key][i] != null).sort((x, y) => p!.values[key][y]! - p!.values[key][x]!);
      return wrap(<><b>{m.label} in {S.name}'s larger cities</b><ol className="ask-list">{l.slice(0, 5).map((i) => <li key={i}><Link to={`/city/${p!.geoid[i]}`}>{placeLabel(p!, i, abbr)}</Link> <span>{fmt(m as any, p!.values[key][i], { compact: true })}</span></li>)}</ol>{l.length > 5 && <div className="ask-sub">Lowest: {placeLabel(p!, l[l.length - 1], abbr)} at {fmt(m as any, p!.values[key][l[l.length - 1]], { compact: true })}</div>}</>, [`Cheapest cities in ${S.name}`]);
    }
    return wrap(<><b>{S.name}</b>{topic && <>: {topic.label}</>}{rows(r)}{!topic && <LocMap a={a} topo={topo} p={p} f={f} />}<Link className="ask-link" to={linkOf(f)}>Open the state profile →</Link></>, [`Report card for ${S.name}`, `Most car accidents in ${S.name}`]);
  }

  const pr = parse(a, raw);
  if (pr.metric) {
    const m = a.metricByKey[pr.metric];
    const all = a.counties.fips.map((_, i) => i).filter((i) => !pr.state || a.stateOf[i] === pr.state);
    const t = topCounties(a, pr.metric, all, 5, pr.dir);
    return wrap(<><b>{pr.dir === 'desc' ? 'Highest' : 'Lowest'} {m.label.toLowerCase()}{pr.state ? ` in ${a.states[pr.state].name}` : ''}:</b><ol className="ask-list">{t.idx.map((i, k) => <li key={i}><Link to={`/county/${a.counties.fips[i]}`}>{countyLabel(a, i)}</Link> <span>{fmt(m, t.values[k], { compact: true })}</span></li>)}</ol><Link className="ask-link" to={`/explore/${pr.metric}${pr.state ? `?st=${pr.state}` : ''}`}>Open the full {m.label.toLowerCase()} dashboard →</Link></>);
  }
  return wrap(<>I couldn't match a place or topic in "{raw}". I know every US state, all {a.n.toLocaleString()} counties and {p ? p.n.toLocaleString() : '10,216'} cities and towns, plus topics like home prices, rent, jobs, crashes, crime, pollution, disasters and health. Try one of these:</>, ['Where is Jacksonville?', 'Rent in Austin', 'Most car accidents in Texas', 'Safest counties in Florida']);
}

function PopTrend({ a, ci, st, label }: { a: Atlas; ci?: number; st?: string; label: string }) {
  const S = useSeries('population');
  if (!S) return null;
  const v = st ? S.states[st] : ci != null ? S.counties[ci] : null;
  if (!v) return null;
  const pts = S.years.map((y, k) => [y, v[k]] as [number, number | null]).filter((x) => x[1] != null) as [number, number][];
  if (pts.length < 5) return null;
  const f = pts[0], l = pts[pts.length - 1], ch = (100 * (l[1] - f[1])) / f[1];
  return <div className="ask-trend"><div className="ask-sub">Population of {label}, {f[0]}–{l[0]}: {fmtTS(S, f[1], true)} → <b>{fmtTS(S, l[1], true)}</b> ({ch >= 0 ? '+' : ''}{ch.toFixed(0)}%)</div>
    <Chart height={90} option={{ grid: { left: 4, right: 4, top: 6, bottom: 4 }, xAxis: { type: 'value', show: false, min: f[0], max: l[0] }, yAxis: { type: 'value', show: false, scale: true }, tooltip: { trigger: 'axis', valueFormatter: (x: any) => fmtTS(S, x, true) }, series: [{ type: 'line', data: pts, showSymbol: false, smooth: true, lineStyle: { width: 2, color: '#1a4480' }, areaStyle: { color: 'rgba(26,68,128,.15)' } }] }} /></div>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export function useChat(greeting: ReactNode, stepMs = 0) {
  const { atlas, topo } = useAtlas();
  const [msgs, setMsgs] = useState<Msg[]>(greeting ? [{ body: greeting, follow: EXAMPLES.slice(0, 3) }] : []);
  const [busy, setBusy] = useState(false);
  const ask = async (text: string) => {
    if (!text.trim()) return;
    setBusy(true);
    setMsgs((m) => [...m, { me: true, body: text }, { typing: true, body: null }]);
    const [p] = await Promise.all([loadPlaces().catch(() => null), sleep(300)]);
    let r: Reply;
    try { r = await answer(atlas, topo, p, text); } catch { r = { body: <>Sorry, something went wrong answering that. Try rephrasing it.</> }; }
    if (stepMs && r.trace) { setMsgs((m) => [...m.filter((x) => !x.typing), { typing: true, body: null, trace: r.trace }]); await sleep(stepMs * r.trace.length + 250); }
    setMsgs((m) => [...m.filter((x) => !x.typing), r]);
    setBusy(false);
  };
  return { msgs, ask, busy, reset: () => setMsgs([]) };
}

export function speak(el: HTMLElement | null) {
  if (!el || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(el.innerText.replace(/[→←]/g, '').replace(/\s+/g, ' ').slice(0, 1200));
  u.rate = 1.03; window.speechSynthesis.speak(u);
}

export default function AskAtlas() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const { msgs, ask: ask0 } = useChat(<>Hi! I'm the Atlas AI. Ask about any US city, county, state or ZIP: where it is, what homes cost, jobs, crashes, pollution, health, or how two places compare. Typos are fine.</>);
  const [places, setPlaces] = useState<Places | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) loadPlaces().then(setPlaces); }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, open]);
  const ask = (t: string) => { setQ(''); ask0(t); };
  if (loc.pathname.startsWith('/ask')) return null;
  return (
    <>
      <button className={`ask-fab ${open ? 'open' : ''}`} onClick={() => setOpen(!open)} aria-label="Ask the Atlas AI">{open ? '×' : <><span className="ask-dot" />Ask the Atlas AI</>}</button>
      {open && (
        <div className="ask-panel" role="dialog" aria-label="Ask the Atlas AI">
          <div className="ask-head"><b>✦ Atlas AI</b><small>Answers from 1.7M official data points · {places ? 'all places loaded' : 'loading cities…'} · <Link to="/ask" style={{ color: '#ffbe2e' }}>Full screen ↗</Link></small></div>
          <div className="ask-body">
            {msgs.map((m, k) => (
              <div key={k} className={`ask-msg ${m.me ? 'me' : ''}`}>
                {m.typing ? <span className="ask-typing"><i /><i /><i /></span> : m.body}
                {m.follow && m.follow.length > 0 && <div className="ask-follow">{m.follow.map((f) => <button key={f} onClick={() => ask(f)}>{f}</button>)}</div>}
              </div>
            ))}
            <div ref={end} />
          </div>
          <div className="ask-ex">{EXAMPLES.map((e) => <button key={e} onClick={() => ask(e)}>{e}</button>)}</div>
          <form className="ask-input" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything, e.g. where is Boise?" autoFocus />
            <button className="btn" type="submit">Ask</button>
          </form>
        </div>
      )}
    </>
  );
}
