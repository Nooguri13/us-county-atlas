import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { clean } from '../lib/stats';
import Panel, { PageHeader } from '../components/Panel';
import AuthorCard from '../components/AuthorCard';

const SOURCES = [
  { name: 'County Health Rankings & Roadmaps, 2025 release', org: 'University of Wisconsin Population Health Institute', url: 'https://www.countyhealthrankings.org/health-data/methodology-and-sources/data-documentation', d: 'Population, demographics, health outcomes, crash and injury deaths, air pollution, income, education, housing and more. Each measure compiles federal sources such as CDC, Census ACS, EPA and BLS.' },
  { name: 'National Risk Index', org: 'Federal Emergency Management Agency (FEMA)', url: 'https://hazards.fema.gov/nri/', d: 'Risk scores and expected annual losses for wildfire and 17 other natural hazards, plus social vulnerability and community resilience.' },
  { name: 'Quarterly Census of Employment and Wages, 2023 annual averages', org: 'U.S. Bureau of Labor Statistics', url: 'https://www.bls.gov/cew/', d: 'Employment, establishments, average annual pay, job growth and industry mix.' },
  { name: 'Gazetteer files and cartographic boundaries, 2023', org: 'U.S. Census Bureau', url: 'https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html', d: 'County land area (for population density) and county boundaries for the maps, including Connecticut planning regions.' },
];

export default function About() {
  const { atlas } = useAtlas();
  const [q, setQ] = useState('');
  return (
    <>
      <PageHeader eyebrow="Data & methods" title="About the US County Atlas">
        An independent project created by <b>Sai Rithwik Nooguri</b> to make county-level public data easy to explore. It is not affiliated with or endorsed by any government agency.
      </PageHeader>
      <div className="container section">
        <AuthorCard />
        <div style={{ height: 18 }} />
        <div className="grid g2">
          <Panel title="Sources">
            {SOURCES.map((s) => (
              <div key={s.name} style={{ marginBottom: 14 }}>
                <a href={s.url} target="_blank" rel="noreferrer"><b>{s.name}</b></a>
                <div className="small muted">{s.org}</div>
                <div className="small">{s.d}</div>
              </div>
            ))}
          </Panel>
          <Panel title="Methods">
            <p className="small"><b>Coverage.</b> {atlas.n.toLocaleString()} counties and county-equivalents in the 50 states and DC. Some indicators are suppressed for small counties to protect privacy or reliability; those appear as “no data”.</p>
            <p className="small"><b>Maps.</b> Counties are shaded in seven quantile classes so each color holds about the same number of counties. Red-to-yellow scales mean higher is worse; green-to-blue scales mean higher is better.</p>
            <p className="small"><b>State and national figures.</b> Published state figures where available; otherwise sums (for counts) or population-weighted averages of counties.</p>
            <p className="small"><b>Percentiles and well-being score.</b> Each county’s national percentile is flipped where lower is better, so 100 is always most favorable. The well-being score averages these percentiles across the {atlas.featured.filter((m) => m.higherIsBetter !== null).length} directional headline factors.</p>
            <p className="small"><b>AI insights.</b> Plain-English questions are matched to indicators, states and ranking direction. Archetypes use k-means clustering on standardized headline factors. Life expectancy over- and under-performers come from an ordinary least squares model. All computation runs in the browser.</p>
            <p className="small"><b>Caution.</b> Indicators come from different years (generally 2018–2023) and some are survey-based estimates with margins of error. Correlations do not imply causation.</p>
          </Panel>
        </div>
        <div style={{ height: 18 }} />
        <Panel title={`All ${atlas.metrics.length} indicators`} actions={<input type="search" placeholder="Search indicators…" value={q} onChange={(e) => setQ(e.target.value)} style={{ padding: '7px 10px', border: '1px solid #c6cace', borderRadius: 6, font: 'inherit' }} />}>
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>Indicator</th><th>Category</th><th>Definition</th><th>Source</th><th className="num">US</th><th className="num">Counties</th></tr></thead>
              <tbody>
                {atlas.metrics.filter((m) => !q || (m.label + m.description + m.category).toLowerCase().includes(q.toLowerCase())).map((m) => (
                  <tr key={m.key}>
                    <td><Link to={`/explore/${m.key}`}>{m.label}</Link>{m.featured && <span className="badge" style={{ marginLeft: 6 }}>Top 20</span>}</td>
                    <td className="small">{m.category}</td>
                    <td className="small">{m.description}</td>
                    <td className="small muted">{m.source}</td>
                    <td className="num">{fmt(m, atlas.us[m.key], { compact: true })}</td>
                    <td className="num">{clean(atlas.counties.values[m.key]).length.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  );
}
