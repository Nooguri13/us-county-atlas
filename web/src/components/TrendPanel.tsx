import { useState } from 'react';
import { Link } from 'react-router-dom';
import Panel, { Segmented } from './Panel';
import TrendChart, { EVENTS, type TrendLine, type TrendMode } from './TrendChart';
import { changeText, firstLast, fmtTS, useSeries, useSeriesIndex, type Series } from '../lib/timeseries';

export interface TrendEntity { name: string; fips?: string; state?: string; us?: boolean; color?: string; bold?: boolean; dashed?: boolean }

export function linesFor(s: Series, atlasIndex: Record<string, number>, ents: TrendEntity[]): TrendLine[] {
  return ents.map((e) => ({ name: e.name, color: e.color, bold: e.bold, dashed: e.dashed, data: e.us ? s.us : e.state ? s.states[e.state] : e.fips ? s.counties[atlasIndex[e.fips]] : null }));
}

export default function TrendPanel({ entities, atlasIndex, initial = 'population', title, keys }: { entities: TrendEntity[]; atlasIndex: Record<string, number>; initial?: string; title?: string; keys?: string[] }) {
  const index = useSeriesIndex();
  const [key, setKey] = useState(initial);
  const [mode, setMode] = useState<TrendMode>('value');
  const s = useSeries(key);
  const list = (index || []).filter((m) => !keys || keys.includes(m.key));
  const meta = list.find((m) => m.key === key);
  const all = s ? linesFor(s, atlasIndex, entities) : [];
  const countLike = !!s && (s.format === 'int' || s.format === 'usdk') && all.length > 1;
  const lines = countLike && mode === 'value' ? all.slice(0, 1) : all;
  const main = all[0]?.data;
  const fl = s ? firstLast(main, s.years) : null;
  return (
    <Panel
      title={title || `Line graph: ${meta?.label.toLowerCase() || 'history'}${meta ? `, ${meta.start}–${meta.end}` : ''}`}
      subtitle={meta ? <>Every year since data collection began ({meta.start}). Source: {meta.source}. Drag the slider to zoom into any period.</> : 'Loading history…'}
      actions={<Link className="small" to={`/trends?s=${key}`}>Open in Trends →</Link>}
    >
      <div className="toolbar" style={{ marginBottom: 8 }}>
        <div className="seg-wrap"><Segmented value={key} onChange={setKey} options={list.map((m) => ({ value: m.key, label: `${m.label} (${m.start}+)` }))} /></div>
        <Segmented value={mode} onChange={setMode} options={[{ value: 'value', label: 'Values' }, { value: 'index', label: 'Index (start = 100)' }, { value: 'yoy', label: 'Yearly % change' }]} />
      </div>
      {s && fl && (
        <div className="trend-headline">
          <div><span className="muted small">{fl.y0}</span><b>{fmtTS(s, fl.v0, true)}</b></div>
          <div className="arrow">→</div>
          <div><span className="muted small">{fl.y1}</span><b>{fmtTS(s, fl.v1, true)}</b></div>
          <div className="chg">{changeText(s, main)}</div>
          <div className="muted small">{all[0]?.name}</div>
        </div>
      )}
      {countLike && mode === 'value' && <p className="note" style={{ margin: '0 0 4px' }}>Totals differ in scale, so only {all[0].name} is shown. <button className="btn ghost small-btn" onClick={() => setMode('index')}>Compare growth with {all.slice(1).map((l) => l.name).join(' and ')}</button></p>}
      {s ? <TrendChart series={s} lines={lines} mode={mode} events={EVENTS[key]} area height={360} /> : <div style={{ height: 360 }} className="muted">Loading…</div>}
    </Panel>
  );
}
