import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { gradeColor, letter, LETTERS, stateGrades } from '../lib/grades';
import Panel, { PageHeader, Segmented } from '../components/Panel';
import USMap from '../components/USMap';
import Chart from '../components/Chart';
import { StateShare } from '../components/ShareButtons';

export function GradeBadge({ score, size = 'm' }: { score: number; size?: 's' | 'm' | 'l' }) {
  const l = letter(score);
  return <span className={`grade g-${size}`} style={{ background: gradeColor(l) }}>{l}</span>;
}

export default function ReportCard() {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const { grades, cats, keys } = stateGrades(atlas);
  const [by, setBy] = useState<string>('overall');
  const [sortCat, setSortCat] = useState<string>('overall');
  const scoreOf = (s: string, c = by) => (c === 'overall' ? grades[s].overall : grades[s].cats[c]);
  const order = useMemo(() => atlas.stateList.slice().sort((a, b) => scoreOf(b, sortCat) - scoreOf(a, sortCat)), [atlas, sortCat, grades]);
  const cat = useMemo(() => ({
    colors: atlas.counties.fips.map((_, i) => gradeColor(letter(scoreOf(atlas.stateOf[i])))),
    legend: ['A', 'B', 'C', 'D', 'F'].map((g) => ({ label: g, color: gradeColor(g) })),
    label: (i: number) => { const s = atlas.stateOf[i]; return `${atlas.states[s].name}: ${letter(scoreOf(s))} (rank ${by === 'overall' ? grades[s].rank : grades[s].catRank[by]} of 51)`; }
  }), [atlas, by, grades]);
  const dist = useMemo(() => ['A', 'B', 'C', 'D', 'F'].map((g) => ({ g, n: atlas.stateList.filter((s) => letter(scoreOf(s))[0] === g).length })), [atlas, by]);
  const best = order[0], worst = order[order.length - 1];

  return (
    <>
      <div className="rc-top"><PageHeader eyebrow="State report card" title="America's report card: every state graded">
        Each state gets a letter grade on {keys.length} factors where higher or lower is clearly better, grouped into {cats.length} subjects. Grades are relative: A+ means the best in the nation, F means bottom of the class.
      </PageHeader></div>
      <div className="container section">
        <div className="rc-podium">
          {order.slice(0, 3).map((s, k) => (
            <Link key={s} to={`/state/${s}`} className={`rc-pod p${k + 1}`}>
              <span className="pos">#{k + 1}</span><GradeBadge score={scoreOf(s, sortCat)} size="l" /><b>{atlas.states[s].name}</b><small>{sortCat === 'overall' ? 'Overall' : sortCat}</small>
            </Link>
          ))}
          <div className="rc-summary">
            <div><span>Top of the class</span><b>{atlas.states[best].name}</b></div>
            <div><span>Most room to improve</span><b>{atlas.states[worst].name}</b></div>
            <div className="rc-dist">{dist.map((d) => <span key={d.g} style={{ background: gradeColor(d.g), flex: d.n || 0.001 }}>{d.n > 0 && `${d.g} ${d.n}`}</span>)}</div>
          </div>
        </div>

        <div className="grid g-map" style={{ marginTop: 18 }}>
          <Panel title={`Grade map: ${by === 'overall' ? 'overall' : by}`} subtitle="Hover a state for its grade and rank; click to open its profile"
            actions={<select value={by} onChange={(e) => setBy(e.target.value)}><option value="overall">Overall</option>{cats.map((c) => <option key={c} value={c}>{c}</option>)}</select>}>
            <USMap metric="population" categorical={cat} onSelect={(id) => nav(`/state/${id.length === 2 ? id : id.slice(0, 2)}`)} />
          </Panel>
          <Panel title="Class ranking" subtitle={`All 51 states by ${by === 'overall' ? 'overall' : by.toLowerCase()} score, colored by grade`}>
            {(() => { const l = atlas.stateList.slice().sort((x, y) => scoreOf(x) - scoreOf(y));
              return <Chart height={720} onClick={(p) => { const s2 = l[p.dataIndex]; if (s2) nav(`/state/${s2}`); }} option={{
                tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any) => `${atlas.states[l[ps[0].dataIndex]].name}: ${letter(ps[0].value)} (score ${Math.round(ps[0].value)})` },
                grid: { left: 8, right: 34, top: 4, bottom: 4, containLabel: true },
                xAxis: { type: 'value', max: 100, show: false }, yAxis: { type: 'category', data: l.map((s2) => atlas.states[s2].abbr), axisLabel: { fontSize: 9, interval: 0 }, axisTick: { show: false } },
                series: [{ type: 'bar', barWidth: 9, data: l.map((s2) => ({ value: Math.round(scoreOf(s2) * 10) / 10, itemStyle: { color: gradeColor(letter(scoreOf(s2))), borderRadius: [0, 4, 4, 0] } })), label: { show: true, position: 'right', fontSize: 9, formatter: (p: any) => letter(p.value) } }]
              }} />; })()}
          </Panel>
        </div>

        <Panel title="The full report card" subtitle="Click a subject to rank states by it" className="">
          <div className="table-scroll">
            <table className="data rc-table">
              <thead><tr><th>#</th><th>State</th>
                <th className={`sortable ${sortCat === 'overall' ? 'on' : ''}`} onClick={() => setSortCat('overall')}>Overall{sortCat === 'overall' ? ' ▼' : ''}</th>
                {cats.map((c) => <th key={c} className={`sortable ${sortCat === c ? 'on' : ''}`} onClick={() => setSortCat(c)}>{c}{sortCat === c ? ' ▼' : ''}</th>)}
                <th>Best subject</th><th>Weakest factor</th></tr></thead>
              <tbody>
                {order.map((s, i) => {
                  const g = grades[s];
                  const bestCat = cats.slice().sort((a, b) => g.cats[b] - g.cats[a])[0];
                  const worstK = keys.filter((k) => Number.isFinite(g.factors[k])).sort((a, b) => g.factors[a] - g.factors[b])[0];
                  return (
                    <tr key={s}>
                      <td className="muted">{i + 1}</td>
                      <td><Link to={`/state/${s}`}><b>{atlas.states[s].name}</b></Link></td>
                      <td><GradeBadge score={g.overall} /></td>
                      {cats.map((c) => <td key={c}><GradeBadge score={g.cats[c]} size="s" /></td>)}
                      <td className="small">{bestCat}</td>
                      <td className="small muted">{worstK && `${atlas.metricByKey[worstK].label} (${fmt(atlas.metricByKey[worstK], atlas.states[s].values[worstK], { compact: true })})`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="note">Method: each factor is converted to a percentile among the 51 states (flipped where lower is better). Subject and overall scores average those percentiles and are then ranked; grade cut-offs: {LETTERS.slice(0, -1).map(([t, l]) => `${l} ≥ ${t}`).join(', ')}, otherwise F. Factors with no clear "better" direction (population, density) are excluded.</p>
        </Panel>
      </div>
    </>
  );
}

export function StateReportPanel({ st }: { st: string }) {
  const { atlas } = useAtlas();
  const { grades, cats, keys } = stateGrades(atlas);
  const g = grades[st];
  const ranked = keys.filter((k) => Number.isFinite(g.factors[k])).sort((a, b) => g.factors[b] - g.factors[a]);
  return (
    <Panel title={`${atlas.states[st].name} report card`} subtitle="Letter grades relative to all 50 states and DC" actions={<Link className="small" to="/report-card">All states →</Link>}>
      <div className="rc-state">
        <div className="rc-overall"><GradeBadge score={g.overall} size="l" /><div><b>Overall rank #{g.rank} of 51</b><small>Better than {Math.round(g.overall)}% of states</small></div></div>
        <div className="rc-cats">{cats.map((c) => <div key={c}><GradeBadge score={g.cats[c]} /><span>{c}</span><small>#{g.catRank[c]}</small></div>)}</div>
      </div>
      <div className="rc-factors">
        {ranked.map((k) => <Link key={k} to={`/explore/${k}?st=${st}`} className="rc-factor"><GradeBadge score={g.factors[k]} size="s" /><span>{atlas.metricByKey[k].label}</span><b>{fmt(atlas.metricByKey[k], atlas.states[st].values[k], { compact: true })}</b></Link>)}
      </div>
      <div style={{ marginTop: 10 }}><Link className="btn ghost" to={`/compare?lv=state&a=s:${st}&b=s:${st === '06' ? '48' : '06'}`}>Compare {atlas.states[st].name} with another state ⚔</Link> <StateShare st={st} /></div>
    </Panel>
  );
}
