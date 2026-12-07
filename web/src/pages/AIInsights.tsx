import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { countyLabel, useAtlas, type Atlas } from '../lib/data';
import { fmt } from '../lib/format';
import { clean, kmeans, ols, pearson, zMatrix } from '../lib/stats';
import Panel, { PageHeader } from '../components/Panel';
import { MetricSelect } from '../components/Pickers';
import Chart from '../components/Chart';
import USMap from '../components/USMap';
import { heatmapOption, rankedOption, topCounties } from '../lib/charts';
import { PALETTE } from '../lib/colors';

const SYN: Record<string, string> = { crash: 'crash_deaths', accident: 'crash_deaths', traffic: 'crash_deaths', car: 'crash_deaths', fire: 'wildfire_risk', wildfire: 'wildfire_risk', pollution: 'pm25', air: 'pm25', smog: 'pm25', people: 'population', populous: 'population', populated: 'population', crowded: 'density', dense: 'density', rich: 'income', richest: 'income', wealthy: 'income', poorest: 'income', salary: 'avg_pay', pay: 'avg_pay', wage: 'avg_pay', wages: 'avg_pay', jobs: 'employment', job: 'employment', growth: 'job_growth', jobless: 'unemployment', unemployed: 'unemployment', poverty: 'child_poverty', poor: 'child_poverty', murder: 'homicides', crime: 'homicides', drug: 'overdose', overdoses: 'overdose', healthy: 'life_expectancy', longevity: 'life_expectancy', obese: 'obesity', smokers: 'smoking', insurance: 'uninsured', internet: 'broadband', education: 'hs_completion', educated: 'hs_completion', housing: 'housing_problems', hazard: 'hazard_risk', disaster: 'hazard_risk', hurricane: 'hrcn_risk', tornado: 'trnd_risk', flood: 'ifld_risk', earthquake: 'erqk_risk', heat: 'hwav_risk', guns: 'firearm_fatalities', gun: 'firearm_fatalities', suicide: 'suicides', water: 'water_violations', old: 'pct_65plus', elderly: 'pct_65plus', rural: 'pct_rural', diabetes: 'diabetes', drinking: 'excessive_drinking' };
const LOW = ['lowest', 'least', 'fewest', 'bottom', 'smallest', 'safest', 'cleanest', 'poorest', 'worst-paid', 'cheapest', 'low'];

export function parse(a: Atlas, q: string) {
  const s = q.toLowerCase();
  const n = Math.min(50, Number(s.match(/\b(\d{1,2})\b/)?.[1] ?? 10));
  let metric: string | null = null, best = 0;
  for (const m of a.metrics) {
    const words = m.label.toLowerCase().split(/[^a-z0-9.]+/).filter((w) => w.length > 2);
    const hits = words.filter((w) => s.includes(w)).length / words.length;
    if (hits > best) { best = hits; metric = m.key; }
  }
  if (best < 0.5) for (const [w, k] of Object.entries(SYN)) if (new RegExp(`\\b${w}`).test(s)) { metric = k; break; }
  let state: string | null = null;
  for (const st of a.stateList) if (s.includes(a.states[st].name.toLowerCase())) state = st;
  if (!state) { const m = q.match(/\b(in|of)\s+([A-Z]{2})\b/); if (m && a.stateByAbbr[m[2]]) state = a.stateByAbbr[m[2]]; }
  let dir: 'asc' | 'desc' = LOW.some((w) => new RegExp(`\\b${w}\\b`).test(s)) ? 'asc' : 'desc';
  if (/safest|cleanest/.test(s) && metric && a.metricByKey[metric].higherIsBetter === false) dir = 'asc';
  if (/poorest/.test(s) && metric === 'income') dir = 'asc';
  const level = /\bstates?\b/.test(s) && !state ? 'state' : 'county';
  return { n, metric, state, dir, level };
}

