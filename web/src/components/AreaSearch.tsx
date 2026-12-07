import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { placeLabel, usePlaces } from '../lib/places';
import type { Level } from '../lib/areas';

export default function AreaSearch({ levels = ['city', 'county', 'state'], onPick, placeholder = 'Search any city, county or state…', compact }: { levels?: Level[]; onPick?: (ref: string) => void; placeholder?: string; compact?: boolean }) {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const [act, setAct] = useState(0);
  const places = usePlaces(touched && levels.includes('city'));
  const abbr = (s: string) => atlas.states[s]?.abbr || s;
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const out: { ref: string; link: string; label: string; sub: string }[] = [];
    if (levels.includes('state')) atlas.stateList.forEach((st) => { const x = atlas.states[st]; if (x.name.toLowerCase().startsWith(s) || x.abbr.toLowerCase() === s) out.push({ ref: `s:${st}`, link: `/state/${st}`, label: x.name, sub: 'State' }); });
    if (levels.includes('city') && places) {
      const hits: number[] = [];
      for (let i = 0; i < places.n; i++) if (places.name[i].toLowerCase().startsWith(s) || placeLabel(places, i, abbr).toLowerCase().startsWith(s)) hits.push(i);
      hits.sort((x, y) => (places.values.population[y] ?? 0) - (places.values.population[x] ?? 0));
      hits.slice(0, levels.length === 1 ? 12 : 6).forEach((i) => out.push({ ref: `p:${places.geoid[i]}`, link: `/city/${places.geoid[i]}`, label: placeLabel(places, i, abbr), sub: `City · pop. ${(places.values.population[i] ?? 0).toLocaleString()}` }));
    }
    if (levels.includes('county')) {
      const hits: number[] = [];
      for (let i = 0; i < atlas.n; i++) if (countyLabel(atlas, i).toLowerCase().includes(s)) hits.push(i);
      hits.sort((x, y) => (atlas.counties.values.population[y] ?? 0) - (atlas.counties.values.population[x] ?? 0));
      hits.slice(0, levels.length === 1 ? 12 : 6).forEach((i) => out.push({ ref: `c:${atlas.counties.fips[i]}`, link: `/county/${atlas.counties.fips[i]}`, label: countyLabel(atlas, i), sub: `County · pop. ${(atlas.counties.values.population[i] ?? 0).toLocaleString()}` }));
    }
    return out.slice(0, 14);
  }, [q, atlas, places, levels]);
  const pick = (r: { ref: string; link: string }) => { setQ(''); setOpen(false); if (onPick) onPick(r.ref); else nav(r.link); };
  return (
    <div className={`search ${compact ? 'compact' : ''}`}>
      <input type="search" value={q} placeholder={placeholder} aria-label="Search places"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setAct(0); setTouched(true); }}
        onFocus={() => { setOpen(true); setTouched(true); }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setAct((a) => Math.min(a + 1, results.length - 1));
          if (e.key === 'ArrowUp') setAct((a) => Math.max(a - 1, 0));
          if (e.key === 'Enter' && results[act]) pick(results[act]);
        }} />
      {open && results.length > 0 && (
        <ul className="search-results">
          {results.map((r, i) => <li key={r.ref} className={i === act ? 'act' : ''} onMouseDown={() => pick(r)}><span>{r.label}</span><small>{r.sub}</small></li>)}
        </ul>
      )}
    </div>
  );
}
