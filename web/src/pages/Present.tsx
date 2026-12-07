import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { gradeColor, letter, stateGrades } from '../lib/grades';
import { hazColor, topThreat } from '../lib/hazards';
import { usePlaces, placeLabel } from '../lib/places';
import { useSeries } from '../lib/timeseries';
import MiniMap from '../components/MiniMap';
import CountUp from '../components/CountUp';

interface Slide { kicker: string; big: ReactNode; title: string; text: string; visual: ReactNode }
const DUR = 8000;

export default function Present() {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const places = usePlaces(true);
  const pop = useSeries('population');
  const [k, setK] = useState(0);
  const [paused, setPaused] = useState(false);
  const slides: Slide[] = useMemo(() => {
    const v = atlas.counties.values, P = v.population;
    const arg = (key: string, dir: 1 | -1, min = 0) => { let b = -1; v[key].forEach((x, i) => { if (x === null || (P[i] ?? 0) < min) return; if (b < 0 || dir * (x - v[key][b]!) > 0) b = i; }); return b; };
    const sortedPop = P.map((p, i) => ({ p: p ?? 0, i })).sort((a, b) => b.p - a.p);
    const total = sortedPop.reduce((t, x) => t + x.p, 0); let acc = 0, half = 0; for (const x of sortedPop) { acc += x.p; half++; if (acc >= total / 2) break; }
    const halfSet = new Set(sortedPop.slice(0, half).map((x) => x.i));
    const fire = arg('wildfire_risk', 1), leHi = arg('life_expectancy', 1), leLo = arg('life_expectancy', -1), incHi = arg('income', 1), incLo = arg('income', -1);
    const threat = topThreat(atlas); const tc: Record<string, number> = {}; threat.forEach((t) => t && (tc[t] = (tc[t] || 0) + 1)); const topT = Object.entries(tc).sort((a, b) => b[1] - a[1])[0];
    const g = stateGrades(atlas).grades; const topS = atlas.stateList.find((s) => g[s].rank === 1)!;
    const colorsOf = (f: (i: number) => string | null) => atlas.counties.fips.map((_, i) => f(i));
    const out: Slide[] = [
      { kicker: 'US County Atlas · by Sai Rithwik Nooguri', big: <CountUp to={atlas.n} />, title: 'Every county in America, measured', text: `${atlas.metrics.length} indicators for every county, 10,216 cities and 55 years of history: 1.7 million official data points in one interactive atlas.`, visual: <MiniMap metric="population" borderColor="#0b1d36" /> },
      { kicker: 'Population', big: <CountUp to={half} />, title: `Half of all Americans live in just ${half} counties`, text: `Out of ${atlas.n.toLocaleString()} counties, the ${half} largest (gold) hold 50% of the population.`, visual: <MiniMap colors={colorsOf((i) => (halfSet.has(i) ? '#ffbe2e' : '#2b4c7e'))} borderColor="#0b1d36" /> },
    ];
    if (pop?.us) { const a = pop.us[0]!, b = pop.us[pop.us.length - 1]!; out.push({ kicker: 'Growth since 1970', big: <>+<CountUp to={((b / a) - 1) * 100} format={(x) => x.toFixed(0) + '%'} /></>, title: `From ${(a / 1e6).toFixed(0)} million to ${(b / 1e6).toFixed(0)} million Americans`, text: `U.S. population grew ${(((b / a) - 1) * 100).toFixed(0)}% between ${pop.years[0]} and ${pop.years[pop.years.length - 1]}. Map: gold = county more than doubled, orange = grew 30%+, blue = grew less, red = shrank.`, visual: <MiniMap colors={colorsOf((i) => { const s = pop.counties[i]; if (!s || !s[0] || !s[s.length - 1]) return null; const r = s[s.length - 1]! / s[0]!; return r > 2 ? '#ffbe2e' : r > 1.3 ? '#e5a000' : r > 1 ? '#5b7fb0' : '#d83933'; })} borderColor="#0b1d36" /> }); }
    out.push(
      { kicker: 'Wildfire', big: fmt(atlas.metricByKey.wildfire_risk, v.wildfire_risk[fire]), title: `${countyLabel(atlas, fire)} faces the nation's highest wildfire risk`, text: 'FEMA wildfire risk score (national percentile). The West burns hottest: red marks the top quarter of counties.', visual: <MiniMap metric="wildfire_risk" scheme="reds" borderColor="#0b1d36" /> },
      { kicker: 'Natural disasters', big: <CountUp to={topT[1]} />, title: `${topT[0]} is the biggest natural threat in ${topT[1].toLocaleString()} counties`, text: 'Each county colored by the hazard with the largest expected annual dollar loss.', visual: <MiniMap colors={threat.map((t) => (t ? hazColor(t) : null))} borderColor="#0b1d36" /> },
      { kicker: 'Life expectancy', big: <><CountUp to={(v.life_expectancy[leHi] ?? 0) - (v.life_expectancy[leLo] ?? 0)} format={(x) => x.toFixed(0)} /> yrs</>, title: 'The life expectancy gap between counties', text: `${countyLabel(atlas, leHi)}: ${v.life_expectancy[leHi]?.toFixed(1)} years. ${countyLabel(atlas, leLo)}: ${v.life_expectancy[leLo]?.toFixed(1)} years.`, visual: <MiniMap metric="life_expectancy" borderColor="#0b1d36" /> },
      { kicker: 'Income', big: <><CountUp to={(v.income[incHi] ?? 0) / (v.income[incLo] || 1)} format={(x) => x.toFixed(1)} />×</>, title: 'The richest county earns several times the poorest', text: `Median household income: ${countyLabel(atlas, incHi)} ${fmt(atlas.metricByKey.income, v.income[incHi])} vs ${countyLabel(atlas, incLo)} ${fmt(atlas.metricByKey.income, v.income[incLo])}.`, visual: <MiniMap metric="income" borderColor="#0b1d36" /> },
      { kicker: 'State report card', big: <span style={{ color: gradeColor('A') }}>A+</span>, title: `${atlas.states[topS].name} tops America's report card`, text: 'Every state graded A+ to F on 18 factors across the economy, safety, environment, health and education.', visual: <MiniMap colors={atlas.counties.fips.map((_, i) => gradeColor(letter(g[atlas.stateOf[i]].overall)))} borderColor="#0b1d36" /> },
    );
    if (places) {
      let b = -1; places.values.bachelors.forEach((x, i) => { if (x === null || (places.values.population[i] ?? 0) < 50000) return; if (b < 0 || x > places.values.bachelors[b]!) b = i; });
      out.push({ kicker: 'Cities', big: <CountUp to={places.n} />, title: 'Cities and towns, compared head-to-head', text: `The most educated city of 50,000+ is ${placeLabel(places, b, (s) => atlas.states[s].abbr)}, where ${places.values.bachelors[b]?.toFixed(0)}% of adults hold a bachelor's degree.`, visual: <MiniMap metric="density" borderColor="#0b1d36" /> });
    }
    out.push({ kicker: 'Explore it yourself', big: '20', title: 'Pages of maps, 3D, rankings, AI and trends', text: 'Find your place, compare any two cities, race the states through time and fly through America in 3D. Designed and built by Sai Rithwik Nooguri.', visual: <MiniMap metric="hazard_risk" borderColor="#0b1d36" /> });
    return out;
  }, [atlas, places, pop]);
  const n = slides.length;
  useEffect(() => { if (paused) return; const t = setTimeout(() => setK((x) => (x + 1) % n), DUR); return () => clearTimeout(t); }, [k, paused, n]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'ArrowRight' || e.key === ' ') setK((x) => (x + 1) % n); if (e.key === 'ArrowLeft') setK((x) => (x - 1 + n) % n); if (e.key === 'Escape') nav('/'); if (e.key === 'p') setPaused((p) => !p); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [n, nav]);
  const s = slides[k % n];
  return (
    <div className="present">
      <div className="present-bar">{slides.map((_, i) => <span key={i} className={i < k ? 'done' : i === k ? 'now' : ''} onClick={() => setK(i)}><i style={i === k && !paused ? { animationDuration: `${DUR}ms` } : undefined} /></span>)}</div>
      <div className="present-slide" key={k}>
        <div className="present-text">
          <div className="kicker">{s.kicker}</div>
          <div className="big">{s.big}</div>
          <h2>{s.title}</h2>
          <p>{s.text}</p>
        </div>
        <div className="present-visual">{s.visual}</div>
      </div>
      <div className="present-ctl">
        <button onClick={() => setK((k - 1 + n) % n)}>←</button>
        <button onClick={() => setPaused(!paused)}>{paused ? '▶' : '❚❚'}</button>
        <button onClick={() => setK((k + 1) % n)}>→</button>
        <button onClick={() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()}>⤢ Full screen</button>
        <button onClick={() => nav('/')}>✕ Exit</button>
        <span>{k + 1} / {n} · ← → keys · P pause · Esc exit</span>
      </div>
    </div>
  );
}
