import { useEffect, useMemo, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { useAtlas } from '../lib/data';
import { fmtTS, type Series } from '../lib/timeseries';
import { REGION_COLORS } from '../lib/colors';
import { useDark } from '../lib/theme';

export default function BarRace({ series }: { series: Series }) {
  const { atlas } = useAtlas();
  const dark = useDark();
  const years = series.years;
  const valid = useMemo(() => years.map((_, j) => atlas.stateList.filter((s) => series.states[s]?.[j] != null).length), [series, atlas]);
  const first = Math.max(0, valid.findIndex((n) => n >= 45));
  const [j, setJ] = useState(first);
  const [play, setPlay] = useState(true);
  const [speed, setSpeed] = useState(900);
  useEffect(() => { setJ(first); setPlay(true); }, [series.key]);
  useEffect(() => {
    if (!play) return;
    const t = setInterval(() => setJ((k) => { if (k >= years.length - 1) { setPlay(false); return k; } return k + 1; }), speed);
    return () => clearInterval(t);
  }, [play, speed, years.length]);
  const names = atlas.stateList.map((s) => atlas.states[s].name);
  const option = {
    grid: { left: 8, right: 90, top: 10, bottom: 30, containLabel: true },
    xAxis: { max: 'dataMax', axisLabel: { formatter: (v: number) => fmtTS(series, v, true), color: dark ? '#9fb0c6' : '#5c6b7a' }, splitLine: { lineStyle: { color: dark ? '#24365a' : '#eef0f2' } } },
    yAxis: { type: 'category', data: names, inverse: true, max: 14, animationDuration: 300, animationDurationUpdate: 300, axisLabel: { fontSize: 12, fontWeight: 700, color: dark ? '#e6edf6' : '#1b1b1b' } },
    series: [{
      realtimeSort: true, type: 'bar', barCategoryGap: '22%',
      data: atlas.stateList.map((s) => ({ value: series.states[s]?.[j] ?? 0, itemStyle: { color: REGION_COLORS[atlas.states[s].region], borderRadius: [0, 6, 6, 0] } })),
      label: { show: true, position: 'right', valueAnimation: true, fontWeight: 700, color: dark ? '#e6edf6' : '#1b1b1b', formatter: (p: any) => fmtTS(series, p.value, true) }
    }],
    graphic: { elements: [{ type: 'text', right: 100, bottom: 50, style: { text: String(years[j]), font: '900 72px Merriweather, serif', fill: dark ? 'rgba(255,255,255,.25)' : 'rgba(22,46,81,.22)' } }] },
    animationDuration: 0, animationDurationUpdate: speed, animationEasing: 'linear', animationEasingUpdate: 'linear',
    textStyle: { fontFamily: 'Public Sans, system-ui, sans-serif' }
  };
  return (
    <div>
      <ReactECharts option={option} notMerge={false} style={{ height: 520, width: '100%' }} />
      <div className="tl-controls">
        <button className={`btn ${play ? 'gold' : ''}`} onClick={() => { if (j >= years.length - 1) setJ(first); setPlay(!play); }}>{play ? '❚❚ Pause' : j >= years.length - 1 ? '↻ Replay' : '▶ Play'}</button>
        <input type="range" min={first} max={years.length - 1} value={j} onChange={(e) => { setPlay(false); setJ(Number(e.target.value)); }} />
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}><option value={1500}>Slow</option><option value={900}>Normal</option><option value={450}>Fast</option></select>
      </div>
      <div className="tl-legend">{Object.entries(REGION_COLORS).map(([r, c]) => <span key={r}><i style={{ background: c }} />{r}</span>)}</div>
    </div>
  );
}
