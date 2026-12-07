import { useMemo } from 'react';
import { countyLabel, useAtlas } from '../lib/data';
import TopicPage from '../components/TopicPage';
import Panel from '../components/Panel';
import Chart from '../components/Chart';
import { pieOption, rankedOption, topCounties } from '../lib/charts';

export default function Environment() {
  const { atlas } = useAtlas();
  const all = useMemo(() => atlas.counties.fips.map((_, i) => i), [atlas]);
  const hazardTotals = useMemo(() => {
    const t = atlas.hazards.map(() => 0);
    atlas.counties.hazardLoss.forEach((r) => r?.forEach((v, j) => (t[j] += v)));
    return atlas.hazards.map((name, j) => ({ name, value: t[j] })).sort((a, b) => b.value - a.value);
  }, [atlas]);
  const fireLoss = topCounties(atlas, 'wildfire_loss', all, 12);
  const water = useMemo(() => {
    const v = atlas.counties.values.water_violations;
    const yes = v.filter((x) => x === 100).length, no = v.filter((x) => x === 0).length;
    return [{ name: 'Violation reported', value: yes, itemStyle: { color: '#d83933' } }, { name: 'No violation', value: no, itemStyle: { color: '#0096a6' } }, { name: 'No data', value: atlas.n - yes - no, itemStyle: { color: '#d0d4d9' } }];
  }, [atlas]);
  const wildByState = useMemo(() => atlas.stateList.map((s) => ({ name: atlas.states[s].name, value: atlas.states[s].values.wildfire_loss ?? 0 })).sort((a, b) => b.value - a.value).slice(0, 10), [atlas]);
  return (
    <TopicPage eyebrow="Topic · Fire & environment" title="Wildfire, natural hazards and pollution" lede="FEMA risk scores for wildfire and 13 other natural hazards, expected annual dollar losses, fine-particle air pollution and drinking water violations for every county." keys={['wildfire_risk', 'wildfire_loss', 'hazard_risk', 'hazard_loss', 'pm25', 'water_violations', 'hrcn_risk', 'trnd_risk', 'ifld_risk', 'erqk_risk', 'hwav_risk', 'drgt_risk', 'social_vulnerability', 'resilience']} kpis={['wildfire_loss', 'hazard_loss', 'pm25', 'water_violations']}>
      <Panel title="Expected annual loss by hazard" subtitle="All counties, dollars per year"><Chart option={pieOption(hazardTotals.slice(0, 12), atlas.metricByKey.hazard_loss)} height={340} /></Panel>
      <Panel title="Wildfire losses: top 10 states" subtitle="Expected annual wildfire loss"><Chart option={rankedOption(wildByState.map((d) => d.name), wildByState.map((d) => d.value), atlas.metricByKey.wildfire_loss, 'rose')} height={340} /></Panel>
      <Panel title="Counties with the largest expected wildfire losses"><Chart option={rankedOption(fireLoss.labels, fireLoss.values, atlas.metricByKey.wildfire_loss, 'bar', '#c05600')} height={340} /></Panel>
      <Panel title="Drinking water violations" subtitle="Counties with a health-based violation in community water systems"><Chart option={pieOption(water, undefined, 'counties')} height={340} /></Panel>
      <Panel className="span2" title="Hazard profile by region" subtitle="Population-weighted FEMA risk score (0-100) per hazard">
        <Chart height={360} option={(() => {
          const keys = ['wildfire_risk', 'hrcn_risk', 'trnd_risk', 'ifld_risk', 'erqk_risk', 'hwav_risk', 'drgt_risk', 'wntw_risk', 'hail_risk', 'cwav_risk'];
          const data: number[][] = [];
          atlas.regionNames.forEach((r, ri) => keys.forEach((k, ki) => {
            const ids = all.filter((i) => atlas.regionOf[i] === r && atlas.counties.values[k][i] !== null);
            const pop = ids.reduce((t, i) => t + (atlas.counties.values.population[i] ?? 0), 0);
            data.push([ki, ri, Math.round(ids.reduce((t, i) => t + atlas.counties.values[k][i]! * (atlas.counties.values.population[i] ?? 0), 0) / pop)]);
          }));
          return { tooltip: { formatter: (p: any) => `${atlas.regionNames[p.data[1]]} · ${atlas.metricByKey[keys[p.data[0]]].label}: <b>${p.data[2]}</b>` }, grid: { left: 8, right: 8, top: 8, bottom: 60, containLabel: true }, xAxis: { type: 'category', data: keys.map((k) => atlas.metricByKey[k].label.replace(' risk', '')) }, yAxis: { type: 'category', data: atlas.regionNames }, visualMap: { min: 20, max: 100, orient: 'horizontal', left: 'center', bottom: 0, inRange: { color: ['#fff5eb', '#fd8d3c', '#a63603'] } }, series: [{ type: 'heatmap', data, label: { show: true } }] };
        })()} />
      </Panel>
    </TopicPage>
  );
}
