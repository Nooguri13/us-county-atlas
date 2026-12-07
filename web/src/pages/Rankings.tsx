import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { countyLabel, scopeIdx, scopeName, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import Panel, { PageHeader, Segmented } from '../components/Panel';
import { StateSelect, slug } from '../components/Pickers';
import Chart from '../components/Chart';
import { rankedOption, topCounties } from '../lib/charts';
import { compositeScores, goodPct } from '../lib/derived';
import { schemeFor } from '../lib/colors';
import FilterBar from '../components/FilterBar';
import { applyFilters, useFilters } from '../lib/filters';

export default function Rankings() {
  const { atlas } = useAtlas();
  const [st, setSt] = useState<string | null>(null);
  const [dir, setDir] = useState<'desc' | 'asc'>('desc');
  const [cat, setCat] = useState('All');
  const [minPop, setMinPop] = useState(0);
  const [flt, setFlt] = useFilters();
  const base = useMemo(() => scopeIdx(atlas, st).filter((i) => (atlas.counties.values.population[i] ?? 0) >= minPop), [atlas, st, minPop]);
  const idx = useMemo(() => applyFilters(atlas, flt, base), [atlas, flt, base]);
  const metrics = atlas.featured.filter((m) => cat === 'All' || m.category === cat);
  const comp = useMemo(() => compositeScores(atlas), [atlas]);
  const compRank = useMemo(() => {
    const list = idx.filter((i) => comp[i] !== null && (atlas.counties.values.population[i] ?? 0) >= Math.max(minPop, 10000)).sort((a, b) => comp[b]! - comp[a]!);
    return { best: list.slice(0, 10), worst: list.slice(-10).reverse() };
  }, [idx, comp, atlas, minPop]);
  const stateComp = useMemo(() => {
    const keys = atlas.featured.filter((m) => m.higherIsBetter !== null).map((m) => m.key);
    return atlas.stateList
      .map((s) => {
        const ps = keys.map((k) => goodPct(atlas, k, atlas.states[s].values[k])).filter((x) => Number.isFinite(x));
        return { s, v: ps.reduce((a, b) => a + b, 0) / ps.length };
      })
      .sort((a, b) => b.v - a.v);
  }, [atlas]);

  return (
    <>
      <PageHeader eyebrow="Rankings" title="Top 10 counties for every factor">
        The 10 highest (or lowest) counties for each of the 20 headline factors, plus an overall well-being score that combines them.
      </PageHeader>
      <div className="container section">
        <Panel>
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <StateSelect value={st} onChange={setSt} />
            <label className="field"><span>Order</span>
              <Segmented value={dir} onChange={setDir} options={[{ value: 'desc', label: 'Highest first' }, { value: 'asc', label: 'Lowest first' }]} />
            </label>
            <label className="field"><span>Category</span>
              <select value={cat} onChange={(e) => setCat(e.target.value)}>
                <option>All</option>
                {atlas.categories.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="field"><span>Minimum population</span>
              <select value={minPop} onChange={(e) => setMinPop(Number(e.target.value))}>
                {[0, 10000, 50000, 100000, 500000, 1000000].map((p) => <option key={p} value={p}>{p ? p.toLocaleString() + '+' : 'Any size'}</option>)}
              </select>
            </label>
          </div>
          <FilterBar f={flt} onChange={setFlt} matched={idx.length} total={base.length} />
        </Panel>

        <div className="grid g2" style={{ marginTop: 18 }}>
          <Panel title="Overall well-being: top 10 counties" subtitle={`Average of direction-adjusted national percentiles across ${atlas.featured.filter((m) => m.higherIsBetter !== null).length} factors (counties with 10,000+ residents)`}>
            <Chart option={rankedOption(compRank.best.map((i) => countyLabel(atlas, i)), compRank.best.map((i) => comp[i]!), { ...atlas.metricByKey.hazard_risk, label: 'Score' }, 'bar', '#008817')} height={320} />
          </Panel>
          <Panel title="Overall well-being: bottom 10 counties" subtitle="Counties facing the most combined challenges">
            <Chart option={rankedOption(compRank.worst.map((i) => countyLabel(atlas, i)), compRank.worst.map((i) => comp[i]!), { ...atlas.metricByKey.hazard_risk, label: 'Score' }, 'bar', '#d83933')} height={320} />
          </Panel>
          <Panel className="span2" title="State well-being ranking" subtitle="Same composite method applied to state-level figures">
            <Chart
              height={300}
              option={{
                grid: { left: 8, right: 8, top: 20, bottom: 4, containLabel: true },
                tooltip: { trigger: 'axis', formatter: (p: any) => `<b>${atlas.states[stateComp[p[0].dataIndex].s].name}</b><br/>Score ${p[0].value.toFixed(1)} · Rank ${p[0].dataIndex + 1}` },
                xAxis: { type: 'category', data: stateComp.map((x) => atlas.states[x.s].abbr), axisLabel: { interval: 0, rotate: 90, fontSize: 9 } },
                yAxis: { type: 'value', min: 0, max: 100 },
                series: [{ type: 'bar', data: stateComp.map((x) => ({ value: x.v, itemStyle: { color: schemeFor(undefined, 'spectral')(x.v / 100) } })) }],
              }}
            />
          </Panel>
        </div>

        <h2 style={{ marginTop: 30 }}>Top 10 by factor · {scopeName(atlas, st)}</h2>
        <div className="grid g4">
          {metrics.map((m) => {
            const t = topCounties(atlas, m.key, idx, 10, dir);
            return (
              <Panel key={m.key} className={`cat-${slug(m.category)}`} title={<Link to={`/explore/${m.key}${st ? '?st=' + st : ''}`}>{m.label}</Link>} subtitle={<span className={`badge cat`}>{m.category}</span>}>
                <ol className="rank-list">
                  {t.idx.map((i, r) => (
                    <li key={i}><Link to={`/county/${atlas.counties.fips[i]}`}>{countyLabel(atlas, i)}</Link><b>{fmt(m, t.values[r], { compact: true })}</b></li>
                  ))}
                  {!t.idx.length && <li className="muted">No data in this area</li>}
                </ol>
              </Panel>
            );
          })}
        </div>
      </div>
    </>
  );
}
