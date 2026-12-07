import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt, fmtNum } from '../lib/format';
import { pearson } from '../lib/stats';
import { topCounties } from '../lib/charts';
import { bivariate } from '../lib/bivariate';
import USMap from '../components/USMap';
import BivariateLegend from '../components/BivariateLegend';
import CountUp from '../components/CountUp';

function Chapter({ n, kicker, big, title, children, map, link }: { n: number; kicker: string; big: ReactNode; title: string; children: ReactNode; map: ReactNode; link: string }) {
  return (
    <section className={`chapter ${n % 2 ? 'alt' : ''}`}>
      <div className="container chapter-grid">
        <div className="chapter-text">
          <div className="eyebrow">Chapter {n} · {kicker}</div>
          <div className="chapter-big">{big}</div>
          <h2>{title}</h2>
          <div className="chapter-body">{children}</div>
          <Link className="btn ghost" to={link}>Explore the data →</Link>
        </div>
        <div className="chapter-map">{map}</div>
      </div>
    </section>
  );
}

export default function Story() {
  const { atlas } = useAtlas();
  const V = atlas.counties.values;
  const all = useMemo(() => atlas.counties.fips.map((_, i) => i), [atlas]);
  const f = useMemo(() => {
    const byPop = all.filter((i) => V.population[i] !== null).sort((a, b) => V.population[b]! - V.population[a]!);
    const tot = byPop.reduce((t, i) => t + V.population[i]!, 0);
    let c = 0, half = 0;
    for (const i of byPop) { c += V.population[i]!; half++; if (c >= tot / 2) break; }
    const wavg = (k: string, pred: (i: number) => boolean) => { let s = 0, w = 0; all.forEach((i) => { const v = V[k][i], p = V.population[i] ?? 0; if (v !== null && pred(i)) { s += v * p; w += p; } }); return s / w; };
    const rural = wavg('crash_deaths', (i) => (V.pct_rural[i] ?? -1) >= 50), urban = wavg('crash_deaths', (i) => V.pct_rural[i] !== null && V.pct_rural[i]! < 20);
    const fire = all.filter((i) => (V.wildfire_risk[i] ?? 0) >= 95);
    const fireWest = fire.filter((i) => atlas.regionOf[i] === 'West').length;
    const fireLoss = all.reduce((t, i) => t + (V.wildfire_loss[i] ?? 0), 0);
    const pmTop = topCounties(atlas, 'pm25', all, 1);
    const le = all.filter((i) => V.life_expectancy[i] !== null);
    const leHi = topCounties(atlas, 'life_expectancy', le, 1), leLo = topCounties(atlas, 'life_expectancy', le, 1, 'asc');
    const big = all.filter((i) => (V.employment[i] ?? 0) >= 50000);
    const grew = big.filter((i) => (V.job_growth[i] ?? 0) > 0).length;
    const jg = topCounties(atlas, 'job_growth', big, 1);
    const r = pearson(V.child_poverty, V.life_expectancy).r;
    return { half, tot, rural, urban, fire: fire.length, fireWest, fireLoss, pmTop, leHi, leLo, gap: leHi.values[0] - leLo.values[0], big: big.length, grew, jg, r };
  }, [atlas, all, V]);
  const bv = useMemo(() => bivariate(atlas, 'child_poverty', 'life_expectancy'), [atlas]);
  const halfIdx = useMemo(() => all.filter((i) => V.population[i] !== null).sort((a, b) => V.population[b]! - V.population[a]!).slice(0, f.half), [all, V, f.half]);
  const halfColors = useMemo(() => { const c: (string | null)[] = new Array(atlas.n).fill('#dfe3e8'); halfIdx.forEach((i) => (c[i] = '#e5a000')); return c; }, [atlas, halfIdx]);

  return (
    <>
      <section className="story-hero">
        <div className="container">
          <div className="eyebrow" style={{ color: 'var(--gold)' }}>A data story by Sai Rithwik Nooguri</div>
          <h1>Seven things the map of America tells us</h1>
          <p>Drawn from {fmtNum(atlas.n)} counties and {atlas.metrics.length} indicators. Scroll to read, hover the maps to explore.</p>
        </div>
      </section>
      <Chapter n={1} kicker="Population" big={<CountUp to={f.half} />} title={`Half of all Americans live in just ${f.half} counties`} link="/explore/population"
        map={<USMap metric="population" categorical={{ colors: halfColors, legend: [{ label: `The ${f.half} largest counties (50% of people)`, color: '#e5a000' }, { label: `The other ${fmtNum(atlas.n - f.half)} counties`, color: '#dfe3e8' }], label: (i) => `${fmt(atlas.metricByKey.population, V.population[i], { unit: true })} residents` }} />}>
        <p>That is just {((f.half / atlas.n) * 100).toFixed(1)}% of counties. The other half of the country is spread across the remaining {fmtNum(atlas.n - f.half)} counties, most of them rural.</p>
      </Chapter>
      <Chapter n={2} kicker="Accidents" big={<><CountUp to={f.rural / f.urban} format={(v) => v.toFixed(1)} />×</>} title="Rural roads are far deadlier than city streets" link="/safety"
        map={<USMap metric="crash_deaths" />}>
        <p>Mostly rural counties average <b>{f.rural.toFixed(1)}</b> traffic deaths per 100,000 residents, compared with <b>{f.urban.toFixed(1)}</b> in urban counties. Higher speeds and longer distances to emergency care are commonly cited reasons.</p>
      </Chapter>
      <Chapter n={3} kicker="Wildfire" big={<>$<CountUp to={f.fireLoss / 1e9} format={(v) => v.toFixed(1)} />B</>} title="Fire country is concentrated in the West" link="/environment"
        map={<USMap metric="wildfire_risk" />}>
        <p>FEMA expects about ${(f.fireLoss / 1e9).toFixed(1)} billion in wildfire losses every year. Of the {f.fire} counties in the top 5% for wildfire risk, <b>{f.fireWest}</b> are in the West.</p>
      </Chapter>
      <Chapter n={4} kicker="Pollution" big={<><CountUp to={f.pmTop.values[0]} format={(v) => v.toFixed(1)} /> µg/m³</>} title="Air quality varies more than you might think" link="/explore/pm25"
        map={<USMap metric="pm25" />}>
        <p>The dirtiest air is in {f.pmTop.labels[0]}, at {fmt(atlas.metricByKey.pm25, f.pmTop.values[0])} µg/m³ of fine particles. The national average is {fmt(atlas.metricByKey.pm25, atlas.us.pm25)}.</p>
      </Chapter>
      <Chapter n={5} kicker="Jobs" big={<><CountUp to={(f.grew / f.big) * 100} format={(v) => Math.round(v) + '%'} /></>} title="Most big local economies added jobs" link="/jobs"
        map={<USMap metric="job_growth" />}>
        <p>Of {f.big} counties with 50,000+ jobs, {f.grew} grew employment from 2022 to 2023. The fastest was {f.jg.labels[0]}, up {fmt(atlas.metricByKey.job_growth, f.jg.values[0])}%.</p>
      </Chapter>
      <Chapter n={6} kicker="Health" big={<><CountUp to={f.gap} format={(v) => v.toFixed(1)} /> years</>} title="Where you live can change how long you live" link="/explore/life_expectancy"
        map={<USMap metric="life_expectancy" />}>
        <p>Life expectancy is {fmt(atlas.metricByKey.life_expectancy, f.leHi.values[0])} years in {f.leHi.labels[0]} but only {fmt(atlas.metricByKey.life_expectancy, f.leLo.values[0])} in {f.leLo.labels[0]}.</p>
      </Chapter>
      <Chapter n={7} kicker="AI finding" big={<>r = <CountUp to={f.r} format={(v) => v.toFixed(2)} /></>} title="Child poverty and shorter lives go together" link="/ai"
        map={<><USMap metric="child_poverty" categorical={{ colors: bv.colors, legend: [], label: (i) => `Child poverty ${fmt(atlas.metricByKey.child_poverty, V.child_poverty[i])}% · Life expectancy ${fmt(atlas.metricByKey.life_expectancy, V.life_expectancy[i])}` }} showLegend={false} /><BivariateLegend x="Child poverty" y="Life expectancy" /></>}>
        <p>Across counties, the correlation between child poverty and life expectancy is {f.r.toFixed(2)}, one of the strongest links in the dataset. Red areas pair high poverty with short lives; blue areas pair low poverty with long lives.</p>
      </Chapter>
      <section className="section"><div className="container" style={{ textAlign: 'center' }}>
        <h2>Now explore it yourself</h2>
        <p className="muted">88 indicators, 3,144 counties, every chart customizable.</p>
        <Link className="btn" to="/explore">Open the factor explorer</Link> <Link className="btn ghost" to="/gallery">See all 20 maps</Link> <Link className="btn ghost" to="/finder">Find counties</Link>
      </div></section>
    </>
  );
}
