import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';

export default function CountySearch({ onPick, placeholder = 'Search any county or state…', compact }: { onPick?: (fips: string) => void; placeholder?: string; compact?: boolean }) {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(0);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const out: { id: string; label: string; sub: string }[] = [];
    atlas.stateList.forEach((st) => {
      const x = atlas.states[st];
      if (!onPick && (x.name.toLowerCase().startsWith(s) || x.abbr.toLowerCase() === s)) out.push({ id: st, label: x.name, sub: 'State' });
    });
    for (let i = 0; i < atlas.n && out.length < 12; i++) {
      const lab = countyLabel(atlas, i);
      if (lab.toLowerCase().includes(s) || atlas.states[atlas.stateOf[i]]?.name.toLowerCase().startsWith(s)) out.push({ id: atlas.counties.fips[i], label: lab, sub: 'County · pop. ' + (atlas.counties.values.population[i] ?? 0).toLocaleString() });
    }
    return out.slice(0, 12);
  }, [q, atlas, onPick]);

  const pick = (id: string) => {
    setQ('');
    setOpen(false);
    if (onPick) onPick(id);
    else nav(id.length === 2 ? `/state/${id}` : `/county/${id}`);
  };

  return (
    <div className={`search ${compact ? 'compact' : ''}`}>
      <input
        type="search"
        value={q}
        placeholder={placeholder}
        aria-label="Search counties"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setAct(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setAct((a) => Math.min(a + 1, results.length - 1));
          if (e.key === 'ArrowUp') setAct((a) => Math.max(a - 1, 0));
          if (e.key === 'Enter' && results[act]) pick(results[act].id);
        }}
      />
      {open && results.length > 0 && (
        <ul className="search-results">
          {results.map((r, i) => (
            <li key={r.id} className={i === act ? 'act' : ''} onMouseDown={() => pick(r.id)}>
              <span>{r.label}</span>
              <small>{r.sub}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
