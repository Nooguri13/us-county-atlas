import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { countyLabel, useAtlas, type Atlas } from '../lib/data';
import { fmt } from '../lib/format';
import { placeLabel, placePct, usePlaces, type Places } from '../lib/places';
import { areaValue, headlineKeys, levelMetrics, parseRef } from '../lib/areas';
import { letter, stateGrades } from '../lib/grades';
import { topCounties } from '../lib/charts';
import { parse } from '../pages/AIInsights';

interface Msg { me?: boolean; body: ReactNode }
const EXAMPLES = ['Compare Austin and Denver', 'Florida vs Texas', 'Most car accidents in Texas', 'Median home value in Boston', 'Report card for Ohio', 'Where should I live?'];

function resolve(a: Atlas, p: Places | null, raw: string): string | null {
  const name = raw.trim().replace(/[?.!]+$/, '').replace(/^(the|city of)\s+/i, '');
  const lower = name.toLowerCase();
  const st = a.stateList.find((s) => a.states[s].name.toLowerCase() === lower || a.states[s].abbr.toLowerCase() === lower);
  if (st) return `s:${st}`;
  const abbrM = name.match(/,\s*([A-Za-z]{2})$/);
  const stF = abbrM ? a.stateByAbbr[abbrM[1].toUpperCase()] : null;
  const base = name.replace(/,\s*[A-Za-z]{2}$/, '').toLowerCase();
  if (/county|parish|borough/.test(lower)) {
    let best = -1;
    for (let i = 0; i < a.n; i++) if ((!stF || a.stateOf[i] === stF) && a.counties.name[i].toLowerCase().startsWith(base) && (best < 0 || (a.counties.values.population[i] ?? 0) > (a.counties.values.population[best] ?? 0))) best = i;
    if (best >= 0) return `c:${a.counties.fips[best]}`;
  }
  if (p) {
    let best = -1;
    for (let i = 0; i < p.n; i++) {
      if (stF && !p.geoid[i].startsWith(stF)) continue;
      const n = p.name[i].toLowerCase();
      if ((n === base || n.startsWith(base + ' ')) && (best < 0 || (p.values.population[i] ?? 0) > (p.values.population[best] ?? 0))) best = i;
    }
    if (best >= 0) return `p:${p.geoid[best]}`;
  }
  return null;
}

