import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as chroma from 'd3-scale-chromatic';
import { countyLabel, useAtlas } from '../lib/data';
import { changeText, firstLast, fmtTS, isRate, useSeries, useSeriesIndex, type TV } from '../lib/timeseries';
import { quantileScale, PALETTE } from '../lib/colors';
import Panel, { PageHeader, Segmented } from '../components/Panel';
import { StateSelect } from '../components/Pickers';
import CountySearch from '../components/CountySearch';
import TrendChart, { EVENTS, type TrendMode } from '../components/TrendChart';
import { linesFor, type TrendEntity } from '../components/TrendPanel';
import MiniMap from '../components/MiniMap';
import CountUp from '../components/CountUp';
import BarRace from '../components/BarRace';

const DIVERGE = (t: number) => chroma.interpolateRdBu(t);

export default function Trends() {
  const { atlas } = useAtlas();
  const [sp, setSp] = useSearchParams();
  const index = useSeriesIndex();
  const key = sp.get('s') || 'population';
  const s = useSeries(key);
  const meta = index?.find((m) => m.key === key);
  const [mode, setMode] = useState<TrendMode>('value');
  const [log, setLog] = useState(false);
  const [ents, setEnts] = useState<TrendEntity[]>([
    { name: 'United States', us: true, bold: true, color: '#162e51' },
    { name: 'California', state: '06' }, { name: 'Texas', state: '48' }, { name: 'Florida', state: '12' }, { name: 'New York', state: '36' }
  ]);
  const add = (e: TrendEntity) => setEnts((l) => (l.some((x) => x.name === e.name) ? l : [...l, e].slice(-10)));
  const [mapMode, setMapMode] = useState<'level' | 'change'>('change');
  const [yi, setYi] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const years = s?.years || [];
  const yIdx = yi < 0 || yi >= years.length ? years.length - 1 : yi;

  useEffect(() => { setYi(-1); setPlaying(false); }, [key]);
  useEffect(() => {
    if (!playing || !years.length) return;
    const t = setInterval(() => setYi((i) => { const cur = i < 0 ? years.length - 1 : i; if (cur >= years.length - 1) { return 0; } return cur + 1; }), 450);
    return () => clearInterval(t);
  }, [playing, years.length]);

  const startIdx = useMemo(() => {
    if (!s) return 0;
    const counts = s.years.map((_, j) => s.counties.reduce((t, c) => t + (c && c[j] !== null ? 1 : 0), 0));
    const mx = Math.max(...counts);
    return Math.max(0, counts.findIndex((c) => c >= mx * 0.9));
  }, [s]);

  const map = useMemo(() => {
    if (!s) return null;
    const vals: TV[] = s.counties.map((c) => {
      if (!c) return null;
      const v = c[yIdx];
      if (mapMode === 'level') return v;
      const b = c[startIdx];
      if (v === null || b === null) return null;
      return isRate(s) ? v - b : b ? (v / b - 1) * 100 : null;
    });
    if (mapMode === 'level') {
      const sc = quantileScale(vals, s.format === 'pct1' || key === 'crash_rate' ? chroma.interpolateYlOrRd : chroma.interpolateYlGnBu);
      return { colors: vals.map((v) => (v === null ? null : sc.color(v))), legend: sc.thresholds.map((t, i) => ({ c: sc.colors[i + 1], l: fmtTS(s, t, true) })) };
    }
    const abs = vals.filter((v): v is number => v !== null).map(Math.abs).sort((a, b) => a - b);
    const lim = abs[Math.floor(abs.length * 0.95)] || 1;
    const bad = s.format === 'pct1' || key.startsWith('crash');
    const colors = vals.map((v) => (v === null ? null : DIVERGE(0.5 + (bad ? -1 : 1) * Math.max(-0.5, Math.min(0.5, v / lim / 2)))));
    const ticks = [-1, -0.5, 0, 0.5, 1].map((t) => ({ c: DIVERGE(0.5 + (bad ? -1 : 1) * t / 2), l: `${t > 0 ? '+' : ''}${(t * lim).toFixed(isRate(s) ? 1 : 0)}${isRate(s) ? '' : '%'}` }));
    return { colors, legend: ticks };
  }, [s, yIdx, mapMode, startIdx, key]);

  const movers = useMemo(() => {
    if (!s) return null;
    const minPop = 10000;
    const pop = atlas.counties.values.population;
    const rows = s.counties.map((c, i) => {
      const fl = firstLast(c, s.years);
      if (!fl || fl.i0 > startIdx || (s.format !== 'int' && s.format !== 'usdk' && (pop[i] ?? 0) < minPop)) return null;
      const d = isRate(s) ? fl.v1 - fl.v0 : fl.v0 > 0 ? (fl.v1 / fl.v0 - 1) * 100 : null;
      return d === null ? null : { i, d };
    }).filter((r): r is { i: number; d: number } => !!r).sort((a, b) => b.d - a.d);
    return { up: rows.slice(0, 10), down: rows.slice(-10).reverse(), n: rows.length };
  }, [s, startIdx, atlas]);

  const us = s ? firstLast(s.us, s.years) : null;
  const fmtD = (d: number) => (s && isRate(s) ? `${d >= 0 ? '+' : ''}${d.toFixed(1)}` : `${d >= 0 ? '+' : ''}${Math.round(d).toLocaleString()}%`);

  return (
    <>
      <PageHeader eyebrow="Trends over time" title="Every year since records began">
        Line graphs that start at the first year each official source collected county data — as far back as 1969. {index && <>{index.length} long-run series covering {index.reduce((t, m) => t + (m.end - m.start + 1), 0)} series-years for every county.</>}
      </PageHeader>
      <div className="container section">
        <div className="ts-cards">
          {(index || []).map((m) => (
            <button key={m.key} className={`ts-card ${m.key === key ? 'on' : ''}`} onClick={() => setSp({ s: m.key }, { replace: true })}>
              <span className="ts-years">{m.start}–{m.end}</span>
              <b>{m.label}</b>
              <span className="small muted">{m.end - m.start + 1} years · {m.counties.toLocaleString()} counties</span>
            </button>
          ))}
        </div>

        {s && us && (
          <div className="trend-hero">
            <div><span>{us.y0}</span><b>{fmtTS(s, us.v0, true)}</b></div>
            <div className="arrow">→</div>
            <div><span>{us.y1}</span><b><CountUp key={key} to={us.v1} format={(v) => fmtTS(s, v, true)} /></b></div>
            <div className="chg">{changeText(s, s.us)}<small>United States · {s.label.toLowerCase()}</small></div>
          </div>
        )}

        {s && <Panel title={`Bar chart race: states by ${s.label.toLowerCase()}, ${s.years[0]}–${s.years[s.years.length - 1]}`} subtitle="Watch the 15 leading states battle it out, year by year. Pick a different series above to change the race." className="race-panel"><BarRace series={s} /></Panel>}
        <div style={{ height: 18 }} />
        <Panel title={`Line graph: ${meta?.label || ''}, ${meta?.start}–${meta?.end}`} subtitle={meta ? `Source: ${meta.source}. Drag the slider under the chart to zoom into any period; hover for exact values.` : ''}>
          <div className="toolbar">
            <Segmented value={mode} onChange={setMode} options={[{ value: 'value', label: 'Values' }, { value: 'index', label: 'Index (first year = 100)' }, { value: 'yoy', label: 'Yearly % change' }]} />
            <label className="check"><input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} /> Log scale</label>
            <StateSelect label="Add a state" value={null} allLabel="Choose…" onChange={(v) => v && add({ name: atlas.states[v].name, state: v })} />
            <label className="field"><span>Add a county</span><CountySearch compact placeholder="Search county…" onPick={(f) => { const i = atlas.index[f]; if (i !== undefined) add({ name: countyLabel(atlas, i), fips: f }); }} /></label>
          </div>
          <div className="ent-tags">
            {ents.map((e, k) => <span key={e.name} className="tag ent" style={{ borderColor: e.color || PALETTE[k % PALETTE.length] }}>{e.name} <button onClick={() => setEnts(ents.filter((x) => x !== e))} aria-label="remove">×</button></span>)}
            {ents.length > 1 && <button className="btn ghost small-btn" onClick={() => setEnts(ents.slice(0, 1))}>Clear</button>}
          </div>
          {s ? <TrendChart series={s} lines={linesFor(s, atlas.index, ents)} mode={mode} log={log} events={EVENTS[key]} height={440} /> : <div style={{ height: 440 }} />}
        </Panel>

        {s && map && (
          <div className="grid g-map" style={{ marginTop: 18 }}>
            <Panel title={`Time-lapse map · ${years[yIdx]}`} subtitle={mapMode === 'change' ? `Change in ${s.label.toLowerCase()} from ${years[startIdx]} to ${years[yIdx]}` : `${s.label} in ${years[yIdx]} (7 quantile classes)`}
              actions={<Segmented value={mapMode} onChange={setMapMode} options={[{ value: 'change', label: `Change since ${years[startIdx]}` }, { value: 'level', label: 'Level' }]} />}>
              <div className="timelapse">
                <MiniMap colors={map.colors} />
                <div className="tl-year">{years[yIdx]}</div>
              </div>
              <div className="tl-controls">
                <button className={`btn ${playing ? 'gold' : ''}`} onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
                <input type="range" min={0} max={years.length - 1} value={yIdx} onChange={(e) => { setPlaying(false); setYi(Number(e.target.value)); }} />
                <span className="small muted">{years[0]}–{years[years.length - 1]}</span>
              </div>
              <div className="tl-legend">{map.legend.map((l, k) => <span key={k}><i style={{ background: l.c }} />{l.l}</span>)}</div>
            </Panel>
            {movers && (
              <div className="grid" style={{ alignContent: 'start' }}>
                <Panel title={`Biggest increase, ${years[startIdx]}–${years[years.length - 1]}`} subtitle={s.format !== 'int' && s.format !== 'usdk' ? 'Counties with 10,000+ residents' : undefined}>
                  <ol className="rank-list">{movers.up.map((r) => <li key={r.i}><Link to={`/county/${atlas.counties.fips[r.i]}`}>{countyLabel(atlas, r.i)}</Link><b className="up">{fmtD(r.d)}</b></li>)}</ol>
                </Panel>
                <Panel title="Biggest decrease">
                  <ol className="rank-list">{movers.down.map((r) => <li key={r.i}><Link to={`/county/${atlas.counties.fips[r.i]}`}>{countyLabel(atlas, r.i)}</Link><b className="down">{fmtD(r.d)}</b></li>)}</ol>
                </Panel>
              </div>
            )}
          </div>
        )}
        <p className="note">Notes: Connecticut replaced its 8 counties with 9 planning regions in 2022, so Connecticut county lines start in 2020. Dollar values are in current (not inflation-adjusted) dollars. BEA combines some small Virginia independent cities with neighboring counties; those cities share the combined area's per-capita income and have no separate job counts.</p>
      </div>
    </>
  );
}
