import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { EChartsOption } from 'echarts';
import { useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { usePlaces } from '../lib/places';
import { areaPct, areaValue, diffText, headlineKeys, levelMetrics, LEVEL_LABEL, parseRef, type Area, type Level } from '../lib/areas';
import Panel, { PageHeader, Segmented } from '../components/Panel';
import AreaSearch from '../components/AreaSearch';
import Chart from '../components/Chart';
import MiniMap from '../components/MiniMap';
import CountUp from '../components/CountUp';
import { VersusShare } from '../components/ShareButtons';
import TrendChart, { type TrendMode } from '../components/TrendChart';
import { useSeries, useSeriesIndex } from '../lib/timeseries';
import { radarOption } from '../lib/charts';

const CA = '#d83933', CB = '#005ea2';
const PRESETS: Record<Level, [string, string, string][]> = {
  city: [['p:3651000', 'p:0644000', 'New York vs Los Angeles'], ['p:1235000', 'p:1271000', 'Jacksonville vs Tampa'], ['p:4805000', 'p:5363000', 'Austin vs Seattle'], ['p:1714000', 'p:4835000', 'Chicago vs Houston'], ['p:0667000', 'p:2507000', 'San Francisco vs Boston'], ['p:1245000', 'p:1253000', 'Miami vs Orlando']],
  county: [['c:06037', 'c:17031', 'Los Angeles vs Cook'], ['c:12031', 'c:12095', 'Duval vs Orange'], ['c:12086', 'c:48201', 'Miami-Dade vs Harris'], ['c:53033', 'c:41051', 'King vs Multnomah'], ['c:36061', 'c:06075', 'Manhattan vs San Francisco']],
  state: [['s:06', 's:48', 'California vs Texas'], ['s:12', 's:36', 'Florida vs New York'], ['s:53', 's:08', 'Washington vs Colorado'], ['s:13', 's:37', 'Georgia vs North Carolina'], ['s:17', 's:39', 'Illinois vs Ohio']]
};
const RADAR: Record<Level, [string, string][]> = {
  city: [['income', 'Income'], ['poverty', 'Low poverty'], ['unemployment', 'Jobs'], ['bachelors', 'Education'], ['broadband', 'Broadband'], ['uninsured', 'Insured'], ['obesity', 'Healthy weight'], ['long_commute', 'Short commutes'], ['owner_occupied', 'Homeownership']],
  county: [['income', 'Income'], ['unemployment', 'Jobs'], ['crash_deaths', 'Road safety'], ['life_expectancy', 'Longevity'], ['pm25', 'Clean air'], ['hazard_risk', 'Hazard safety'], ['hs_completion', 'Education'], ['broadband', 'Broadband'], ['uninsured', 'Insured']],
  state: [['income', 'Income'], ['unemployment', 'Jobs'], ['crash_deaths', 'Road safety'], ['life_expectancy', 'Longevity'], ['pm25', 'Clean air'], ['hazard_risk', 'Hazard safety'], ['hs_completion', 'Education'], ['broadband', 'Broadband'], ['uninsured', 'Insured']]
};
const HEAD: Record<Level, string[]> = { city: ['income', 'home_value', 'bachelors'], county: ['income', 'life_expectancy', 'crash_deaths'], state: ['income', 'life_expectancy', 'unemployment'] };

export default function Versus() {
  const { atlas } = useAtlas();
  const [sp, setSp] = useSearchParams();
  const level = (sp.get('lv') as Level) || 'city';
  const places = usePlaces(true);
  const def = PRESETS[level][0];
  const refA = sp.get('a') || def[0], refB = sp.get('b') || def[1];
  const set = (o: Record<string, string>) => setSp({ lv: level, a: refA, b: refB, ...o }, { replace: true });
  const A = parseRef(refA, atlas, places), B = parseRef(refB, atlas, places);
  const metrics = levelMetrics(level, atlas, places);
  const mByKey = useMemo(() => Object.fromEntries(metrics.map((m) => [m.key, m])), [metrics]);
  const [copied, setCopied] = useState(false);

  const res = useMemo(() => {
    if (!A || !B) return null;
    const keys = headlineKeys(level, atlas, places);
    const rows = keys.map((k) => {
      const m = mByKey[k];
      const va = areaValue(A, k, atlas, places), vb = areaValue(B, k, atlas, places);
      const pa = areaPct(A, k, atlas, places), pb = areaPct(B, k, atlas, places);
      let w: 'A' | 'B' | '=' | null = null;
      if (va !== null && vb !== null && m.higherIsBetter !== null) w = va === vb ? '=' : (va > vb) === m.higherIsBetter ? 'A' : 'B';
      return { k, m, va, vb, pa, pb, w };
    }).filter((r) => r.m && (r.va !== null || r.vb !== null));
    const wa = rows.filter((r) => r.w === 'A').length, wb = rows.filter((r) => r.w === 'B').length, tie = rows.filter((r) => r.w === '=').length;
    const cats = [...new Set(rows.map((r) => r.m.category))].map((c) => ({ c, a: rows.filter((r) => r.m.category === c && r.w === 'A').length, b: rows.filter((r) => r.m.category === c && r.w === 'B').length }));
    const gaps = rows.filter((r) => Number.isFinite(r.pa) && Number.isFinite(r.pb)).map((r) => ({ ...r, g: r.pa - r.pb })).sort((x, y) => y.g - x.g);
    return { rows, wa, wb, tie, cats, aEdge: gaps.slice(0, 3).filter((r) => r.g > 0), bEdge: gaps.slice(-3).reverse().filter((r) => r.g < 0) };
  }, [A, B, level, atlas, places, mByKey]);

  const butterfly: EChartsOption | null = res && A && B ? (() => {
    const rows = res.rows.filter((r) => Number.isFinite(r.pa) || Number.isFinite(r.pb)).slice().reverse();
    return {
      legend: { top: 0, data: [A.name, B.name] },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any) => { const r = rows[ps[0].dataIndex]; return `<b>${r.m.label}</b><br/><span style="color:${CA}">●</span> ${A.name}: ${fmt(r.m as any, r.va)} (${Math.round(r.pa)}th pct)<br/><span style="color:${CB}">●</span> ${B.name}: ${fmt(r.m as any, r.vb)} (${Math.round(r.pb)}th pct)`; } },
      grid: { left: 8, right: 8, top: 30, bottom: 8, containLabel: true },
      xAxis: { type: 'value', min: -100, max: 100, axisLabel: { formatter: (v: number) => String(Math.abs(v)) }, splitLine: { lineStyle: { color: '#eef0f2' } } },
      yAxis: { type: 'category', data: rows.map((r) => r.m.label), axisTick: { show: false }, axisLabel: { fontSize: 11 } },
      series: [
        { name: A.name, type: 'bar', barGap: '-100%', barWidth: 12, data: rows.map((r) => (Number.isFinite(r.pa) ? -Math.round(r.pa) : 0)), itemStyle: { color: CA, borderRadius: [6, 0, 0, 6] }, label: { show: true, position: 'left', fontSize: 10, color: '#5c6b7a', formatter: (p: any) => fmt(rows[p.dataIndex].m as any, rows[p.dataIndex].va, { compact: true }) } },
        { name: B.name, type: 'bar', barWidth: 12, data: rows.map((r) => (Number.isFinite(r.pb) ? Math.round(r.pb) : 0)), itemStyle: { color: CB, borderRadius: [0, 6, 6, 0] }, label: { show: true, position: 'right', fontSize: 10, color: '#5c6b7a', formatter: (p: any) => fmt(rows[p.dataIndex].m as any, rows[p.dataIndex].vb, { compact: true }) } }
      ]
    } as EChartsOption;
  })() : null;

  const mapColors = useMemo(() => {
    const c: (string | null)[] = new Array(atlas.n).fill('#dde2e8');
    B?.counties.forEach((i) => (c[i] = CB));
    A?.counties.forEach((i) => (c[i] = c[i] === CB ? '#7d4fb3' : CA));
    return c;
  }, [A, B, atlas]);

  const winner = res ? (res.wa > res.wb ? A : res.wb > res.wa ? B : null) : null;
  return (
    <>
      <div className="vs-top">
        <PageHeader eyebrow="Head-to-head comparison" title="Compare any two places">
          Pick two cities, two counties or two states and see who comes out ahead on every factor. Percentiles are relative to all {level === 'city' ? `${places?.n.toLocaleString() || '10,000+'} US cities and towns (2,500+ residents)` : level === 'county' ? '3,144 US counties' : '50 states + DC'}, adjusted so 100 is always the better side.
        </PageHeader>
      </div>
      <div className="container section">
        <Panel>
          <div className="toolbar" style={{ alignItems: 'flex-end' }}>
            <label className="field"><span>Compare</span>
              <Segmented value={level} onChange={(v) => setSp({ lv: v, a: PRESETS[v][0][0], b: PRESETS[v][0][1] }, { replace: true })} options={(['city', 'county', 'state'] as Level[]).map((l) => ({ value: l, label: LEVEL_LABEL[l] }))} />
            </label>
            <label className="field vs-pick" style={{ borderColor: CA }}><span style={{ color: CA }}>Side A</span><AreaSearch key={'a' + level} levels={[level]} placeholder={A ? `${A.name} — search to change` : 'Search…'} onPick={(r) => set({ a: r })} /></label>
            <button className="btn ghost" title="Swap" onClick={() => set({ a: refB, b: refA })}>⇄ Swap</button>
            <label className="field vs-pick" style={{ borderColor: CB }}><span style={{ color: CB }}>Side B</span><AreaSearch key={'b' + level} levels={[level]} placeholder={B ? `${B.name} — search to change` : 'Search…'} onPick={(r) => set({ b: r })} /></label>
            <button className="btn" onClick={() => { navigator.clipboard?.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Link copied ✓' : 'Share this matchup'}</button>
          </div>
          <div className="chips">
            <span className="small muted" style={{ alignSelf: 'center' }}>Popular matchups:</span>
            {PRESETS[level].map(([a, b, l]) => <button key={l} className={`chip ${a === refA && b === refB ? 'on' : ''}`} onClick={() => set({ a, b })}>{l}</button>)}
            <Link className="chip" to="/compare/multi">Compare up to 5 counties →</Link>
          </div>
        </Panel>

        {(!A || !B) && <Panel><p className="muted">{level === 'city' && !places ? 'Loading 10,000+ cities…' : 'Pick two places above to start.'}</p></Panel>}

        {A && B && res && (
          <>
            <div className="vs-hero">
              {[A, B].map((x, k) => (
                <div key={x.ref} className={`vs-card ${k ? 'b' : 'a'} ${winner === x ? 'win' : ''}`}>
                  {winner === x && <div className="vs-crown">★ Overall winner</div>}
                  <div className="vs-level">{{ city: 'City', county: 'County', state: 'State' }[x.level]}</div>
                  <h2><Link to={x.link}>{x.name}</Link></h2>
                  <div className="vs-sub">{x.sub}</div>
                  <div className="vs-pop"><CountUp key={x.ref} to={x.pop ?? 0} format={(v) => Math.round(v).toLocaleString()} /><span>residents</span></div>
                  <div className="vs-mini">
                    {HEAD[level].map((k) => <div key={k}><span>{mByKey[k]?.label}</span><b>{fmt(mByKey[k] as any, areaValue(x, k, atlas, places), { compact: true })}</b></div>)}
                  </div>
                  <div className="vs-score"><CountUp key={x.ref + 's'} to={k ? res.wb : res.wa} ms={1100} /><span>factors won</span></div>
                </div>
              ))}
              <div className="vs-badge">VS</div>
            </div>

            <div className="vs-bar">
              <div style={{ flex: res.wa || 0.0001, background: CA }}>{res.wa > 0 && `${A.name.split(',')[0]} ${res.wa}`}</div>
              {res.tie > 0 && <div style={{ flex: res.tie, background: '#a9aeb1' }}>Tie {res.tie}</div>}
              <div style={{ flex: res.wb || 0.0001, background: CB }}>{res.wb > 0 && `${B.name.split(',')[0]} ${res.wb}`}</div>
            </div>
            <p className="vs-verdict">{winner ? <><b style={{ color: winner === A ? CA : CB }}>{winner.name}</b> comes out ahead on <b>{Math.max(res.wa, res.wb)} of {res.wa + res.wb + res.tie}</b> factors where higher or lower is clearly better.</> : <>Dead even: each side wins {res.wa} factors.</>}</p>

            <div style={{ textAlign: 'center', marginBottom: 14 }}><VersusShare A={A} B={B} wa={res.wa} wb={res.wb} rows={res.rows.filter((r) => r.va !== null && r.vb !== null).sort((x, y) => Math.abs(y.pa - y.pb) - Math.abs(x.pa - x.pb)).slice(0, 6).map((r) => [r.m.label, fmt(r.m as any, r.va, { compact: true }), fmt(r.m as any, r.vb, { compact: true }), r.w === 'A' || r.w === 'B' ? r.w : null])} /></div>
            <div className="vs-cats">
              {res.cats.map((c) => (
                <div key={c.c} className="vs-cat">
                  <span>{c.c}</span>
                  <div><b style={{ color: CA }}>{c.a}</b><i><em style={{ width: `${(c.a / Math.max(1, c.a + c.b)) * 100}%`, background: CA }} /><em style={{ width: `${(c.b / Math.max(1, c.a + c.b)) * 100}%`, background: CB }} /></i><b style={{ color: CB }}>{c.b}</b></div>
                  <small>{c.a > c.b ? A.name.split(',')[0] : c.b > c.a ? B.name.split(',')[0] : 'Even'}</small>
                </div>
              ))}
            </div>

            <div className="grid g2" style={{ marginTop: 18 }}>
              <Panel title={`Where ${A.name.split(',')[0]} pulls ahead`}>
                {res.aEdge.map((r) => <div key={r.k} className="edge a"><b>{r.m.label}</b><span>{fmt(r.m as any, r.va, { compact: true })} vs {fmt(r.m as any, r.vb, { compact: true })}</span><small>{diffText(r.m, r.va, r.vb, A.name.split(',')[0])} · {Math.round(r.pa)}th vs {Math.round(r.pb)}th percentile</small></div>)}
                {!res.aEdge.length && <p className="muted">No clear advantages.</p>}
              </Panel>
              <Panel title={`Where ${B.name.split(',')[0]} pulls ahead`}>
                {res.bEdge.map((r) => <div key={r.k} className="edge b"><b>{r.m.label}</b><span>{fmt(r.m as any, r.vb, { compact: true })} vs {fmt(r.m as any, r.va, { compact: true })}</span><small>{diffText(r.m, r.vb, r.va, B.name.split(',')[0])} · {Math.round(r.pb)}th vs {Math.round(r.pa)}th percentile</small></div>)}
                {!res.bEdge.length && <p className="muted">No clear advantages.</p>}
              </Panel>
            </div>

            <div className="grid g-map" style={{ marginTop: 18 }}>
              <Panel title="Mirror chart: every factor, head to head" subtitle="Bar length = percentile among all places at this level (longer is better). Labels show actual values.">
                {butterfly && <Chart option={butterfly} height={Math.max(360, res.rows.length * 26 + 50)} />}
              </Panel>
              <div className="grid" style={{ alignContent: 'start' }}>
                <Panel title="Profile radar"><Chart height={340} option={radarOption(RADAR[level].map((d) => d[1]), [A, B].map((x, k) => ({ name: x.name, color: k ? CB : CA, values: RADAR[level].map(([key]) => Math.round(areaPct(x, key, atlas, places) || 0)) })))} /></Panel>
                <Panel title="Where they are" subtitle={level === 'city' ? 'Home counties highlighted' : undefined}><MiniMap colors={mapColors} /></Panel>
              </div>
            </div>

            <VsTrends A={A} B={B} />

            <Panel title="Full scorecard" className="" >
              <div className="table-scroll">
                <table className="data vs-table">
                  <thead><tr><th>Indicator</th><th className="num" style={{ color: CA }}>{A.name}</th><th className="num" style={{ color: CB }}>{B.name}</th><th>Difference</th><th>Edge</th></tr></thead>
                  <tbody>
                    {[...new Set(metrics.map((m) => m.category))].flatMap((c) => [
                      <tr key={c}><td colSpan={5} className="vs-cat-row">{c}</td></tr>,
                      ...metrics.filter((m) => m.category === c).map((m) => {
                        const va = areaValue(A, m.key, atlas, places), vb = areaValue(B, m.key, atlas, places);
                        if (va === null && vb === null) return null;
                        const w = va === null || vb === null || m.higherIsBetter === null || va === vb ? null : (va > vb) === m.higherIsBetter ? 'A' : 'B';
                        return (
                          <tr key={m.key}>
                            <td>{m.label}</td>
                            <td className="num" style={{ fontWeight: w === 'A' ? 800 : 400 }}>{fmt(m as any, va, { compact: true })}</td>
                            <td className="num" style={{ fontWeight: w === 'B' ? 800 : 400 }}>{fmt(m as any, vb, { compact: true })}</td>
                            <td className="small muted">{diffText(m, va, vb, A.name.split(',')[0])}</td>
                            <td>{w && <span className="win-pill" style={{ background: w === 'A' ? CA : CB }}>{(w === 'A' ? A : B).name.split(',')[0]}</span>}</td>
                          </tr>
                        );
                      })
                    ])}
                  </tbody>
                </table>
              </div>
              <p className="note">Sources: {[...new Set(metrics.map((m) => m.source))].join('; ')}.</p>
            </Panel>
          </>
        )}
      </div>
    </>
  );
}

function VsTrends({ A, B }: { A: Area; B: Area }) {
  const { atlas } = useAtlas();
  const index = useSeriesIndex();
  const [key, setKey] = useState('population');
  const [mode, setMode] = useState<TrendMode>('index');
  const s = useSeries(key);
  const lineOf = (x: Area) => {
    if (!s) return null;
    if (x.level === 'state') return s.states[x.id];
    return x.counties[0] !== undefined ? s.counties[x.counties[0]] : null;
  };
  const nm = (x: Area) => (x.level === 'city' && x.counties[0] !== undefined ? `${x.sub} (home of ${x.name.split(',')[0]})` : x.name);
  return (
    <Panel title={`History, ${index?.find((m) => m.key === key)?.start ?? ''}–today`} subtitle={A.level === 'city' ? 'Long-run records are kept at county level, so each city is shown through its home county.' : 'Every year since data collection began.'} className="" >
      <div className="toolbar" style={{ marginBottom: 6 }}>
        <div className="seg-wrap"><Segmented value={key} onChange={setKey} options={(index || []).map((m) => ({ value: m.key, label: `${m.label} (${m.start}+)` }))} /></div>
        <Segmented value={mode} onChange={setMode} options={[{ value: 'index', label: 'Growth (start = 100)' }, { value: 'value', label: 'Values' }]} />
      </div>
      {s ? <TrendChart series={s} mode={mode} height={340} lines={[{ name: nm(A), data: lineOf(A), color: CA, bold: true }, { name: nm(B), data: lineOf(B), color: CB, bold: true }, ...(A.level !== 'state' ? [] : [{ name: 'United States', data: s.us, color: '#162e51', dashed: true }])]} /> : <div style={{ height: 340 }} />}
      <div style={{ height: 1 }} />
      {atlas && null}
    </Panel>
  );
}