export default function AIInsights() {
  const { atlas } = useAtlas();
  const [q, setQ] = useState('Top 10 counties with the most car accidents in Texas');
  const [asked, setAsked] = useState(q);
  const [target, setTarget] = useState('life_expectancy');
  const [k, setK] = useState(6);
  const all = useMemo(() => atlas.counties.fips.map((_, i) => i), [atlas]);

  const ans = useMemo(() => {
    const p = parse(atlas, asked);
    if (!p.metric) return { p, labels: [] as string[], values: [] as number[], links: [] as string[] };
    const m = p.metric;
    if (p.level === 'state') {
      const l = atlas.stateList.filter((s) => atlas.states[s].values[m] != null).sort((x, y) => (p.dir === 'desc' ? 1 : -1) * (atlas.states[y].values[m]! - atlas.states[x].values[m]!)).slice(0, p.n);
      return { p, labels: l.map((s) => atlas.states[s].name), values: l.map((s) => atlas.states[s].values[m] as number), links: l.map((s) => `/state/${s}`) };
    }
    const t = topCounties(atlas, m, all.filter((i) => !p.state || atlas.stateOf[i] === p.state), p.n, p.dir);
    return { p, labels: t.labels, values: t.values, links: t.idx.map((i) => `/county/${atlas.counties.fips[i]}`) };
  }, [asked, atlas, all]);

  const drivers = useMemo(() => {
    const exclude = new Set([target, 'premature_death', 'land_area', 'population', 'employment', 'establishments', 'hazard_loss', 'wildfire_loss']);
    return atlas.metrics.filter((m) => !exclude.has(m.key)).map((m) => ({ m, r: pearson(atlas.counties.values[m.key], atlas.counties.values[target]).r })).filter((x) => Number.isFinite(x.r)).sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).slice(0, 10);
  }, [atlas, target]);

  const clusters = useMemo(() => {
    const keys = atlas.featured.filter((m) => m.key !== 'population').map((m) => m.key);
    const cols = keys.map((key) => atlas.counties.values[key].map((v) => (v === null ? null : key === 'density' ? Math.log10(v + 1) : v)));
    const { rows } = zMatrix(cols);
    const { assign, centroids } = kmeans(rows, k);
    const info = centroids.map((c, j) => {
      const ids = all.filter((i) => assign[i] === j);
      const ranked = keys.map((key, t) => ({ key, z: c[t] })).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
      const name = ranked.slice(0, 2).map((x) => `${x.z > 0 ? 'High' : 'Low'} ${atlas.metricByKey[x.key].label.toLowerCase()}`).join(' · ');
      const pop = ids.reduce((t, i) => t + (atlas.counties.values.population[i] ?? 0), 0);
      const examples = ids.slice().sort((a, b) => (atlas.counties.values.population[b] ?? 0) - (atlas.counties.values.population[a] ?? 0)).slice(0, 3);
      return { j, ids, name, pop, examples, traits: ranked.slice(0, 4) };
    }).sort((a, b) => b.pop - a.pop);
    const colorOf: Record<number, string> = {};
    info.forEach((c, r) => (colorOf[c.j] = PALETTE[r]));
    return { info, colors: assign.map((a) => colorOf[a]), assign, colorOf };
  }, [atlas, all, k]);

  const corr = useMemo(() => {
    const keys = atlas.featured.map((m) => m.key);
    return { labels: atlas.featured.map((m) => m.label), mat: keys.map((a) => keys.map((b) => pearson(atlas.counties.values[a], atlas.counties.values[b]).r || 0)) };
  }, [atlas]);

  const perf = useMemo(() => {
    const xs = ['income', 'smoking', 'obesity', 'uninsured', 'pct_rural', 'hs_completion', 'pct_65plus'];
    const ids = all.filter((i) => atlas.counties.values.life_expectancy[i] !== null && xs.every((x) => atlas.counties.values[x][i] !== null) && (atlas.counties.values.population[i] ?? 0) >= 20000);
    const X = ids.map((i) => xs.map((x) => atlas.counties.values[x][i] as number));
    const y = ids.map((i) => atlas.counties.values.life_expectancy[i] as number);
    const b = ols(X, y);
    const res = ids.map((i, r) => ({ i, pred: b[0] + X[r].reduce((t, x, c) => t + x * b[c + 1], 0), act: y[r] })).map((x) => ({ ...x, d: x.act - x.pred }));
    const ss = res.reduce((t, x) => t + x.d ** 2, 0), my = y.reduce((t, v) => t + v, 0) / y.length, st = y.reduce((t, v) => t + (v - my) ** 2, 0);
    res.sort((a, b2) => b2.d - a.d);
    return { over: res.slice(0, 10), under: res.slice(-10).reverse(), r2: 1 - ss / st };
  }, [atlas, all]);

  const insights = useMemo(() => {
    const out: { t: string; tone?: string }[] = [];
    atlas.featured.forEach((m) => {
      const t = topCounties(atlas, m.key, all, 1), b = topCounties(atlas, m.key, all, 1, 'asc');
      const ratio = b.values[0] > 0 ? t.values[0] / b.values[0] : NaN;
      const sl = atlas.stateList.filter((s) => atlas.states[s].values[m.key] != null).sort((x, y) => atlas.states[y].values[m.key]! - atlas.states[x].values[m.key]!);
      out.push({ t: `${m.label}: ${t.labels[0]} ranks highest at ${fmt(m, t.values[0], { unit: true })}${Number.isFinite(ratio) && ratio > 1.5 && ratio < 1e4 ? `, ${ratio.toFixed(1)}× the lowest county (${b.labels[0]})` : ''}. Among states, ${atlas.states[sl[0]].name} leads and ${atlas.states[sl[sl.length - 1]].name} trails.`, tone: m.higherIsBetter === false ? 'warn' : m.higherIsBetter ? 'good' : undefined });
    });
    return out;
  }, [atlas, all]);

  const tm = atlas.metricByKey[target];
  return (
    <>
      <PageHeader eyebrow="AI insights" title="AI-powered insights">
        Ask questions in plain English, see which factors drive outcomes, and explore county archetypes found by machine learning. Everything runs in your browser on the published data.
      </PageHeader>
      <div className="container section">
        <Panel title="Ask the Atlas" subtitle="Try: “lowest unemployment in California”, “top 15 states by wildfire risk”, “most polluted counties”">
          <form className="ask" onSubmit={(e) => { e.preventDefault(); setAsked(q); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Ask a question" />
            <button className="btn" type="submit">Ask</button>
          </form>
          <div className="examples">
            {['Top 10 counties with the most car accidents in Texas', 'Richest 15 counties', 'Lowest life expectancy in Kentucky', 'Top 10 states by wildfire risk', 'Most polluted counties in California', 'Highest overdose deaths in Ohio', 'Fastest job growth in Florida', 'States with the lowest unemployment'].map((e) => (
              <button key={e} onClick={() => { setQ(e); setAsked(e); }}>{e}</button>
            ))}
          </div>
          {ans.p.metric ? (
            <div className="grid g2" style={{ marginTop: 14 }}>
              <div>
                <div className="insight">I read this as: the <b>{ans.p.dir === 'desc' ? 'highest' : 'lowest'} {ans.p.n} {ans.p.level === 'state' ? 'states' : 'counties'}</b> by <b>{atlas.metricByKey[ans.p.metric].label.toLowerCase()}</b>{ans.p.state ? <> in <b>{atlas.states[ans.p.state].name}</b></> : ' nationwide'}.</div>
                <ol className="rank-list">{ans.labels.map((l, r) => <li key={l}><Link to={ans.links[r]}>{l}</Link><b>{fmt(atlas.metricByKey[ans.p.metric!], ans.values[r], { unit: true })}</b></li>)}</ol>
              </div>
              <Chart option={rankedOption(ans.labels, ans.values, atlas.metricByKey[ans.p.metric], 'bar')} height={Math.max(300, ans.labels.length * 24)} />
            </div>
          ) : <div className="insight warn" style={{ marginTop: 12 }}>I couldn't match a factor in that question. Try naming one, like population, crashes, wildfire, pollution, income or jobs.</div>}
        </Panel>

        <div className="grid g2" style={{ marginTop: 18 }}>
          <Panel title={`Top 10 factors linked to ${tm.label.toLowerCase()}`} subtitle="Ranked by strength of correlation across counties (blue = rises together, red = moves opposite)" actions={<MetricSelect value={target} onChange={setTarget} label="Outcome" />}>
            <Chart height={360} option={{ grid: { left: 8, right: 40, top: 8, bottom: 4, containLabel: true }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: any) => 'r = ' + Number(v).toFixed(2) }, xAxis: { type: 'value', min: -1, max: 1 }, yAxis: { type: 'category', data: drivers.map((d) => d.m.label).reverse(), axisLabel: { fontSize: 11 } }, series: [{ type: 'bar', data: drivers.map((d) => ({ value: Math.round(d.r * 100) / 100, itemStyle: { color: d.r > 0 ? '#005ea2' : '#d83933' } })).reverse(), label: { show: true, position: 'right', fontSize: 10 } }] }} />
            <p className="note">Correlation is not causation; these show which factors tend to move together.</p>
          </Panel>
          <Panel title="Life expectancy: who beats the odds?" subtitle={`A regression model on income, smoking, obesity, insurance, rurality, education and age explains ${(perf.r2 * 100).toFixed(0)}% of the variation. These counties live much longer or shorter than predicted (20,000+ residents).`}>
            <div className="grid g2" style={{ gap: 12 }}>
              <div><h4 style={{ color: 'var(--good)' }}>Outperformers</h4><ol className="rank-list">{perf.over.map((x) => <li key={x.i}><Link to={`/county/${atlas.counties.fips[x.i]}`}>{countyLabel(atlas, x.i)}</Link><b>+{x.d.toFixed(1)} yrs</b></li>)}</ol></div>
              <div><h4 style={{ color: 'var(--bad)' }}>Underperformers</h4><ol className="rank-list">{perf.under.map((x) => <li key={x.i}><Link to={`/county/${atlas.counties.fips[x.i]}`}>{countyLabel(atlas, x.i)}</Link><b>{x.d.toFixed(1)} yrs</b></li>)}</ol></div>
            </div>
          </Panel>
        </div>

        <Panel title="County archetypes (machine learning)" subtitle="K-means clustering groups counties with similar profiles across the top 20 factors" className="" actions={<label className="field"><span>Number of groups</span><select value={k} onChange={(e) => setK(Number(e.target.value))}>{[3, 4, 5, 6, 7, 8].map((x) => <option key={x}>{x}</option>)}</select></label>}>
          <div className="grid g-map" style={{ marginTop: 8 }}>
            <USMap metric="population" categorical={{ colors: clusters.colors, legend: clusters.info.map((c, r) => ({ label: `Group ${r + 1}`, color: PALETTE[r] })), label: (i) => { const r = clusters.info.findIndex((c) => c.j === clusters.assign[i]); return `Group ${r + 1}: ${clusters.info[r].name}`; } }} />
            <div className="grid" style={{ gap: 10, alignContent: 'start' }}>
              {clusters.info.map((c, r) => (
                <div key={c.j} className="cluster-card" style={{ ['--c' as any]: PALETTE[r] }}>
                  <h4>Group {r + 1}: {c.name}</h4>
                  <div className="small muted">{c.ids.length.toLocaleString()} counties · {fmt(atlas.metricByKey.population, c.pop, { compact: true })} people</div>
                  <div className="small">Traits: {c.traits.map((t) => `${t.z > 0 ? '↑' : '↓'} ${atlas.metricByKey[t.key].label}`).join(', ')}</div>
                  <div className="small">Examples: {c.examples.map((i, x) => <span key={i}>{x ? ', ' : ''}<Link to={`/county/${atlas.counties.fips[i]}`}>{countyLabel(atlas, i)}</Link></span>)}</div>
                </div>
              ))}
            </div>
          </div>
        </Panel>

        <div className="grid g2" style={{ marginTop: 18 }}>
          <Panel title="How the top 20 factors relate" subtitle="Correlation matrix across all counties"><Chart option={heatmapOption(corr.labels, corr.mat)} height={560} /></Panel>
          <Panel title="Automatically generated findings" subtitle="One headline per factor, written from the data">
            <div style={{ maxHeight: 560, overflow: 'auto', paddingRight: 6 }}>{insights.map((x, i) => <div key={i} className={`insight ${x.tone ?? ''}`}>{x.t}</div>)}</div>
          </Panel>
        </div>
      </div>
    </>
  );
}
