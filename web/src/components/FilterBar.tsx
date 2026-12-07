import { useState } from 'react';
import { useAtlas } from '../lib/data';
import { fmt, fmtNum } from '../lib/format';
import { EMPTY, RISK, SIZES, URBAN, activeCount, type Filters } from '../lib/filters';
import { sortedValues } from '../lib/derived';

export default function FilterBar({ f, onChange, matched, total, defaultOpen = false }: { f: Filters; onChange: (f: Filters) => void; matched: number; total: number; defaultOpen?: boolean }) {
  const { atlas } = useAtlas();
  const [open, setOpen] = useState(defaultOpen || activeCount(f) > 0);
  const n = activeCount(f);
  const set = (p: Partial<Filters>) => onChange({ ...f, ...p });
  const setRule = (k: number, p: Partial<Filters['rules'][number]>) => set({ rules: f.rules.map((r, j) => (j === k ? { ...r, ...p } : r)) });
  return (
    <div className="filterbar">
      <div className="filterbar-head">
        <button className={`btn ${open ? '' : 'ghost'}`} onClick={() => setOpen(!open)} aria-expanded={open}>
          <span aria-hidden>⚲</span> Filters{n ? ` (${n})` : ''} {open ? '▴' : '▾'}
        </button>
        <span className="small"><b>{fmtNum(matched)}</b> of {fmtNum(total)} counties match</span>
        {n > 0 && <button className="btn ghost" onClick={() => onChange(EMPTY)}>Clear all</button>}
        {n > 0 && !open && (
          <span className="chips">
            {f.region && <span className="tag">{f.region}</span>}
            {f.size && <span className="tag">Pop. {SIZES.find((s) => s.value === f.size)?.label}</span>}
            {f.urban && <span className="tag">{URBAN.find((s) => s.value === f.urban)?.label}</span>}
            {f.risk && <span className="tag">FEMA risk: {f.risk}</span>}
            {f.rules.filter((r) => r.min !== null || r.max !== null).map((r, k) => <span className="tag" key={k}>{atlas.metricByKey[r.key]?.label} {r.min !== null ? `≥ ${r.min}` : ''}{r.min !== null && r.max !== null ? ' and ' : ''}{r.max !== null ? `≤ ${r.max}` : ''}</span>)}
          </span>
        )}
      </div>
      {open && (
        <div className="filterbar-body">
          <div className="toolbar" style={{ marginBottom: 8 }}>
            <label className="field"><span>Region</span>
              <select value={f.region ?? ''} onChange={(e) => set({ region: e.target.value || null })}><option value="">All regions</option>{atlas.regionNames.map((r) => <option key={r}>{r}</option>)}</select>
            </label>
            <label className="field"><span>Population size</span>
              <select value={f.size ?? ''} onChange={(e) => set({ size: e.target.value || null })}><option value="">Any size</option>{SIZES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
            </label>
            <label className="field"><span>Urban / rural</span>
              <select value={f.urban ?? ''} onChange={(e) => set({ urban: e.target.value || null })}><option value="">All</option>{URBAN.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
            </label>
            <label className="field"><span>FEMA hazard rating</span>
              <select value={f.risk ?? ''} onChange={(e) => set({ risk: e.target.value || null })}><option value="">Any rating</option>{RISK.map((r) => <option key={r}>{r}</option>)}</select>
            </label>
          </div>
          {f.rules.map((r, k) => {
            const m = atlas.metricByKey[r.key];
            const sv = sortedValues(atlas, r.key);
            const lo = sv[0], hi = sv[sv.length - 1];
            return (
              <div className="toolbar rule" key={k} style={{ marginBottom: 8 }}>
                <label className="field"><span>Factor</span>
                  <select value={r.key} onChange={(e) => setRule(k, { key: e.target.value, min: null, max: null })}>
                    {atlas.categories.map((c) => <optgroup key={c} label={c}>{atlas.metrics.filter((x) => x.category === c).map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</optgroup>)}
                  </select>
                </label>
                <label className="field"><span>At least</span><input type="number" step="any" placeholder={`min ${fmt(m, lo)}`} value={r.min ?? ''} onChange={(e) => setRule(k, { min: e.target.value === '' ? null : Number(e.target.value) })} /></label>
                <label className="field"><span>At most</span><input type="number" step="any" placeholder={`max ${fmt(m, hi)}`} value={r.max ?? ''} onChange={(e) => setRule(k, { max: e.target.value === '' ? null : Number(e.target.value) })} /></label>
                <div className="field"><span>Quick pick</span>
                  <div className="segmented">
                    {[['Top 10%', 0.9, null], ['Top 25%', 0.75, null], ['Bottom 25%', null, 0.25], ['Bottom 10%', null, 0.1]].map(([l, a, b]) => (
                      <button key={l as string} onClick={() => setRule(k, { min: a === null ? null : +sv[Math.floor((a as number) * (sv.length - 1))].toPrecision(4), max: b === null ? null : +sv[Math.floor((b as number) * (sv.length - 1))].toPrecision(4) })}>{l}</button>
                    ))}
                  </div>
                </div>
                <button className="btn ghost" onClick={() => set({ rules: f.rules.filter((_, j) => j !== k) })} aria-label="Remove rule">Remove</button>
                <span className="small muted">{m?.unit}</span>
              </div>
            );
          })}
          <button className="btn ghost" onClick={() => set({ rules: [...f.rules, { key: 'income', min: null, max: null }] })}>+ Add factor range</button>
        </div>
      )}
    </div>
  );
}
