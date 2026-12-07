import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import Panel, { PageHeader } from '../components/Panel';
import CountySearch from '../components/CountySearch';
import Chart from '../components/Chart';
import USMap from '../components/USMap';
import { radarOption } from '../lib/charts';
import { RADAR_DIMS, goodPct } from '../lib/derived';
import { PALETTE } from '../lib/colors';

export default function CompareMulti() {
  const { atlas } = useAtlas();
  const [sp, setSp] = useSearchParams();
  const sel = (sp.get('c') || '06037,17031,48201,04013').split(',').filter((f) => atlas.index[f] !== undefined).slice(0, 5);
  const setSel = (l: string[]) => setSp({ c: l.join(',') }, { replace: true });
  const [keys, setKeys] = useState<string[]>(['income', 'unemployment', 'crash_deaths', 'life_expectancy', 'pm25', 'wildfire_risk']);
  const idx = sel.map((f) => atlas.index[f]);
  const barOpt = useMemo(() => ({
    legend: { bottom: 0 },
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    grid: { left: 8, right: 8, top: 16, bottom: 40, containLabel: true },
    xAxis: { type: 'category' as const, data: keys.map((k) => atlas.metricByKey[k].label), axisLabel: { interval: 0, fontSize: 10, width: 90, overflow: 'break' as const } },
    yAxis: { type: 'value' as const, max: 100, name: 'National percentile' },
    color: PALETTE,
    series: idx.map((i) => ({ name: countyLabel(atlas, i), type: 'bar' as const, data: keys.map((k) => Math.round(goodPct(atlas, k, atlas.counties.values[k][i]) || 0)) })),
  }), [idx, keys, atlas]);

  return (
    <>
      <PageHeader eyebrow="Compare" title="Compare counties side by side">
        Add up to five counties to compare them on every factor. Scores are national percentiles adjusted so that 100 is always the most favorable.
      </PageHeader>
      <div className="container section">
        <Panel>
          <div className="toolbar" style={{ alignItems: 'center', marginBottom: 0 }}>
            <div style={{ width: 340 }}>{sel.length < 5 && <CountySearch placeholder="Add a county…" onPick={(f) => !sel.includes(f) && setSel([...sel, f])} />}</div>
            {sel.map((f, k) => (
              <span key={f} className="tag" style={{ borderLeft: `4px solid ${PALETTE[k]}` }}>
                <Link to={`/county/${f}`}>{countyLabel(atlas, atlas.index[f])}</Link>
                <button onClick={() => setSel(sel.filter((x) => x !== f))} style={{ border: 0, background: 'none', cursor: 'pointer' }} aria-label="Remove">✕</button>
              </span>
            ))}
          </div>
        </Panel>
        <div className="grid g2" style={{ marginTop: 18 }}>
          <Panel title="Well-being radar"><Chart height={400} option={radarOption(RADAR_DIMS.map((d) => d.label), idx.map((i, k) => ({ name: countyLabel(atlas, i), values: RADAR_DIMS.map((d) => goodPct(atlas, d.key, atlas.counties.values[d.key][i]) || 0), color: PALETTE[k] })))} /></Panel>
          <Panel title="Where they are"><USMap metric="population" highlight={sel} showLegend={false} /></Panel>
          <Panel className="span2" title="Selected factors" subtitle="Click factors below to add or remove them"
            actions={null}>
            <div className="chips" style={{ marginBottom: 10 }}>
              {atlas.featured.map((m) => (
                <button key={m.key} className={`chip ${keys.includes(m.key) ? 'on' : ''}`} onClick={() => setKeys(keys.includes(m.key) ? keys.filter((k) => k !== m.key) : [...keys, m.key])}>{m.label}</button>
              ))}
            </div>
            <Chart height={380} option={barOpt} />
          </Panel>
        </div>
        <div style={{ height: 18 }} />
        <Panel title="Full comparison table">
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>Indicator</th>{idx.map((i, k) => <th key={i} className="num" style={{ color: PALETTE[k] }}>{countyLabel(atlas, i)}</th>)}<th className="num">US</th></tr></thead>
              <tbody>
                {atlas.categories.flatMap((c) => [
                  <tr key={c}><td colSpan={idx.length + 2} style={{ fontWeight: 800, background: '#f3f5f8' }}>{c}</td></tr>,
                  ...atlas.metrics.filter((m) => m.category === c).map((m) => {
                    const vals = idx.map((i) => atlas.counties.values[m.key][i]);
                    const valid = vals.filter((x): x is number => x !== null);
                    const best = m.higherIsBetter === null || !valid.length ? null : m.higherIsBetter ? Math.max(...valid) : Math.min(...valid);
                    return (
                      <tr key={m.key}>
                        <td><Link to={`/explore/${m.key}`}>{m.label}</Link></td>
                        {vals.map((x, k) => <td key={k} className="num" style={{ fontWeight: x === best && valid.length > 1 ? 800 : 400, color: x === best && valid.length > 1 ? '#008817' : undefined }}>{fmt(m, x, { compact: true })}</td>)}
                        <td className="num muted">{fmt(m, atlas.us[m.key], { compact: true })}</td>
                      </tr>
                    );
                  }),
                ])}
              </tbody>
            </table>
          </div>
          <p className="note">Bold green marks the most favorable value in each row.</p>
        </Panel>
      </div>
    </>
  );
}