function answer(a: Atlas, p: Places | null, q: string): ReactNode {
  const s = q.toLowerCase().trim();
  const abbr = (x: string) => a.states[x]?.abbr || x;
  if (/where should i live|best place to live|move to|find (me )?a place/.test(s)) return <>Try the matchmaker: rate what matters to you and it ranks 10,216 cities. <Link className="ask-link" to="/match">Open Find your place →</Link></>;
  const cm = q.match(/^(?:compare\s+)?(.+?)\s+(?:vs\.?|versus|and|with|or)\s+(.+?)\??$/i);
  if (cm && (/compare|vs|versus/.test(s) || cm)) {
    let ra = resolve(a, p, cm[1]), rb = resolve(a, p, cm[2]);
    if (ra && rb && ra[0] !== rb[0]) { const ca = resolve(a, p, cm[1] + ' county'), cb = resolve(a, p, cm[2] + ' county'); if (ca?.startsWith('c') && cb?.startsWith('c')) { ra = ca; rb = cb; } }
    if (ra && rb && ra[0] === rb[0]) {
      const A = parseRef(ra, a, p)!, B = parseRef(rb, a, p)!;
      const ms = levelMetrics(A.level, a, p); const mk = Object.fromEntries(ms.map((m) => [m.key, m]));
      let wa = 0, wb = 0;
      headlineKeys(A.level, a, p).forEach((k) => { const va = areaValue(A, k, a, p), vb = areaValue(B, k, a, p); const m = mk[k]; if (va === null || vb === null || va === vb || !m || m.higherIsBetter === null) return; if ((va > vb) === m.higherIsBetter) wa++; else wb++; });
      const show = (A.level === 'city' ? ['income', 'home_value', 'bachelors'] : ['income', 'life_expectancy', 'unemployment']).filter((k) => mk[k]);
      return (<div>
        <b>{A.name}</b> vs <b>{B.name}</b>: {wa === wb ? `dead even, ${wa}–${wb}` : `${wa > wb ? A.name : B.name} wins ${Math.max(wa, wb)}–${Math.min(wa, wb)}`} on factors where better is clear.
        <table className="ask-table"><tbody>{show.map((k) => <tr key={k}><td>{mk[k].label}</td><td>{fmt(mk[k] as any, areaValue(A, k, a, p), { compact: true })}</td><td>{fmt(mk[k] as any, areaValue(B, k, a, p), { compact: true })}</td></tr>)}</tbody></table>
        <Link className="ask-link" to={`/compare?lv=${A.level}&a=${ra}&b=${rb}`}>Open the full head-to-head →</Link>
      </div>);
    }
    if (/compare|vs|versus/.test(s)) return <>I couldn't find both places. Try full names like "Austin vs Denver", "Cook County vs Harris County" or "Ohio vs Michigan".</>;
  }
  if (/grade|report card|rank(ed|ing)? of/.test(s)) {
    const st = a.stateList.find((x) => s.includes(a.states[x].name.toLowerCase()));
    if (st) { const g = stateGrades(a).grades[st]; return <><b>{a.states[st].name}</b> earns an overall <b>{letter(g.overall)}</b>, ranking #{g.rank} of 51. <Link className="ask-link" to={`/state/${st}`}>See its report card →</Link></>; }
  }
  const inM = q.match(/\b(?:in|for|of)\s+([A-Z][\w .'-]+(?:,\s*[A-Z]{2})?)\??$/);
  if (inM && p) {
    const ref = resolve(a, p, inM[1]);
    if (ref?.startsWith('p:')) {
      let best: string | null = null, sc = 0;
      for (const m of p.metrics) { const w = m.label.toLowerCase().split(/[^a-z]+/).filter((x) => x.length > 3); const h = w.filter((x) => s.includes(x)).length / Math.max(1, w.length); if (h > sc) { sc = h; best = m.key; } }
      const i = p.index[ref.slice(2)];
      if (best && sc >= 0.5) { const m = p.metricByKey[best]; const v = p.values[best][i]; return <><b>{m.label}</b> in <b>{placeLabel(p, i, abbr)}</b>: {fmt(m as any, v, { unit: true })} ({Math.round(placePct(p, best, v))}th percentile of US cities). <Link className="ask-link" to={`/city/${ref.slice(2)}`}>Open city profile →</Link></>; }
      return <>Here's <Link className="ask-link" to={`/city/${ref.slice(2)}`}>{placeLabel(p, i, abbr)}</Link>, with 32 indicators.</>;
    }
  }
  const pr = parse(a, q);
  if (pr.metric) {
    const m = a.metricByKey[pr.metric];
    const all = a.counties.fips.map((_, i) => i).filter((i) => !pr.state || a.stateOf[i] === pr.state);
    if (pr.level === 'state') {
      const l = a.stateList.filter((x) => a.states[x].values[pr.metric!] != null).sort((x, y) => (pr.dir === 'desc' ? 1 : -1) * (a.states[y].values[pr.metric!]! - a.states[x].values[pr.metric!]!)).slice(0, 5);
      return <><b>{pr.dir === 'desc' ? 'Highest' : 'Lowest'} {m.label.toLowerCase()} by state:</b><ol className="ask-list">{l.map((x) => <li key={x}><Link to={`/state/${x}`}>{a.states[x].name}</Link> <span>{fmt(m, a.states[x].values[pr.metric!], { compact: true })}</span></li>)}</ol></>;
    }
    const t = topCounties(a, pr.metric, all, 5, pr.dir);
    return <><b>{pr.dir === 'desc' ? 'Highest' : 'Lowest'} {m.label.toLowerCase()}{pr.state ? ` in ${a.states[pr.state].name}` : ''}:</b><ol className="ask-list">{t.idx.map((i, k) => <li key={i}><Link to={`/county/${a.counties.fips[i]}`}>{countyLabel(a, i)}</Link> <span>{fmt(m, t.values[k], { compact: true })}</span></li>)}</ol><Link className="ask-link" to={`/explore/${pr.metric}${pr.state ? `?st=${pr.state}` : ''}`}>Open the full {m.label.toLowerCase()} dashboard →</Link></>;
  }
  return <>I can rank places on 88 factors, compare any two places, look up city stats and give state grades. Try one of the examples below.</>;
}

export default function AskAtlas() {
  const { atlas } = useAtlas();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([{ body: <>Hi! I'm the Atlas assistant. Ask me about any city, county or state, like <i>"compare Austin and Denver"</i> or <i>"most car accidents in Texas"</i>.</> }]);
  const places = usePlaces(open);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, open]);
  const ask = (text: string) => { if (!text.trim()) return; setMsgs((m) => [...m, { me: true, body: text }, { body: answer(atlas, places, text) }]); setQ(''); };
  return (
    <>
      <button className={`ask-fab ${open ? 'open' : ''}`} onClick={() => setOpen(!open)} aria-label="Ask the Atlas">{open ? '×' : <><span className="ask-dot" />Ask the Atlas</>}</button>
      {open && (
        <div className="ask-panel" role="dialog" aria-label="Ask the Atlas">
          <div className="ask-head"><b>Ask the Atlas</b><small>Answers come from 1.7M official data points · runs in your browser</small></div>
          <div className="ask-body">
            {msgs.map((m, k) => <div key={k} className={`ask-msg ${m.me ? 'me' : ''}`}>{m.body}</div>)}
            {!places && <div className="ask-msg muted small">Loading city data…</div>}
            <div ref={end} />
          </div>
          <div className="ask-ex">{EXAMPLES.map((e) => <button key={e} onClick={() => ask(e)}>{e}</button>)}</div>
          <form className="ask-input" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything about US places…" autoFocus />
            <button className="btn" type="submit">Ask</button>
          </form>
        </div>
      )}
    </>
  );
}
