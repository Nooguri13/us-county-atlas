import { useAtlas } from '../lib/data';
import { SCHEMES } from '../lib/colors';

export function FactorChips({ value, onChange, keys }: { value: string; onChange: (k: string) => void; keys?: string[] }) {
  const { atlas } = useAtlas();
  const list = keys ? keys.map((k) => atlas.metricByKey[k]) : atlas.featured;
  return (
    <div className="chips" role="toolbar" aria-label="Choose a factor">
      {list.map((m, i) => (
        <button key={m.key} className={`chip cat-${slug(m.category)} ${m.key === value ? 'on' : ''}`} onClick={() => onChange(m.key)} title={m.description}>
          {!keys && <span className="chip-num">{i + 1}</span>}
          {m.label}
        </button>
      ))}
    </div>
  );
}

export function MetricSelect({ value, onChange, label, exclude }: { value: string; onChange: (k: string) => void; label?: string; exclude?: string }) {
  const { atlas } = useAtlas();
  return (
    <label className="field">
      {label && <span>{label}</span>}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <optgroup label="Top 20 factors">
          {atlas.featured.filter((m) => m.key !== exclude).map((m) => (
            <option key={m.key} value={m.key}>{m.label}</option>
          ))}
        </optgroup>
        {atlas.categories.map((c) => (
          <optgroup key={c} label={c}>
            {atlas.metrics.filter((m) => m.category === c && !m.featured && m.key !== exclude).map((m) => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

export function StateSelect({ value, onChange, label = 'Area', allLabel = 'United States (all counties)' }: { value: string | null; onChange: (s: string | null) => void; label?: string; allLabel?: string }) {
  const { atlas } = useAtlas();
  return (
    <label className="field">
      {label && <span>{label}</span>}
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{allLabel}</option>
        {atlas.stateList.map((s) => (
          <option key={s} value={s}>{atlas.states[s].name}</option>
        ))}
      </select>
    </label>
  );
}

export function SchemeSelect({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  return (
    <label className="field">
      <span>Color scheme</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(SCHEMES).map(([k, s]) => (
          <option key={k} value={k}>{s.label}</option>
        ))}
      </select>
    </label>
  );
}

export function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z]+/g, '-');
}
