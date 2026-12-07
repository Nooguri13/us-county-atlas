import { useMemo } from 'react';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { stateGrades } from '../lib/grades';

export default function FactTicker() {
  const { atlas } = useAtlas();
  const facts = useMemo(() => {
    const v = atlas.counties.values, pop = v.population;
    const arg = (k: string, dir: 1 | -1, minPop = 0) => { let b = -1; v[k].forEach((x, i) => { if (x === null || (pop[i] ?? 0) < minPop) return; if (b < 0 || dir * (x - v[k][b]!) > 0) b = i; }); return b; };
    const f = (k: string, i: number) => fmt(atlas.metricByKey[k], v[k][i], { unit: true });
    const out: string[] = [];
    const add = (k: string, dir: 1 | -1, txt: string, minPop = 0) => { const i = arg(k, dir, minPop); if (i >= 0) out.push(`${countyLabel(atlas, i)} ${txt}: ${f(k, i)}`); };
    add('population', 1, 'is the most populous county');
    add('income', 1, 'has the highest median household income');
    add('life_expectancy', 1, 'has the longest life expectancy');
    add('wildfire_risk', 1, 'has the highest wildfire risk');
    add('pm25', -1, 'has the cleanest air', 10000);
    add('crash_deaths', 1, 'has the highest traffic death rate among 20K+ counties', 20000);
    add('broadband', -1, 'has the lowest broadband access');
    add('job_growth', 1, 'has the fastest job growth among 50K+ counties', 50000);
    const g = stateGrades(atlas).grades; const top = atlas.stateList.find((s) => g[s].rank === 1)!;
    out.push(`${atlas.states[top].name} tops the state report card with an A+`);
    const short = v.life_expectancy.filter((x) => x !== null && x < 72).length;
    out.push(`${short} counties have a life expectancy under 72 years`);
    return out;
  }, [atlas]);
  return (
    <div className="ticker" aria-label="Did you know">
      <span className="ticker-label">Did you know?</span>
      <div className="ticker-track"><div className="ticker-move">{[...facts, ...facts].map((t, k) => <span key={k}>★ {t}</span>)}</div></div>
    </div>
  );
}
