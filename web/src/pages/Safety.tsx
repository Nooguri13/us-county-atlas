import { useMemo } from 'react';
import { useAtlas } from '../lib/data';
import TopicPage from '../components/TopicPage';
import Panel from '../components/Panel';
import Chart from '../components/Chart';
import { pieOption, scatterOption } from '../lib/charts';

const CAUSES = [['crash_deaths', 'Motor vehicle crashes'], ['overdose', 'Drug overdoses'], ['suicides', 'Suicides'], ['homicides', 'Homicides']] as const;

export default function Safety() {
  const { atlas } = useAtlas();
  const all = useMemo(() => atlas.counties.fips.map((_, i) => i), [atlas]);
  const deaths = useMemo(() => CAUSES.map(([k, name]) => ({ name, value: Math.round(((atlas.us[k] ?? 0) * (atlas.us.population ?? 0)) / 1e5) })), [atlas]);
  const regionCrash = useMemo(() => atlas.regionNames.map((r) => {
    const ss = atlas.stateList.filter((s) => atlas.states[s].region === r);
    const pop = ss.reduce((t, s) => t + (atlas.states[s].values.population ?? 0), 0);
    return CAUSES.map(([k]) => ss.reduce((t, s) => t + (atlas.states[s].values[k] ?? 0) * (atlas.states[s].values.population ?? 0), 0) / pop);
  }), [atlas]);
  const ruralBands = useMemo(() => {
    const bands = [[0, 20, 'Urban (<20% rural)'], [20, 50, 'Mixed (20-50%)'], [50, 80, 'Mostly rural (50-80%)'], [80, 101, 'Rural (80%+)']] as const;
    return bands.map(([lo, hi, label]) => {
      const ids = all.filter((i) => { const r = atlas.counties.values.pct_rural[i]; return r !== null && r >= lo && r < hi && atlas.counties.values.crash_deaths[i] !== null; });
      const pop = ids.reduce((t, i) => t + (atlas.counties.values.population[i] ?? 0), 0);
      return { label, v: ids.reduce((t, i) => t + atlas.counties.values.crash_deaths[i]! * (atlas.counties.values.population[i] ?? 0), 0) / pop };
    });
  }, [atlas, all]);
  return (
    <TopicPage eyebrow="Topic · Accidents & safety" title="Accidents, injuries and public safety" lede="Traffic crash deaths, injury deaths, overdoses, homicides, firearm deaths and suicides for every county, with rates per 100,000 residents." keys={['crash_deaths', 'injury_deaths', 'overdose', 'homicides', 'firearm_fatalities', 'suicides', 'alcohol_driving', 'traffic_volume', 'long_commute']} kpis={['crash_deaths', 'injury_deaths', 'overdose', 'homicides', 'firearm_fatalities', 'alcohol_driving']}>
      <Panel title="Estimated deaths per year by cause" subtitle="National rate × population"><Chart option={pieOption(deaths, undefined, 'deaths')} height={320} /></Panel>
      <Panel title="Death rates by region" subtitle="Per 100,000 residents">
        <Chart height={320} option={{ legend: { bottom: 0 }, tooltip: { trigger: 'axis', valueFormatter: (v: any) => Number(v).toFixed(1) }, grid: { left: 8, right: 8, top: 16, bottom: 36, containLabel: true }, xAxis: { type: 'category', data: atlas.regionNames }, yAxis: { type: 'value' }, color: ['#d83933', '#7d4fb3', '#5c6b7a', '#e5a000'], series: CAUSES.map(([, name], j) => ({ name, type: 'bar', data: regionCrash.map((r) => Math.round(r[j] * 10) / 10) })) }} />
      </Panel>
      <Panel title="Rural roads are deadlier" subtitle="Crash deaths per 100,000 by how rural the county is">
        <Chart height={300} option={{ tooltip: { trigger: 'axis', valueFormatter: (v: any) => Number(v).toFixed(1) }, grid: { left: 8, right: 8, top: 20, bottom: 4, containLabel: true }, xAxis: { type: 'category', data: ruralBands.map((b) => b.label), axisLabel: { fontSize: 10, interval: 0 } }, yAxis: { type: 'value' }, series: [{ type: 'bar', data: ruralBands.map((b) => Math.round(b.v * 10) / 10), itemStyle: { color: '#d83933', borderRadius: [4, 4, 0, 0] }, label: { show: true, position: 'top' } }] }} />
      </Panel>
      <Panel title="Crash deaths vs. rural share" subtitle={`Correlation r = ${scatterOption(atlas, 'pct_rural', 'crash_deaths', all).r.toFixed(2)}`}><Chart option={scatterOption(atlas, 'pct_rural', 'crash_deaths', all).option} height={300} /></Panel>
    </TopicPage>
  );
}
