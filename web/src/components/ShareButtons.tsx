import { useState } from 'react';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt, ordinal } from '../lib/format';
import { goodPct, pct } from '../lib/derived';
import { placeGoodPct, placeLabel, placePct, type Places } from '../lib/places';
import { gradeColor, letter, stateGrades } from '../lib/grades';
import { downloadCard, downloadVersusCard, type CardStat } from '../lib/sharecard';
import type { Area } from '../lib/areas';

function Btn({ run, label = 'Download infographic' }: { run: () => Promise<void>; label?: string }) {
  const [busy, setBusy] = useState(false);
  return <button className="btn share-btn" disabled={busy} onClick={async () => { setBusy(true); try { await run(); } finally { setBusy(false); } }}>{busy ? 'Rendering…' : `⤓ ${label}`}</button>;
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function CountyShare({ i }: { i: number }) {
  const { atlas, topo } = useAtlas();
  const name = countyLabel(atlas, i);
  const stats: CardStat[] = ['population', 'income', 'unemployment', 'life_expectancy', 'crash_deaths', 'wildfire_risk'].map((k) => {
    const m = atlas.metricByKey[k], v = atlas.counties.values[k][i], p = pct(atlas, k, v), g = goodPct(atlas, k, v);
    return { label: m.label, value: fmt(m, v, { compact: true }), sub: Number.isFinite(p) ? `${ordinal(Math.round(p))} percentile nationally` : 'No data', tone: m.higherIsBetter === null || !Number.isFinite(g) ? undefined : g >= 50 ? 'good' : 'bad' };
  });
  return <Btn run={() => downloadCard({ atlas, topo, eyebrow: 'US County Atlas · County profile', title: name, subtitle: `${atlas.states[atlas.stateOf[i]].name} · one of 3,144 US counties`, stats, highlight: [i], filename: `${slug(name)}-infographic.png` })} />;
}

export function CityShare({ i, places }: { i: number; places: Places }) {
  const { atlas, topo } = useAtlas();
  const name = placeLabel(places, i, (s) => atlas.states[s]?.abbr || s);
  const ci = places.county[i] ? atlas.index[places.county[i]!] : undefined;
  const stats: CardStat[] = ['population', 'income', 'home_value', 'bachelors', 'poverty', 'uninsured'].map((k) => {
    const m = places.metricByKey[k], v = places.values[k][i], p = placePct(places, k, v), g = placeGoodPct(places, k, v);
    return { label: m.label, value: fmt(m as any, v, { compact: true }), sub: Number.isFinite(p) ? `${ordinal(Math.round(p))} percentile of US cities` : 'No data', tone: m.higherIsBetter === null || !Number.isFinite(g) ? undefined : g >= 50 ? 'good' : 'bad' };
  });
  return <Btn run={() => downloadCard({ atlas, topo, eyebrow: 'US County Atlas · City profile', title: name, subtitle: ci !== undefined ? `${countyLabel(atlas, ci)} · one of 10,216 US cities and towns` : 'One of 10,216 US cities and towns', stats, highlight: ci !== undefined ? [ci] : [], filename: `${slug(name)}-infographic.png` })} />;
}

export function StateShare({ st }: { st: string }) {
  const { atlas, topo } = useAtlas();
  const S = atlas.states[st];
  const g = stateGrades(atlas).grades[st];
  const rank = (k: string) => { const m = atlas.metricByKey[k]; const l = atlas.stateList.filter((s) => atlas.states[s].values[k] != null).sort((a, b) => atlas.states[b].values[k]! - atlas.states[a].values[k]!); return { r: l.indexOf(st) + 1, m }; };
  const stats: CardStat[] = ['population', 'income', 'unemployment', 'life_expectancy', 'crash_deaths', 'pm25'].map((k) => { const { r, m } = rank(k); return { label: m.label, value: fmt(m, S.values[k], { compact: true }), sub: `${ordinal(r)} highest of 51` }; });
  const idx = atlas.counties.fips.map((_, i) => i).filter((i) => atlas.stateOf[i] === st);
  const l = letter(g.overall);
  return <Btn label="Download report card" run={() => downloadCard({ atlas, topo, eyebrow: 'US County Atlas · State report card', title: S.name, subtitle: `Overall rank #${g.rank} of 51 · ${S.region} region`, stats, highlight: idx, grade: { letter: l, color: gradeColor(l), note: `#${g.rank} of 51` }, filename: `${slug(S.name)}-report-card.png` })} />;
}

export function VersusShare({ A, B, wa, wb, rows }: { A: Area; B: Area; wa: number; wb: number; rows: [string, string, string, 'A' | 'B' | null][] }) {
  const { atlas, topo } = useAtlas();
  return <Btn label="Download matchup card" run={() => downloadVersusCard({ atlas, topo, a: A.name, b: B.name, wa, wb, rows, ha: A.counties, hb: B.counties, level: { city: 'Cities', county: 'Counties', state: 'States' }[A.level], filename: `${slug(A.name)}-vs-${slug(B.name)}.png` })} />;
}
