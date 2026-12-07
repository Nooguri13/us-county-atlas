import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAtlas } from '../lib/data';
import { fmt } from '../lib/format';
import { loadPlaces, placeGoodPct, placeLabel, usePlaces } from '../lib/places';
import MiniMap from './MiniMap';

export function LocateButton() {
  const nav = useNavigate();
  const [st, setSt] = useState<'idle' | 'busy' | 'err'>('idle');
  const go = () => {
    if (!navigator.geolocation) return setSt('err');
    setSt('busy');
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const p = await loadPlaces();
      const c = Math.cos((coords.latitude * Math.PI) / 180);
      let bi = 0, bd = Infinity;
      for (let i = 0; i < p.n; i++) { const dy = p.lat[i] - coords.latitude, dx = (p.lon[i] - coords.longitude) * c, d = dx * dx + dy * dy; if (d < bd) { bd = d; bi = i; } }
      setSt('idle'); nav(`/city/${p.geoid[bi]}`);
    }, () => { setSt('err'); setTimeout(() => setSt('idle'), 3000); }, { timeout: 10000 });
  };
  return <button className="locate-btn" onClick={go} title="Find my city and county">{st === 'busy' ? 'Locating…' : st === 'err' ? 'Location blocked' : <><svg width="12" height="14" viewBox="0 0 12 14" style={{ marginRight: 5, verticalAlign: -2 }}><path d="M6 0a5 5 0 0 0-5 5c0 3.6 5 9 5 9s5-5.4 5-9a5 5 0 0 0-5-5zm0 7a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" fill="#ffbe2e"/></svg>Near me</>}</button>;
}

const KEYS = ['population', 'income', 'home_value', 'bachelors', 'median_age', 'wfh'];
export function PlaceOfDay() {
  const { atlas } = useAtlas();
  const p = usePlaces(true);
  if (!p) return null;
  const pool = p.geoid.map((_, i) => i).filter((i) => (p.values.population[i] ?? 0) >= 50000);
  const d = new Date(); const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const i = pool[(day * 7919) % pool.length];
  const ab = (s: string) => atlas.states[s]?.abbr || s;
  const name = placeLabel(p, i, ab);
  const ci = p.county[i] != null ? atlas.index[p.county[i]!] : -1;
  const best = p.metrics.filter((m) => m.higherIsBetter !== null).map((m) => ({ m, g: placeGoodPct(p, m.key, p.values[m.key][i]) })).filter((x) => x.g != null).sort((a, b) => b.g! - a.g!).slice(0, 3);
  return (
    <section className="container section">
      <div className="potd">
        <div className="potd-l">
          <div className="eyebrow" style={{ color: 'var(--gold)' }}>★ Place of the day · {d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}</div>
          <h2>{name}</h2>
          <div className="potd-stats">{KEYS.filter((k) => p.metricByKey[k]).map((k) => <div key={k}><b>{fmt(p.metricByKey[k] as any, p.values[k][i], { unit: true })}</b><span>{p.metricByKey[k].label}</span></div>)}</div>
          {best.length > 0 && <p className="potd-best">Ranks better than {best.map((x) => `${Math.round(x.g!)}% of US cities on ${x.m.label.toLowerCase()}`).join(' · ')}</p>}
          <div className="potd-btns"><Link className="btn gold" to={`/city/${p.geoid[i]}`}>Open city profile →</Link><Link className="btn ghost-light" to={`/compare?lv=city&a=p:${p.geoid[i]}`}>Compare it ⚔</Link></div>
        </div>
        <div className="potd-map"><MiniMap colors={atlas.counties.fips.map((_, j) => (j === ci ? '#ffbe2e' : atlas.stateOf[j] === p.geoid[i].slice(0, 2) ? '#3d6aa8' : '#1f3a5f'))} borderColor="#0b1d36" /></div>
      </div>
    </section>
  );
}
