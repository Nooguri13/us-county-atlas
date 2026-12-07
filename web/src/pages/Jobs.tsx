import { useMemo, useState } from 'react';
import { useAtlas } from '../lib/data';
import TopicPage from '../components/TopicPage';
import Panel from '../components/Panel';
import Chart from '../components/Chart';
import { StateSelect } from '../components/Pickers';
import { histOption, pieOption, rankedOption, scatterOption, topCounties } from '../lib/charts';

export default function Jobs() {
  const { atlas } = useAtlas();
  const [st, setSt] = useState<string | null>(null);
  const all = useMemo(() => atlas.counties.fips.map((_, i) => i), [atlas]);
  const big = useMemo(() => all.filter((i) => (atlas.counties.values.employment[i] ?? 0) >= 50000), [atlas, all]);
  const industry = useMemo(() => atlas.industries.map((name, j) => ({ name, value: all.filter((i) => !st || atlas.stateOf[i] === st).reduce((t, i) => t + (atlas.counties.industryEmp[i]?.[j] ?? 0), 0) })).sort((a, b) => b.value - a.value), [atlas, all, st]);
  const growth = topCounties(atlas, 'job_growth', big, 12);
  const stack = useMemo(() => {
    const top = atlas.stateList.slice().sort((a, b) => (atlas.states[b].values.employment ?? 0) - (atlas.states[a].values.employment ?? 0)).slice(0, 12);
    return { top, series: atlas.industries.map((name, j) => ({ name, type: 'bar' as const, stack: 'x', data: top.map((s) => { const ids = all.filter((i) => atlas.stateOf[i] === s); const tot = ids.reduce((t, i) => t + (atlas.counties.industryEmp[i]?.reduce((a, b) => a + b, 0) ?? 0), 0); return Math.round((ids.reduce((t, i) => t + (atlas.counties.industryEmp[i]?.[j] ?? 0), 0) / tot) * 1000) / 10; }) })) };
  }, [atlas, all]);
  return (
    <TopicPage eyebrow="Topic · Jobs & economy" title="Jobs, pay and the economy" lede="Employment, establishments, average pay and job growth from the Bureau of Labor Statistics, plus income, poverty and unemployment for every county." keys={['avg_pay', 'job_growth', 'employment', 'establishments', 'unemployment', 'income', 'child_poverty', 'income_inequality', 'gender_pay_gap', 'disconnected_youth', 'child_care_cost']} kpis={['employment', 'establishments', 'avg_pay', 'job_growth', 'unemployment', 'income']}>
      <Panel title="Jobs by industry" actions={<StateSelect value={st} onChange={setSt} label="" />}><Chart option={pieOption(industry, atlas.metricByKey.employment)} height={340} /></Panel>
      <Panel title="Fastest job growth, 2022 to 2023" subtitle="Counties with at least 50,000 jobs"><Chart option={rankedOption(growth.labels, growth.values, atlas.metricByKey.job_growth, 'bar', '#008817')} height={340} /></Panel>
      <Panel title="Distribution of average annual pay"><Chart option={histOption(atlas.counties.values.avg_pay, atlas.metricByKey.avg_pay)} height={300} /></Panel>
      <Panel title="Income vs. high school completion" subtitle={`r = ${scatterOption(atlas, 'hs_completion', 'income', all).r.toFixed(2)}`}><Chart option={scatterOption(atlas, 'hs_completion', 'income', all).option} height={300} /></Panel>
      <Panel className="span2" title="Industry mix in the 12 largest state economies" subtitle="Share of jobs by sector (%)">
        <Chart height={380} option={{ legend: { bottom: 0, type: 'scroll' }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: any) => v + '%' }, grid: { left: 8, right: 8, top: 10, bottom: 40, containLabel: true }, xAxis: { type: 'category', data: stack.top.map((s) => atlas.states[s].abbr) }, yAxis: { type: 'value', max: 100 }, color: ['#4d8055', '#c05600', '#5c6b7a', '#005ea2', '#7d4fb3', '#e5a000', '#0096a6', '#d83933', '#e05aa0', '#b38c00', '#1a4480'], series: stack.series }} />
      </Panel>
    </TopicPage>
  );
}
