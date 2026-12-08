import { useEffect, useMemo, useState } from 'react';
import MiniMap from '../components/MiniMap';
import CountUp from '../components/CountUp';
import AuthorCard from '../components/AuthorCard';
import FactTicker from '../components/FactTicker';
import { PlaceOfDay } from '../components/Spotlight';
import { lazy, Suspense } from 'react';
import { Segmented } from '../components/Panel';
const Map3D = lazy(() => import('../components/Map3D'));
import { Link, useNavigate } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt, fmtNum } from '../lib/format';
import USMap from '../components/USMap';
import Chart from '../components/Chart';
import Panel, { Kpi } from '../components/Panel';
import { FactorChips, slug } from '../components/Pickers';
import CountySearch from '../components/CountySearch';
import HomeAI from '../components/HomeAI';
import { pieOption, regionPie, tierPie, topCounties } from '../lib/charts';
import { PALETTE } from '../lib/colors';

export default function Home() {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const [metric, setMetric] = useState('population');
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState<'2d' | '3d'>('3d');
  const [heroK, setHeroK] = useState(0);
  useEffect(() => { const t = setInterval(() => setHeroK((k) => (k + 1) % atlas.featured.length), 3500); return () => clearInterval(t); }, [atlas]);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setMetric((cur) => { const l = atlas.featured; return l[(l.findIndex((x) => x.key === cur) + 1) % l.length].key; }), 2600);
    return () => clearInterval(t);
  }, [playing, atlas]);
  const heroM = atlas.featured[heroK];
  const m = atlas.metricByKey[metric];
  const all = useMemo(() => Array.from({ length: atlas.n }, (_, i) => i), [atlas]);
  const top = useMemo(() => topCounties(atlas, metric, all, 10, m.higherIsBetter === true ? 'desc' : 'desc'), [atlas, metric, all, m]);
  const rp = useMemo(() => regionPie(atlas, metric, all), [atlas, metric, all]);

  const hazardTotals = useMemo(() => {
    const t = atlas.hazards.map(() => 0);
    atlas.counties.hazardLoss.forEach((r) => r?.forEach((v, j) => (t[j] += v)));
    return atlas.hazards.map((h, j) => ({ name: h, value: t[j] })).sort((a, b) => b.value - a.value);
  }, [atlas]);
  const industryTotals = useMemo(() => {
    const t = atlas.industries.map(() => 0);
    atlas.counties.industryEmp.forEach((r) => r?.forEach((v, j) => (t[j] += v)));
    return atlas.industries.map((h, j) => ({ name: h, value: t[j] })).sort((a, b) => b.value - a.value);
  }, [atlas]);

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
          <div className="eyebrow" style={{ color: 'var(--gold)' }}>United States · County-level open data</div>
          <HomeAI />
          <h1>Every county in America, measured on the factors that matter.</h1>
          <p>Population, traffic deaths, wildfire risk, air pollution, jobs, income, health and more for all 3,144 counties. Pick a factor, then explore it on maps, pie charts and rankings.</p>
          <div style={{ maxWidth: 560, marginTop: 14 }}><CountySearch placeholder="Search a county or state, e.g. Cook County, IL" /></div>
          <div className="hero-actions">
            <Link className="btn gold" to="/ask">✦ Open Atlas AI</Link>
            <Link className="btn ghost" to="/explore">Open the factor explorer</Link>
            <Link className="btn ghost" to="/present">▶ Presentation mode</Link>
            <Link className="btn ghost" to="/match">Where should I live?</Link>
            <Link className="btn ghost" to="/compare">Compare two places ⚔</Link>
            <Link className="btn ghost" to="/leaderboard?lv=city">Rank 10,000+ cities</Link>
            <Link className="btn ghost" to="/trends">55 years of trends</Link>
            <Link className="btn ghost" to="/3d">3D view</Link>
            <Link className="btn ghost" to="/story">Read the data story</Link>
            <Link className="btn ghost" to="/ai">See AI insights</Link>
            <Link className="btn ghost" to="/rankings">Top 10 rankings</Link>
          </div>
          <div className="hero-stats">
            <div className="hero-stat"><b><CountUp to={atlas.n} /></b><span>Counties and equivalents</span></div>
            <div className="hero-stat"><b><CountUp to={atlas.metrics.length} /></b><span>Indicators tracked</span></div>
            <div className="hero-stat"><b><CountUp to={1.7} format={(v) => v.toFixed(1) + 'M'} /></b><span>Data points</span></div>
            <div className="hero-stat"><b><CountUp to={(atlas.us.population ?? 0) / 1e6} format={(v) => v.toFixed(1) + 'M'} /></b><span>Residents covered</span></div>
          </div>
          </div>
          <Link to={`/explore/${heroM.key}`} className="hero-map" aria-label={`Open ${heroM.label}`}>
            <div className="hero-map-label"><span className="live-dot" /> Now showing: <b>{heroM.label}</b> <span className="muted-inv">({heroK + 1}/20)</span></div>
            <div key={heroM.key} className="fade-in"><MiniMap metric={heroM.key} borderColor="#0b2a4a" /></div>
          </Link>
        </div>
      </section>
      <FactTicker />
      <PlaceOfDay />

      <section className="section">
        <div className="container">
          <div className="section-title">
            <div>
              <h2>Interactive county map</h2>
              <p>Click a factor to recolor the map and update every chart. Click any county to open its full profile.</p>
            </div>
            <Link className="btn" to={`/explore/${metric}`}>Full dashboard for {m.label.toLowerCase()} →</Link>
          </div>
          <div style={{ marginBottom: 14, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <button className={`btn ${playing ? 'gold' : ''}`} style={{ whiteSpace: 'nowrap' }} onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause tour' : '▶ Auto-play all 20'}</button>
            <FactorChips value={metric} onChange={(k) => { setPlaying(false); setMetric(k); }} />
          </div>
          <div className="grid g-map">
            <Panel title={m.label} subtitle={`${m.description} Source: ${m.source}.`} actions={<Segmented value={view} onChange={setView} options={[{ value: '3d', label: '3D' }, { value: '2d', label: '2D' }]} />}>
              {view === '3d' ? <Suspense fallback={<div style={{ height: 520 }} />}><Map3D metric={metric} height={520} autoRotate={!playing} /></Suspense> : <USMap metric={metric} />}
            </Panel>
            <div className="grid" style={{ alignContent: 'start' }}>
              <div className="kpis">
                <Kpi label="United States" value={fmt(m, atlas.us[metric], { compact: true })} sub={m.unit && m.unit !== 'USD' ? m.unit : 'National figure'} />
                <Kpi label={m.higherIsBetter === false ? 'Highest county' : 'Top county'} value={fmt(m, top.values[0], { compact: true })} sub={top.labels[0]} tone={m.higherIsBetter === false ? 'bad' : m.higherIsBetter ? 'good' : undefined} />
              </div>
              <Panel title="Counties by level" subtitle="Share of counties in each national quintile">
                <Chart option={tierPie(atlas, metric, all)} height={250} />
              </Panel>
            </div>
          </div>
          <div className="grid g3" style={{ marginTop: 18 }}>
            <Panel title={`Top 10 counties: ${m.label.toLowerCase()}`}>
              <ol className="rank-list">
                {top.idx.map((i, r) => (
                  <li key={i}><Link to={`/county/${atlas.counties.fips[i]}`}>{countyLabel(atlas, i)}</Link><b>{fmt(m, top.values[r], { compact: true })}</b></li>
                ))}
              </ol>
            </Panel>
            <Panel title={rp.title}><Chart option={rp.option} height={300} /></Panel>
            <Panel title="States at a glance" subtitle="Top 10 states for this factor">
              <Chart
                height={300}
                option={(() => {
                  const list = atlas.stateList.filter((s) => atlas.states[s].values[metric] != null).sort((a, b) => atlas.states[b].values[metric]! - atlas.states[a].values[metric]!).slice(0, 10);
                  return pieOption(list.map((s) => ({ name: atlas.states[s].name, value: atlas.states[s].values[metric] as number })), m, '', false);
                })()}
                onClick={(p) => { const s = atlas.stateList.find((x) => atlas.states[x].name === p.name); if (s) nav(`/state/${s}`); }}
              />
            </Panel>
          </div>
        </div>
      </section>

      <section className="section" style={{ background: '#fff', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
        <div className="container">
          <div className="section-title">
            <div>
              <h2>The top 20 factors</h2>
              <p>The headline indicators tracked for every county. Select one for its full dashboard.</p>
            </div>
          </div>
          <div className="tiles">
            {atlas.featured.map((f, i) => {
              const t = topCounties(atlas, f.key, all, 1);
              return (
                <Link key={f.key} to={`/explore/${f.key}`} className={`tile cat-${slug(f.category)}`}>
                  <span className="tile-num">{i + 1}</span>
                  <span className="tile-cat">{f.category}</span>
                  <span className="tile-label">{f.label}</span>
                  <span className="tile-value">{fmt(f, atlas.us[f.key], { compact: true })}</span>
                  <span className="tile-sub">Highest: {t.labels[0]} ({fmt(f, t.values[0], { compact: true })})</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-title"><div><h2>National snapshot</h2><p>How people, jobs and hazard losses split across the country.</p></div></div>
          <div className="grid g3">
            <Panel title="Population by region"><Chart option={regionPie(atlas, 'population', all).option} height={300} /></Panel>
            <Panel title="Jobs by industry" subtitle="Private-sector supersectors plus government (BLS QCEW 2023)">
              <Chart option={pieOption(industryTotals, atlas.metricByKey.employment, '', true)} height={300} />
            </Panel>
            <Panel title="Expected annual loss by hazard" subtitle="Dollar losses per year, all counties (FEMA NRI)">
              <Chart option={pieOption(hazardTotals.slice(0, 10), atlas.metricByKey.hazard_loss)} height={300} />
            </Panel>
          </div>
          <div className="grid g4" style={{ marginTop: 18 }}>
            {[
              { to: '/safety', t: 'Accidents & safety', d: 'Traffic crashes, injuries, overdoses, homicides and firearm deaths.' },
              { to: '/environment', t: 'Fire & environment', d: 'Wildfire risk, 13 natural hazards, air pollution and drinking water.' },
              { to: '/jobs', t: 'Jobs & economy', d: 'Employment, pay, job growth, industries, income and poverty.' },
              { to: '/ai', t: 'AI insights', d: 'Ask questions in plain English, find county archetypes and key drivers.' },
            ].map((c, i) => (
              <Link key={c.to} to={c.to} className="tile" style={{ ['--cat' as any]: PALETTE[i] }}>
                <span className="tile-label" style={{ fontSize: '1.1rem' }}>{c.t}</span>
                <span className="tile-sub" style={{ fontSize: '0.85rem' }}>{c.d}</span>
                <span style={{ marginTop: 6, fontWeight: 700, color: 'var(--accent)' }}>Open →</span>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="section"><div className="container"><AuthorCard /></div></section>
    </>
  );
}
