import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt, ordinal } from '../lib/format';
import Panel, { Kpi, PageHeader } from '../components/Panel';
import TrendPanel from '../components/TrendPanel';
import { CountyShare } from '../components/ShareButtons';
import FavButton from '../components/FavButton';
import USMap from '../components/USMap';
import Chart from '../components/Chart';
import { pieOption, radarOption } from '../lib/charts';
import { RADAR_DIMS, goodPct, pct, similarCounties } from '../lib/derived';
import { schemeFor } from '../lib/colors';

export default function CountyPage() {
  const { atlas } = useAtlas();
  const { fips = '' } = useParams();
  const i = atlas.index[fips];
  const sim = useMemo(() => (i === undefined ? [] : similarCounties(atlas, i)), [atlas, i]);
  if (i === undefined) return <div className="container section"><h1>County not found</h1><Link to="/">Back home</Link></div>;
  const st = atlas.stateOf[i];
  const S = atlas.states[st];
  const v = (k: string) => atlas.counties.values[k][i];
  const stateIdx = atlas.counties.fips.map((_, j) => j).filter((j) => atlas.stateOf[j] === st);
  const stateRank = (k: string) => {
    const l = stateIdx.filter((j) => atlas.counties.values[k][j] !== null).sort((a, b) => atlas.counties.values[k][b]! - atlas.counties.values[k][a]!);
    return { r: l.indexOf(i) + 1, n: l.length };
  };
  const ind = atlas.counties.industryEmp[i];
  const hz = atlas.counties.hazardLoss[i];
  const race = [
    ['Non-Hispanic White', 'pct_white'], ['Hispanic', 'pct_hispanic'], ['Non-Hispanic Black', 'pct_black'], ['Asian', 'pct_asian'], ['American Indian / Alaska Native', 'pct_aian'],
  ].map(([name, k]) => ({ name, value: v(k) ?? 0 }));
  const other = Math.max(0, 100 - race.reduce((t, r) => t + r.value, 0));
  race.push({ name: 'Other / multiracial', value: Math.round(other * 10) / 10 });
  const age = [{ name: 'Under 18', value: v('pct_under18') ?? 0 }, { name: '18 to 64', value: Math.max(0, 100 - (v('pct_under18') ?? 0) - (v('pct_65plus') ?? 0)) }, { name: '65 and older', value: v('pct_65plus') ?? 0 }];
  const hazardScores = ['wildfire_risk', 'hrcn_risk', 'trnd_risk', 'ifld_risk', 'cfld_risk', 'erqk_risk', 'hwav_risk', 'drgt_risk', 'wntw_risk', 'hail_risk', 'ltng_risk', 'swnd_risk', 'lnds_risk', 'cwav_risk'].map((k) => ({ k, v: v(k) })).filter((x) => x.v !== null).sort((a, b) => b.v! - a.v!);
  const stateAvgPct = (k: string) => goodPct(atlas, k, S.values[k]);

  return (
    <>
      <PageHeader eyebrow={`County profile · ${S.name} · ${S.region}`} title={countyLabel(atlas, i)}>
        <span className="tag">FIPS {fips}</span>
        <span className="tag">Population {fmt(atlas.metricByKey.population, v('population'))}</span>
        <span className="tag">{fmt(atlas.metricByKey.density, v('density'))} people / sq mi</span>
        {atlas.counties.riskRating[i] && <span className="tag">FEMA risk: {atlas.counties.riskRating[i]}</span>}
        <span className="tag">{(v('pct_rural') ?? 0) > 50 ? 'Mostly rural' : 'Mostly urban'}</span>
        <div style={{ marginTop: 10 }}>
          <Link className="btn" to={`/compare?c=${fips}`}>Compare with other counties</Link> <Link className="btn ghost" to={`/state/${st}`}>View {S.name}</Link> <CountyShare i={i} /> <FavButton id={`c:${fips}`} />
        </div>
      </PageHeader>
      <div className="container section">
        <div className="kpis">
          {['income', 'unemployment', 'crash_deaths', 'wildfire_risk', 'pm25', 'life_expectancy', 'avg_pay', 'hazard_risk'].map((k) => {
            const km = atlas.metricByKey[k];
            const g = goodPct(atlas, k, v(k));
            return <Kpi key={k} label={km.label} value={fmt(km, v(k), { compact: true })} sub={`${Number.isFinite(pct(atlas, k, v(k))) ? ordinal(Math.round(pct(atlas, k, v(k)))) + ' percentile' : 'No data'} · US ${fmt(km, atlas.us[k], { compact: true })}`} tone={!Number.isFinite(g) || km.higherIsBetter === null ? undefined : g >= 50 ? 'good' : 'bad'} />;
          })}
        </div>
        <div style={{ marginTop: 18 }}>
          <TrendPanel key={fips} atlasIndex={atlas.index} entities={[{ name: countyLabel(atlas, i), fips, bold: true, color: '#d83933' }, { name: S.name, state: st, color: '#005ea2' }, { name: 'United States', us: true, dashed: true, color: '#162e51' }]} />
        </div>
        <div className="grid g2" style={{ marginTop: 18 }}>
          <Panel title="Well-being profile" subtitle="Direction-adjusted national percentiles (100 = most favorable)">
            <Chart height={360} option={radarOption(RADAR_DIMS.map((d) => d.label), [
              { name: countyLabel(atlas, i), values: RADAR_DIMS.map((d) => goodPct(atlas, d.key, v(d.key)) || 0), color: '#005ea2' },
              { name: `${S.name} overall`, values: RADAR_DIMS.map((d) => stateAvgPct(d.key) || 0), color: '#e5a000' },
            ])} />
          </Panel>
          <Panel title="Location" subtitle={`${countyLabel(atlas, i)} within ${S.name}, colored by population`}>
            <USMap metric="population" state={st} highlight={[fips]} showLegend={false} />
          </Panel>
          <Panel title="Jobs by industry" subtitle="Employment by sector (BLS QCEW 2023; some sectors suppressed for privacy)">
            {ind && ind.some((x) => x > 0) ? <Chart height={320} option={pieOption(atlas.industries.map((name, j) => ({ name, value: ind[j] })).sort((a, b) => b.value - a.value), atlas.metricByKey.employment)} /> : <p className="muted">No industry data published.</p>}
          </Panel>
          <Panel title="Natural hazard expected annual loss" subtitle="Dollar loss per year by hazard (FEMA NRI)">
            {hz && hz.some((x) => x > 0) ? <Chart height={320} option={pieOption(atlas.hazards.map((name, j) => ({ name, value: hz[j] })).sort((a, b) => b.value - a.value).slice(0, 10), atlas.metricByKey.hazard_loss)} /> : <p className="muted">No hazard data.</p>}
          </Panel>
          <Panel title="Race and ethnicity"><Chart height={300} option={pieOption(race, undefined, '%')} /></Panel>
          <Panel title="Hazard risk scores" subtitle="FEMA risk score by hazard (0-100, higher = more risk)">
            <Chart height={300} option={{
              grid: { left: 8, right: 30, top: 8, bottom: 4, containLabel: true },
              tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
              xAxis: { type: 'value', max: 100 },
              yAxis: { type: 'category', data: hazardScores.map((h) => atlas.metricByKey[h.k].label.replace(' risk', '')).reverse(), axisLabel: { fontSize: 10 } },
              series: [{ type: 'bar', data: hazardScores.map((h) => ({ value: Math.round(h.v! * 10) / 10, itemStyle: { color: schemeFor(undefined, 'reds')(h.v! / 100) } })).reverse(), label: { show: true, position: 'right', fontSize: 10 } }],
            }} />
          </Panel>
          <Panel title="Age structure"><Chart height={260} option={pieOption(age.map((a) => ({ ...a, value: Math.round(a.value * 10) / 10 })), undefined, '%')} /></Panel>
          <Panel title="Most similar counties" subtitle="Nearest neighbors across 15 social, economic and environmental factors">
            <ol className="rank-list">
              {sim.map((s) => (
                <li key={s.j}><Link to={`/county/${atlas.counties.fips[s.j]}`}>{countyLabel(atlas, s.j)}</Link><b className="muted small">similarity {Math.round(100 / (1 + Math.sqrt(s.d)))}%</b></li>
              ))}
            </ol>
          </Panel>
        </div>
        <div style={{ height: 18 }} />
        {atlas.categories.map((c) => (
          <Panel key={c} title={c} className="" >
            <div className="metric-row head"><span>Indicator</span><span className="num">County</span><span className="num">{S.abbr}</span><span className="num">US</span><span>National percentile · state rank</span></div>
            {atlas.metrics.filter((mm) => mm.category === c).map((mm) => {
              const p = pct(atlas, mm.key, v(mm.key));
              const g = goodPct(atlas, mm.key, v(mm.key));
              const r = stateRank(mm.key);
              const col = mm.higherIsBetter === null ? '#1a4480' : g >= 66 ? '#008817' : g >= 33 ? '#e5a000' : '#d83933';
              return (
                <div className="metric-row" key={mm.key} title={mm.description}>
                  <Link to={`/explore/${mm.key}?st=${st}`}>{mm.label}</Link>
                  <span className="num"><b>{fmt(mm, v(mm.key), { compact: true })}</b></span>
                  <span className="num muted">{fmt(mm, S.values[mm.key], { compact: true })}</span>
                  <span className="num muted">{fmt(mm, atlas.us[mm.key], { compact: true })}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="pbar" style={{ flex: 1 }}><i style={{ width: `${Number.isFinite(p) ? p : 0}%`, background: col }} /></span>
                    <span className="small muted" style={{ whiteSpace: 'nowrap' }}>{Number.isFinite(p) ? `${Math.round(p)} · ${r.r}/${r.n}` : '—'}</span>
                  </span>
                </div>
              );
            })}
            <div style={{ height: 6 }} />
          </Panel>
        )).reduce<React.ReactNode[]>((acc, el, k) => (k ? [...acc, <div key={'s' + k} style={{ height: 14 }} />, el] : [el]), [])}
      </div>
    </>
  );
}
