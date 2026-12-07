import { Link } from 'react-router-dom';
import { useAtlas } from '../lib/data';
import Panel, { PageHeader } from '../components/Panel';
import AuthorCard from '../components/AuthorCard';

const SOURCES = [
  ['County Health Rankings 2025', '40+ health, safety and social indicators for every county'],
  ['FEMA National Risk Index', '18 natural hazards: risk scores and expected annual losses'],
  ['BLS QCEW 2023', 'Employment, establishments, pay and industry mix'],
  ['BLS LAUS 1990–2024', 'County unemployment, 35 years'],
  ['BEA Regional Accounts 1969–2025', 'Personal income and jobs, 57 years'],
  ['Census population estimates 1970–2024', 'Every county, every year'],
  ['Census ACS 2019–2023 + CDC PLACES', '32 indicators for 10,216 cities and towns'],
  ['NHTSA FARS 1975–2023', 'Every fatal traffic crash, aggregated by county'],
];
const STACK = [['React 19 + TypeScript', 'UI, routing, 22 pages'], ['Vite', 'Build and code-splitting'], ['ECharts', '15+ chart types incl. bar race, treemap, radar'], ['D3 + TopoJSON', '2D maps, projections, zoom'], ['Three.js (WebGL)', '3D county columns, 10K city spikes, fly-through'], ['Python', 'ETL pipelines for 8 sources'], ['Canvas API', 'PNG infographic generator'], ['In-browser stats', 'Pearson, OLS regression, k-means, kNN similarity']];
const CHALLENGES = [
  ['Joining 8 sources at 3 geographic levels', 'Reconciled FIPS codes, renamed counties (Miami-Dade, Oglala Lakota), Connecticut planning regions and BEA Virginia city combos.'],
  ['Messy historical files', 'Parsed 1970s–1990s Census fixed-width text where long county names wrap onto a second line, then validated year-over-year continuity.'],
  ['Placing 10,216 cities on a custom projection', 'Fit a per-state affine transform from lon/lat to projected county centroids, so city points line up on both 2D and 3D maps.'],
  ['Rendering 3,144 polygons in 3D without a GPU', 'Extruded geometry with animated heights; 10K cities drawn as one InstancedMesh with GPU picking.'],
  ['Fast with 1.7M data points', 'Columnar JSON, lazy-loaded city and time-series files, memoized percentiles and per-route code splitting.'],
];

export default function CaseStudy() {
  const { atlas } = useAtlas();
  return (
    <>
      <div className="rc-top"><PageHeader eyebrow="Case study" title="How I built the US County Atlas">A solo, end-to-end data product: from raw government files to an interactive atlas with maps, 3D, trends, rankings and an assistant. Designed and built by Sai Rithwik Nooguri.</PageHeader></div>
      <div className="container section">
        <div className="cs-stats">
          {[[atlas.n.toLocaleString(), 'counties'], ['10,216', 'cities & towns'], ['120', 'indicators'], ['1.7M', 'data points'], ['57', 'years of history'], ['8', 'official sources'], ['22', 'pages'], ['15+', 'chart types']].map(([b, s]) => <div key={s}><b>{b}</b><span>{s}</span></div>)}
        </div>
        <Panel title="Architecture" subtitle="Static-first: Python ETL produces compact JSON; the React app does all analysis in the browser">
          <div className="cs-flow">
            {[['8 public sources', 'Census · BEA · BLS · CDC · FEMA · NHTSA · CHR'], ['Python ETL', 'build_data · build_timeseries · build_places'], ['Columnar JSON', 'atlas.json · places.json · ts/*.json · TopoJSON'], ['React + TypeScript', 'Routing, state in URL, lazy loading'], ['Visual layer', 'D3 maps · ECharts · Three.js 3D · Canvas'], ['Analytics', 'Percentiles · grades · regression · k-means · matching']].map(([t, d], k, arr) => <div key={t} className="cs-node"><b>{t}</b><small>{d}</small>{k < arr.length - 1 && <i>→</i>}</div>)}
          </div>
        </Panel>
        <div className="grid g2" style={{ marginTop: 18 }}>
          <Panel title="Data sources"><ul className="cs-list">{SOURCES.map(([t, d]) => <li key={t}><b>{t}</b><span>{d}</span></li>)}</ul></Panel>
          <Panel title="Tech stack"><ul className="cs-list">{STACK.map(([t, d]) => <li key={t}><b>{t}</b><span>{d}</span></li>)}</ul></Panel>
        </div>
        <div style={{ height: 18 }} />
        <Panel title="Engineering challenges solved"><div className="cs-ch">{CHALLENGES.map(([t, d], k) => <div key={t}><span>{k + 1}</span><b>{t}</b><p>{d}</p></div>)}</div></Panel>
        <div style={{ height: 18 }} />
        <Panel title="Feature tour">
          <div className="cs-links">{[['/match', 'Find your place'], ['/compare', 'Head-to-head compare'], ['/3d?tour=1', '3D fly-through'], ['/trends', 'Bar chart race & trends'], ['/report-card', 'State report card'], ['/disasters', 'Disaster explorer'], ['/leaderboard?lv=city', 'City leaderboards'], ['/play', 'Higher or Lower'], ['/present', 'Presentation mode'], ['/data', 'Open data']].map(([to, l]) => <Link key={to} className="btn ghost" to={to}>{l}</Link>)}</div>
        </Panel>
        <div style={{ height: 18 }} />
        <AuthorCard />
      </div>
    </>
  );
}
