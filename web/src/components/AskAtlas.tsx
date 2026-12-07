import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { countyLabel, useAtlas, type Atlas, type Val } from '../lib/data';
import { fmt } from '../lib/format';
import { loadPlaces, placeLabel, placePct, type Places } from '../lib/places';
import { areaValue, headlineKeys, levelMetrics, parseRef } from '../lib/areas';
import { letter, stateGrades } from '../lib/grades';
import { topCounties } from '../lib/charts';
import { cityTopoXY } from '../lib/project';
import { parse } from '../pages/AIInsights';
import MiniMap from './MiniMap';

interface Reply { body: ReactNode; follow?: string[] }
interface Msg extends Reply { me?: boolean; typing?: boolean }
interface Found { t: 'p' | 'c' | 's'; i: number; alts: number[] }
interface Topic { label: string; words: string[]; city: string[]; county: string[] }
interface JaxZip { zip: string; city: string; n: number; med: number; sf_n: number; sf_med: number | null; homestead: number | null; sale_med: number | null; sale_n: number }
interface Jax { parcels: number; zips: JaxZip[]; groups: Record<string, { n: number; med: number; sale_med: number; sale_n: number }> }

const EXAMPLES = ['Where is Jacksonville?', 'House cost in Jacksonville', 'Compare Austin and Denver', 'Florida vs Texas', 'Most car accidents in Texas', 'Cheapest cities in Florida', 'Report card for Ohio', 'Where should I live?'];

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
const STOP = new Set('a an the is are was were be of in on at for to from and or with by about tell me show give what whats which who how much many does do did can could would should i my it its this that there their than vs versus please info information data stats statistics like near around city town place places county counties state states us usa america american united'.split(' '));
const CMD = ['where', 'located', 'location', 'compare', 'versus', 'highest', 'lowest', 'most', 'least', 'fewest', 'best', 'worst', 'top', 'rank', 'ranking', 'rankings', 'report', 'card', 'grade', 'cities', 'counties', 'states', 'towns', 'smallest', 'greatest', 'better', 'worse', 'live'];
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
    if (st && nx !== 'city') { take(i, n); hits.push({ t: 's', i: a.stateList.indexOf(st), alts: [], at: i }); continue; }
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
  const wrap = (body: ReactNode, follow?: string[]): Reply => ({ body: <>{note}{body}</>, follow });
  const cm = (key: string) => a.metricByKey[key];
  const pm = (key: string) => p?.metricByKey[key];

  if (/^(hi|hello|hey|yo|hiya|good (morning|afternoon|evening))\b/.test(s) && !F.length) return wrap(<>Hi! Ask me about any US city, county or state: where it is, home prices, jobs, crashes, pollution, health, or how two places compare.</>, ['Where is Jacksonville?', 'Florida vs Texas']);
  if (/^(thanks|thank you|thx|ty)\b/.test(s)) return wrap(<>You're welcome! Anything else you'd like to look up?</>);
  if (/^(help|what can you do|how does this work)/.test(s)) return wrap(<>I understand questions like these:<ul className="ask-list"><li>"Where is Boise?" or just "Boise"</li><li>"House cost in Jacksonville" or "rent in Austin"</li><li>"Compare Austin and Denver"</li><li>"Most car accidents in Texas" or "cheapest cities in Ohio"</li><li>"Report card for Ohio"</li></ul>Spelling mistakes are fine.</>, EXAMPLES.slice(0, 4));
  if (/where should i live|best place(s)? (to|for me to) live|move to|find (me )?a place|where to live/.test(s)) return wrap(<>Try the matchmaker: rate what matters to you and it ranks 10,216 cities. <Link className="ask-link" to="/match">Open Find your place →</Link></>);
  if (/\b(cost of living|moving|relocat|salary (in|to))\b/.test(s) && F.filter((f) => f.t === 'p').length >= 2) return wrap(<>The Moving calculator shows the salary you'd need to keep the same standard of living. <Link className="ask-link" to="/moving">Open the Moving calculator →</Link></>);

  // ZIP code (Duval only)
  if (zip) {
    const J = await loadJax(); const z = J?.zips.find((x) => x.zip === zip);
    if (z) return wrap(<><b>ZIP {z.zip} ({z.city}, Duval County, FL)</b>{rows([['Parcels', z.n.toLocaleString()], ['Single-family homes', z.sf_n.toLocaleString()], ['Median single-family just value', usd(z.sf_med)], ['Median sale price, 2024–26', usd(z.sale_med), `${z.sale_n.toLocaleString()} sales`], ['Homestead share', z.homestead != null ? z.homestead + '%' : '—']])}<Link className="ask-link" to="/jacksonville">Open the Jacksonville property explorer →</Link></>, ['House cost in Jacksonville']);
    if (!F.length) return wrap(<>I have ZIP-level property data only for Duval County (Jacksonville), FL. Try a city or county name instead.</>);
  }

  // compare
  const cmpWord = /\b(vs|versus|compare|compared|comparison|against|difference|better)\b/.test(s);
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
      return wrap(<><b>{nameOf(f)}</b> is a city in {ci >= 0 ? <Link to={`/county/${a.counties.fips[ci]}`}>{countyLabel(a, ci).split(',')[0]}</Link> : 'its county'}, <Link to={`/state/${st}`}>{S.name}</Link>, in the {S.region} region of the United States, at {fmtLL(p!.lat[f.i], p!.lon[f.i])}.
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
        <b>{name}</b>{topic ? <>: {topic.label}</> : <> <small className="ask-sub">city in {ci >= 0 ? countyLabel(a, ci).split(',')[0] + ', ' : ''}{a.states[stOf(f)].name}</small></>}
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

export default function AskAtlas() {
  const { atlas, topo } = useAtlas();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([{ body: <>Hi! I'm the Atlas assistant. Ask about any US city, county or state: where it is, what homes cost, jobs, crashes, pollution, health, or how two places compare. Typos are fine.</>, follow: EXAMPLES.slice(0, 3) }]);
  const [places, setPlaces] = useState<Places | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) loadPlaces().then(setPlaces); }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, open]);
  const ask = async (text: string) => {
    if (!text.trim()) return;
    setQ('');
    setMsgs((m) => [...m, { me: true, body: text }, { typing: true, body: null }]);
    const [p] = await Promise.all([loadPlaces().catch(() => null), new Promise((r) => setTimeout(r, 350))]);
    let r: Reply;
    try { r = await answer(atlas, topo, p, text); } catch { r = { body: <>Sorry, something went wrong answering that. Try rephrasing it.</> }; }
    setMsgs((m) => [...m.filter((x) => !x.typing), r]);
  };
  return (
    <>
      <button className={`ask-fab ${open ? 'open' : ''}`} onClick={() => setOpen(!open)} aria-label="Ask the Atlas">{open ? '×' : <><span className="ask-dot" />Ask the Atlas</>}</button>
      {open && (
        <div className="ask-panel" role="dialog" aria-label="Ask the Atlas">
          <div className="ask-head"><b>Ask the Atlas</b><small>Answers from 1.7M official data points · {places ? 'all places loaded' : 'loading cities…'}</small></div>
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
