import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { placeLabel, usePlaces } from '../lib/places';

export default function Palette({ pages }: { pages: { to: string; label: string }[] }) {
  const { atlas } = useAtlas();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [act, setAct] = useState(0);
  const inp = useRef<HTMLInputElement>(null);
  const places = usePlaces(open);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
      else if (e.key === 'Escape') setOpen(false);
    };
    const o = () => setOpen(true);
    window.addEventListener('keydown', h); window.addEventListener('open-palette', o);
    return () => { window.removeEventListener('keydown', h); window.removeEventListener('open-palette', o); };
  }, []);
  useEffect(() => { if (open) { setQ(''); setAct(0); setTimeout(() => inp.current?.focus(), 30); } }, [open]);
  const res = useMemo(() => {
    const s = q.trim().toLowerCase();
    const out: { to: string; label: string; kind: string }[] = pages.filter((p) => !s || p.label.toLowerCase().includes(s)).slice(0, s ? 5 : 12).map((p) => ({ ...p, kind: 'Page' }));
    if (s.length >= 2) {
      atlas.stateList.forEach((st) => { if (atlas.states[st].name.toLowerCase().startsWith(s)) out.push({ to: `/state/${st}`, label: atlas.states[st].name, kind: 'State' }); });
      if (places) { const h: number[] = []; for (let i = 0; i < places.n; i++) if (places.name[i].toLowerCase().startsWith(s)) h.push(i); h.sort((x, y) => (places.values.population[y] ?? 0) - (places.values.population[x] ?? 0)); h.slice(0, 5).forEach((i) => out.push({ to: `/city/${places.geoid[i]}`, label: placeLabel(places, i, (x) => atlas.states[x]?.abbr || x), kind: 'City' })); }
      const h: number[] = []; for (let i = 0; i < atlas.n; i++) if (atlas.counties.name[i].toLowerCase().startsWith(s)) h.push(i); h.sort((x, y) => (atlas.counties.values.population[y] ?? 0) - (atlas.counties.values.population[x] ?? 0)); h.slice(0, 4).forEach((i) => out.push({ to: `/county/${atlas.counties.fips[i]}`, label: countyLabel(atlas, i), kind: 'County' }));
    }
    return out.slice(0, 16);
  }, [q, pages, atlas, places]);
  if (!open) return null;
  const go = (to: string) => { setOpen(false); nav(to); };
  return (
    <div className="pal-bg" onClick={() => setOpen(false)}>
      <div className="pal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Command palette">
        <input ref={inp} value={q} placeholder="Jump to a page, city, county or state…" onChange={(e) => { setQ(e.target.value); setAct(0); }}
          onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAct((a) => Math.min(a + 1, res.length - 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setAct((a) => Math.max(a - 1, 0)); } else if (e.key === 'Enter' && res[act]) go(res[act].to); }} />
        <ul>{res.map((r, k) => <li key={r.kind + r.to} className={k === act ? 'act' : ''} onMouseEnter={() => setAct(k)} onClick={() => go(r.to)}><span>{r.label}</span><small>{r.kind}</small></li>)}{!res.length && <li className="muted">No matches</li>}</ul>
        <div className="pal-foot"><span>↑↓ navigate</span><span>↵ open</span><span>esc close</span></div>
      </div>
    </div>
  );
}
