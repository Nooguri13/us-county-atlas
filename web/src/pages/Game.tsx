import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { placeLabel, usePlaces } from '../lib/places';
import Panel, { PageHeader, Segmented } from '../components/Panel';
import MiniMap from '../components/MiniMap';

type Lv = 'county' | 'city';
const CK = ['population', 'income', 'unemployment', 'crash_deaths', 'wildfire_risk', 'pm25', 'life_expectancy', 'obesity', 'smoking', 'broadband', 'homicides', 'hazard_risk', 'avg_pay', 'uninsured', 'overdose'];
const PK = ['population', 'income', 'home_value', 'rent', 'bachelors', 'median_age', 'poverty', 'transit', 'wfh', 'obesity', 'uninsured', 'density'];

export default function Game() {
  const { atlas } = useAtlas();
  const [lv, setLv] = useState<Lv>('county');
  const places = usePlaces(lv === 'city');
  const [round, setRound] = useState(0);
  const [pick, setPick] = useState<0 | 1 | null>(null);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [best, setBest] = useState(() => Number(localStorage.getItem('hl-best') || 0));
  const q = useMemo(() => {
    const rnd = (n: number) => Math.floor(Math.random() * n);
    for (let t = 0; t < 200; t++) {
      if (lv === 'county') {
        const k = CK[rnd(CK.length)]; const v = atlas.counties.values[k];
        const pool = atlas.counties.fips.map((_, i) => i).filter((i) => (atlas.counties.values.population[i] ?? 0) >= 50000 && v[i] !== null);
        const a = pool[rnd(pool.length)], b = pool[rnd(pool.length)];
        if (a === b || v[a] === v[b]) continue;
        return { k, label: atlas.metricByKey[k].label, m: atlas.metricByKey[k] as any, names: [countyLabel(atlas, a), countyLabel(atlas, b)], vals: [v[a]!, v[b]!], links: [`/county/${atlas.counties.fips[a]}`, `/county/${atlas.counties.fips[b]}`], hl: [[a], [b]] };
      }
      if (!places) return null;
      const k = PK[rnd(PK.length)]; const v = places.values[k];
      const pool = places.geoid.map((_, i) => i).filter((i) => (places.values.population[i] ?? 0) >= 100000 && v[i] !== null);
      const a = pool[rnd(pool.length)], b = pool[rnd(pool.length)];
      if (a === b || v[a] === v[b]) continue;
      const ab = (s: string) => atlas.states[s]?.abbr || s;
      const ci = (i: number) => (places.county[i] ? [atlas.index[places.county[i]!]] : []);
      return { k, label: places.metricByKey[k].label, m: places.metricByKey[k] as any, names: [placeLabel(places, a, ab), placeLabel(places, b, ab)], vals: [v[a]!, v[b]!], links: [`/city/${places.geoid[a]}`, `/city/${places.geoid[b]}`], hl: [ci(a), ci(b)] };
    }
    return null;
  }, [round, lv, places, atlas]);
  useEffect(() => { setPick(null); }, [lv]);
  if (!q) return <div className="container section">Loading…</div>;
  const correct = q.vals[0] > q.vals[1] ? 0 : 1;
  const choose = (c: 0 | 1) => {
    if (pick !== null) return;
    setPick(c);
    const ok = c === correct;
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
    const ns = ok ? streak + 1 : 0; setStreak(ns);
    if (ns > best) { setBest(ns); localStorage.setItem('hl-best', String(ns)); }
  };
  const colors = (j: number) => atlas.counties.fips.map((_, i) => (q.hl[j].includes(i) ? (j ? '#3f9bff' : '#ff5a4f') : '#dde3ea'));
  return (
    <>
      <div className="dz-top"><PageHeader eyebrow="Play" title="Higher or Lower">Two places, one question. Pick the one with the higher value. Every answer comes from official data, and you'll learn something about America with each round.</PageHeader></div>
      <div className="container section">
        <div className="game-bar">
          <Segmented value={lv} onChange={(v) => { setLv(v); setRound((r) => r + 1); setStreak(0); }} options={[{ value: 'county', label: 'Counties (50K+)' }, { value: 'city', label: 'Cities (100K+)' }]} />
          <div className="game-stats"><div><b>{streak}</b><span>Streak</span></div><div><b>{best}</b><span>Best</span></div><div><b>{score.right}/{score.total}</b><span>Correct</span></div></div>
        </div>
        <h2 className="game-q">Which has the higher <span>{q.label.toLowerCase()}</span>?</h2>
        <div className="game-cards">
          {[0, 1].map((j) => (
            <button key={j} className={`game-card ${j ? 'b' : 'a'} ${pick !== null ? (j === correct ? 'win' : 'lose') : ''}`} onClick={() => choose(j as 0 | 1)}>
              <h3>{q.names[j]}</h3>
              <div className="game-map"><MiniMap colors={colors(j)} borderColor="#ffffff" /></div>
              <div className="game-val">{pick === null ? '?' : fmt(q.m, q.vals[j], { unit: true })}</div>
              {pick !== null && j === correct && <div className="game-badge">Higher ✓</div>}
            </button>
          ))}
          <div className="vs-badge">VS</div>
        </div>
        {pick !== null && (
          <div className="game-result">
            <b className={pick === correct ? 'ok' : 'no'}>{pick === correct ? (streak >= 3 ? `🔥 ${streak} in a row!` : 'Correct!') : 'Not quite!'}</b>
            <span>{q.names[correct]} has {fmt(q.m, q.vals[correct], { unit: true })} vs {fmt(q.m, q.vals[1 - correct], { unit: true })}.</span>
            <span><Link to={q.links[0]}>{q.names[0]}</Link> · <Link to={q.links[1]}>{q.names[1]}</Link> · <Link to={`/compare?lv=${lv}&a=${q.links[0].includes('city') ? 'p:' + q.links[0].split('/').pop() : 'c:' + q.links[0].split('/').pop()}&b=${q.links[1].includes('city') ? 'p:' + q.links[1].split('/').pop() : 'c:' + q.links[1].split('/').pop()}`}>Full head-to-head ⚔</Link></span>
            <button className="btn gold" onClick={() => { setPick(null); setRound((r) => r + 1); }} autoFocus>Next round →</button>
          </div>
        )}
        <Panel className="" title="How it works"><p className="muted" style={{ margin: 0 }}>Counties with 50,000+ residents and cities with 100,000+ residents are drawn at random, along with a random factor. Your best streak is saved in this browser.</p></Panel>
      </div>
    </>
  );
}
