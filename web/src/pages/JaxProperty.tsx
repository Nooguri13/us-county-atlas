import { Fragment, useEffect, useMemo, useState } from 'react';
import { HexMap, Hex3D, type HexData, type HexMetric } from '../components/JaxHex';
import { geoArea, geoMercator, geoPath } from 'd3-geo';
import { scaleQuantile } from 'd3-scale';
import { interpolateYlGnBu } from 'd3-scale-chromatic';
import Panel, { PageHeader, Segmented } from '../components/Panel';
import Chart from '../components/Chart';

interface Use { code: string; desc: string; cat: string; n: number; avg: number | null; med: number | null; acres: number; land: number | null; bldg: number | null; total: number | null }
interface Zip { zip: string; city: string; n: number; avg: number | null; med: number | null; total: number | null; acres: number; sf_n: number; sf_med: number | null; sale_med: number | null; sale_n: number; sf_lot: number | null; homestead: number | null; mix: Record<string, { n: number; total: number | null }> }
interface GZip { n: number; med: number | null; sale_med: number | null; sale_n: number }
interface Grp { n: number; med: number | null; avg: number | null; acres: number | null; sale_med: number | null; sale_n: number; zip: Record<string, GZip>; price: Record<string, { n: number; med: number | null }> }
interface Jax { source: string; parcels: number; uses: Use[]; zips: Zip[]; sales: Record<string, Record<string, number>>; flood: Record<string, Record<string, { n: number; total: number | null }>>; evac: Record<string, number>; price: Record<string, { n: number; med: number | null }>; groups: Record<string, Grp>; geo: any }

const API = 'https://maps.coj.net/coj/rest/services/CityBiz/Parcels/MapServer/0/query';
const jv = (r: any) => (r.TOT_LND_VA == null && r.TOT_IMPR_V == null ? null : (r.TOT_LND_VA || 0) + (r.TOT_IMPR_V || 0));
const PAO = (re: string) => `https://paopropertysearch.coj.net/Basic/Detail.aspx?RE=${re}`;
const usd = (v: number | null | undefined) => (v == null ? '—' : v >= 1e9 ? `$${(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v).toLocaleString()}`);
const CAT_COLORS: Record<string, string> = { 'Single-family': '#1a4480', 'Condo & co-op': '#2e8540', 'Multi-family': '#0071bc', 'Mobile homes': '#9ecae1', 'Other residential': '#6baed6', 'Vacant residential': '#c9a227', Commercial: '#d83933', 'Vacant commercial': '#f2938c', Industrial: '#8c564b', 'Vacant industrial': '#c49c94', Agricultural: '#5aa02c', Institutional: '#7d4fb3', Government: '#e5a000', Miscellaneous: '#999999', Unclassified: '#cccccc' };
const cc = (c: string) => CAT_COLORS[c] || '#888';
interface ZRow { code: string; n: number; v: number; a: number }
const ZFAM: [string, string, string][] = [['PUD', 'Planned Unit Development', '#7d4fb3'], ['RLD', 'Residential Low Density', '#1a4480'], ['RMD', 'Residential Medium Density', '#0071bc'], ['RHD', 'Residential High Density', '#00a6d2'], ['RR', 'Rural Residential', '#9ecae1'], ['CCBD', 'Central Business District', '#8b0a03'], ['CC', 'Commercial Community/General', '#d83933'], ['CR', 'Commercial Residential Office', '#f2938c'], ['CO', 'Commercial Office', '#e66f5c'], ['CN', 'Commercial Neighborhood', '#fdb8ae'], ['I', 'Industrial', '#8c564b'], ['AGR', 'Agriculture', '#5aa02c'], ['PBF', 'Public Buildings & Facilities', '#e5a000'], ['ROS', 'Recreation & Open Space', '#2e8540'], ['CSV', 'Conservation', '#4d8055'], ['None', 'No zoning recorded', '#bbbbbb']];
const zfam = (code: string) => ZFAM.find(([p]) => code === p || (p !== 'I' && p !== 'CC' && code.startsWith(p)) || (p === 'CC' && code.startsWith('CC') && !code.startsWith('CCBD')) || (p === 'I' && /^I[A-Z]/.test(code))) || ['Other', 'Other districts', '#999999'];
const LU: Record<string, [string, string]> = { LDR: ['Low Density Residential', '#1a4480'], MDR: ['Medium Density Residential', '#0071bc'], HDR: ['High Density Residential', '#00a6d2'], RR: ['Rural Residential', '#9ecae1'], AGR: ['Agriculture', '#5aa02c'], CGC: ['Community/General Commercial', '#d83933'], NC: ['Neighborhood Commercial', '#fdb8ae'], RC: ['Regional Commercial', '#8b0a03'], RPI: ['Residential-Professional-Institutional', '#f2938c'], MU: ['Multi-Use', '#7d4fb3'], CBD: ['Central Business District', '#5c1111'], BP: ['Business Park', '#c49c94'], LI: ['Light Industrial', '#8c564b'], HI: ['Heavy Industrial', '#5b3a2e'], PBF: ['Public Buildings & Facilities', '#e5a000'], ROS: ['Recreation & Open Space', '#2e8540'], CSV: ['Conservation', '#4d8055'], 'WD/WR': ['Water-Dependent/Water-Related', '#4f97a3'], WATER: ['Water', '#73b3e7'], None: ['No land use recorded', '#bbbbbb'] };

function ZipMap({ jax, value, sel, onSel }: { jax: Jax; value: (z: Zip) => number | null; sel: string | null; onSel: (z: string) => void }) {
  const W = 620, H = 560;
  const byZip = useMemo(() => Object.fromEntries(jax.zips.map((z) => [z.zip, z])), [jax]);
  const feats = useMemo(() => jax.geo.features.filter((f: any) => byZip[f.properties.zip]).map((f: any) => {
    if (geoArea(f) <= 2 * Math.PI) return f;
    const rev = (polys: any[]) => polys.map((rings: any[]) => rings.map((r: any[]) => [...r].reverse()));
    const g = f.geometry;
    return { ...f, geometry: g.type === 'Polygon' ? { ...g, coordinates: rev([g.coordinates])[0] } : { ...g, coordinates: rev(g.coordinates) } };
  }), [jax, byZip]);
  const proj = useMemo(() => geoMercator().fitSize([W, H], { type: 'FeatureCollection', features: feats } as any), [feats]);
  const path = geoPath(proj);
  const vals = jax.zips.map(value).filter((v): v is number => v != null);
  const sc = scaleQuantile<string>().domain(vals).range([0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((t) => interpolateYlGnBu(t)));
  const [hov, setHov] = useState<string | null>(null);
  const h = hov ? byZip[hov] : null;
  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }}>
        {feats.map((f: any, k: number) => { const z = byZip[f.properties.zip]; const v = value(z); return <path key={k} d={path(f) || ''} fill={v == null ? '#eee' : sc(v)} stroke={sel === z.zip ? '#d83933' : '#fff'} strokeWidth={sel === z.zip ? 3 : 0.8} style={{ cursor: 'pointer' }} onMouseEnter={() => setHov(z.zip)} onMouseLeave={() => setHov(null)} onClick={() => onSel(z.zip)} />; })}
      </svg>
      {h && <div className="jx-tip"><b>{h.zip} · {h.city}</b><span>{h.n.toLocaleString()} parcels · median {usd(h.med)}</span><span>Single-family median {usd(h.sf_med)}</span><span>2024–26 median sale {usd(h.sale_med)}</span></div>}
    </div>
  );
}

function Lookup({ uses }: { uses: Use[] }) {
  const [no, setNo] = useState(''); const [st, setSt] = useState(''); const [zip, setZip] = useState(''); const [use, setUse] = useState(''); const [re, setRe] = useState('');
  const [rows, setRows] = useState<any[] | null>(null); const [open, setOpen] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const esc = (s: string) => s.replace(/'/g, "''").toUpperCase().trim();
  const run = async () => {
    const w: string[] = [];
    if (re.trim()) w.push(`RE_NOSPACE = '${esc(re).replace(/[^0-9]/g, '')}'`);
    if (no.trim()) w.push(`STREET_NO = '${esc(no)}'`);
    if (st.trim()) w.push(`ST_NAME LIKE '${esc(st)}%'`);
    if (zip.trim()) w.push(`ZIPCODE = ${parseInt(zip) || 0}`);
    if (use) w.push(`PUSE = '${use}'`);
    if (!re.trim() && !st.trim()) { setErr('Enter an RE # or a street name.'); return; }
    setBusy(true); setErr('');
    try {
      const p = new URLSearchParams({ where: w.join(' AND '), outFields: 'RE,RE_NOSPACE,STREET_NO,ST_NAME,ST_TYPE,ST_DIR,UNIT_NO,ADDRCITY,ZIPCODE,PUSE,DESCPU,CAMA_VAL,TOT_LND_VA,TOT_BLD_VA,TOT_IMPR_V,CURREXEMPT,ACRES,NBBLDGS,SALESLYY,SALESLMM,SALESLDD,FLD_ZONE,EVAC_TYPE,ZON_LABEL,LND_LABEL', returnGeometry: 'false', orderByFields: 'ST_NAME,STREET_NO', resultRecordCount: '100', f: 'json' });
      const d = await (await fetch(`${API}?${p}`)).json();
      if (d.error) throw new Error(d.error.message);
      setRows(d.features.map((f: any) => f.attributes));
    } catch (e) { setErr('Lookup failed: ' + (e as Error).message); setRows(null); }
    setBusy(false);
  };
  return (
    <Panel title="Property lookup" subtitle="Live search of the City of Jacksonville parcel service. Each result links to its official Property Appraiser record.">
      <form className="jx-form" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <label className="field"><span>RE #</span><input value={re} onChange={(e) => setRe(e.target.value)} placeholder="000006-0030" /></label>
        <label className="field"><span>Street #</span><input value={no} onChange={(e) => setNo(e.target.value)} placeholder="2503" /></label>
        <label className="field"><span>Street name</span><input value={st} onChange={(e) => setSt(e.target.value)} placeholder="SUMMERFIELD" /></label>
        <label className="field"><span>Zip</span><input value={zip} onChange={(e) => setZip(e.target.value)} placeholder="32234" /></label>
        <label className="field"><span>Property Use</span><select value={use} onChange={(e) => setUse(e.target.value)}><option value="">All uses</option>{[...uses].sort((a, b) => a.code.localeCompare(b.code)).map((u) => <option key={u.code + u.desc} value={u.code}>{u.code} {u.desc}</option>)}</select></label>
        <button className="btn gold" disabled={busy}>{busy ? 'Searching…' : 'Search'}</button>
      </form>
      {err && <p style={{ color: '#d83933' }}>{err}</p>}
      {rows && <>
        <p className="small muted">{rows.length === 100 ? 'First 100 matches. Add a street # or zip to narrow.' : `${rows.length} match${rows.length === 1 ? '' : 'es'}.`}</p>
        <div className="table-scroll"><table className="data"><thead><tr><th>RE #</th><th>Street #</th><th>Street Name</th><th>Type</th><th>Direction</th><th>Unit</th><th>City</th><th>Zip</th><th>Property Use</th><th className="num">Just value</th><th className="num">Acres</th><th>Last sale</th><th></th></tr></thead><tbody>
          {rows.map((r) => <Fragment key={r.RE_NOSPACE + r.UNIT_NO}><tr className="jx-row" onClick={() => setOpen(open === r.RE_NOSPACE ? null : r.RE_NOSPACE)}><td><a href={PAO(r.RE_NOSPACE)} target="_blank" rel="noreferrer">{r.RE}</a></td><td>{r.STREET_NO}</td><td>{r.ST_NAME}</td><td>{r.ST_TYPE}</td><td>{r.ST_DIR}</td><td>{r.UNIT_NO}</td><td>{(r.ADDRCITY || '').trim()}</td><td>{r.ZIPCODE}</td><td className="small">{r.PUSE} {r.DESCPU}</td><td className="num">{usd(jv(r))}</td><td className="num">{r.ACRES?.toFixed(2)}</td><td>{r.SALESLYY ? `${r.SALESLMM}/${r.SALESLDD}/${r.SALESLYY}` : '—'}</td><td className="small">{open === r.RE_NOSPACE ? '▲ Hide' : '▼ Details'}</td></tr>
            {open === r.RE_NOSPACE && <tr><td colSpan={13} className="jx-detail"><div className="jx-dgrid">{([['Just (market) value', usd(jv(r))], ['Land value', usd(r.TOT_LND_VA)], ['Building value', usd(r.TOT_BLD_VA)], ['Extra features (pools, docks…)', usd(r.TOT_IMPR_V != null && r.TOT_BLD_VA != null ? r.TOT_IMPR_V - r.TOT_BLD_VA : null)], ['Exemptions', usd(r.CURREXEMPT)], ['Last sale price', usd(r.CAMA_VAL)], ['Last sale date', r.SALESLYY ? `${r.SALESLMM}/${r.SALESLDD}/${r.SALESLYY}` : '—'], ['Acres', r.ACRES?.toFixed(3)], ['Buildings', r.NBBLDGS], ['Property Use', `${r.PUSE} ${r.DESCPU}`], ['Zoning', r.ZON_LABEL], ['Future land use', r.LND_LABEL], ['FEMA flood zone', r.FLD_ZONE], ['Evacuation zone', r.EVAC_TYPE]] as [string, any][]).map(([k, v]) => <div key={k}><span>{k}</span><b>{v == null || String(v).trim() === '' ? '—' : v}</b></div>)}</div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}><a className="btn" href={PAO(r.RE_NOSPACE)} target="_blank" rel="noreferrer">Value history, sales history & taxes (official record) ↗</a><a className="btn ghost" href="https://maps.coj.net/jaxgis/" target="_blank" rel="noreferrer">JaxGIS map ↗</a></div></td></tr>}
          </Fragment>)}
        </tbody></table></div>
      </>}
      <p className="small muted" style={{ marginBottom: 0 }}>Owner names aren't shown here; they're on the official record. Also see the <a href="https://maps.coj.net/jaxgis/" target="_blank" rel="noreferrer">JaxGIS map</a> and the <a href="https://www.jacksonville.gov/departments/property-appraiser" target="_blank" rel="noreferrer">Property Appraiser</a>.</p>
    </Panel>
  );
}

export default function JaxProperty() {
  const [jax, setJax] = useState<Jax | null>(null);
  const [mv, setMv] = useState<'gmed' | 'gsale' | 'gn' | 'med' | 'homestead'>('gmed');
  const [grp, setGrp] = useState('Single-family');
  const [cmp, setCmp] = useState<string[]>(['Single-family', 'Multi-family', 'Condo & co-op', 'Commercial', 'Industrial']);
  const [sel, setSel] = useState<string | null>(null);
  const [cat, setCat] = useState<string>('All');
  useEffect(() => { fetch(`${import.meta.env.BASE_URL}data/jax.json`).then((r) => r.json()).then(setJax); }, []);
  const [hex, setHex] = useState<HexData | null>(null);
  const [hm, setHm] = useState<HexMetric>('med');
  const [h3, setH3] = useState(false);
  const [hg, setHg] = useState<'all' | 'grp'>('grp');
  useEffect(() => { fetch(`${import.meta.env.BASE_URL}data/jax_hex.json`).then((r) => r.json()).then(setHex); }, []);
  const [ls, setLs] = useState<{ k: string; d: number }>({ k: 'med', d: -1 });
  const [mh, setMh] = useState(110);
  const [mon, setMon] = useState<Record<string, Record<string, [number, number | null]>> | null>(null);
  useEffect(() => { fetch(`${import.meta.env.BASE_URL}data/jax_month.json`).then((r) => r.json()).then(setMon); }, []);
  const [pg, setPg] = useState('Single-family');
  const [zon, setZon] = useState<{ zoning: ZRow[]; landuse: ZRow[] } | null>(null);
  useEffect(() => { fetch(`${import.meta.env.BASE_URL}data/jax_zoning.json`).then((r) => r.json()).then(setZon); }, []);
  const [zk, setZk] = useState<'zoning' | 'landuse'>('zoning');
  const [zm, setZm] = useState<'n' | 'v' | 'a'>('v');
  const [bud, setBud] = useState(350000);
  const [za, setZa] = useState('32207');
  const [zb, setZb] = useState('32256');
  useEffect(() => { const m = document.querySelector('.masthead') as HTMLElement | null; if (m) setMh(m.offsetHeight); }, [jax]);
  if (!jax) return <div className="container section">Loading Jacksonville property data…</div>;
  const cats = Object.entries(jax.uses.reduce((m, u) => { (m[u.cat] ||= { n: 0, total: 0, acres: 0 }); m[u.cat].n += u.n; m[u.cat].total += u.total || 0; m[u.cat].acres += u.acres; return m; }, {} as Record<string, { n: number; total: number; acres: number }>)).sort((a, b) => b[1].n - a[1].n);
  const total = cats.reduce((s, [, v]) => s + v.total, 0);
  const uses = jax.uses.filter((u) => cat === 'All' || u.cat === cat);
  const z = sel ? jax.zips.find((x) => x.zip === sel) : null;
  const G = jax.groups[grp];
  const gl = grp.toLowerCase();
  const price = Object.entries(G.price).filter(([y, p]) => p.n >= 10 && +y >= 1970);
  const gz = (zip: string) => G.zip[zip];
  const groupNames = Object.keys(jax.groups).filter((g) => jax.groups[g].n > 0);
  const cmpYears = Array.from({ length: 2026 - 1985 + 1 }, (_, i) => String(1985 + i));
  const years = Object.keys(jax.sales).map(Number).filter((y) => y >= 1970);
  const pie = (data: { name: string; value: number }[]): any => ({ tooltip: { trigger: 'item' }, series: [{ type: 'pie', radius: ['38%', '64%'], center: ['50%', '50%'], minShowLabelAngle: 6, avoidLabelOverlap: true, label: { fontSize: 11 }, data: data.map((d) => ({ ...d, itemStyle: { color: cc(d.name) } })) }] });
  const FZ = ['Coastal high hazard (VE)', '1% annual chance (A/AE)', '0.2% annual chance (500-yr)'];
  const floodShare = groupNames.map((g) => { const t = cats.find(([c]) => c === g)?.[1].total || 0; const f = FZ.slice(0, 2).reduce((a, k) => a + (jax.flood[k]?.[g]?.total || 0), 0); return [g, t ? Math.round(1000 * f / t) / 10 : 0] as [string, number]; }).sort((a, b) => b[1] - a[1]);
  const LB: [string, string][] = [['zip', 'ZIP'], ['city', 'City'], ['n', 'Parcels'], ['med', 'Median just value'], ['sf_med', 'Single-family median'], ['sale_med', "Median sale '24–26"], ['homestead', 'Homestead %'], ['total', 'Total value']];
  const maxMed = Math.max(...jax.zips.map((x) => x.med || 0));
  const pulse = (() => {
    const d = mon?.[pg] || {}; const months = Object.keys(d).sort().slice(0, -2);
    const roll = months.map((_, i) => { const xs = months.slice(Math.max(0, i - 2), i + 1).map((m) => d[m][1]).filter((v): v is number => v != null); return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null; });
    const last12 = months.slice(-12), prev12 = months.slice(-24, -12);
    const sum = (ms: string[]) => ms.reduce((a, m) => a + (d[m]?.[0] || 0), 0);
    const r0 = roll[roll.length - 1], r1 = roll[roll.length - 13];
    const kpis: [string, string][] = [[sum(last12).toLocaleString(), `sales, last 12 months (to ${months[months.length - 1] || ''})`], [usd(r0), 'median price, latest 3-month average'], [r0 && r1 ? (r0 >= r1 ? '+' : '') + (100 * (r0 - r1) / r1).toFixed(1) + '%' : '—', 'price change vs a year earlier'], [usd(Math.max(...roll.filter((v): v is number => v != null))), 'highest 3-month average since 2015']];
    void prev12; return { d, months, roll, kpis };
  })();
  const budHex = hex ? hex.hexes.filter((h) => (h.g['Single-family']?.[1] ?? Infinity) <= bud) : [];
  const budHomes = budHex.reduce((a, h) => a + (h.g['Single-family']?.[0] || 0), 0);
  const budZips = jax.zips.filter((x) => x.sf_med != null && x.sf_med <= bud).sort((a, b) => (b.sf_med || 0) - (a.sf_med || 0));
  const zipOpts = [...jax.zips].sort((a, b) => a.zip.localeCompare(b.zip)).map((x) => <option key={x.zip} value={x.zip}>{x.zip} · {x.city}</option>);
  const ZA = jax.zips.find((x) => x.zip === za), ZB = jax.zips.find((x) => x.zip === zb);
  const pctf = (v: number | null) => v == null ? '—' : v + '%';
  const VSROWS: [string, (x: any) => number | null, (v: number | null) => string][] = [['Parcels', (x) => x.n, (v) => v == null ? '—' : v.toLocaleString()], ['Median just value', (x) => x.med, usd], ['Average just value', (x) => x.avg, usd], ['Single-family median', (x) => x.sf_med, usd], ["Median sale '24–26", (x) => x.sale_med, usd], ["Sales '24–26", (x) => x.sale_n, (v) => v == null ? '—' : v.toLocaleString()], ['Homestead share', (x) => x.homestead, pctf], ['Average home lot (acres)', (x) => x.sf_lot, (v) => v == null ? '—' : v.toFixed(2)], ['Total just value', (x) => x.total, usd], ['Total acres', (x) => x.acres, (v) => v == null ? '—' : Math.round(v).toLocaleString()]];
  const zrows = zon ? [...zon[zk]].sort((a, b) => b[zm] - a[zm]) : [];
  const zfmt = (v: number) => zm === 'v' ? usd(v) : Math.round(v).toLocaleString();
  const zfams: [string, number, string][] = zk === 'zoning' ? Object.values(zrows.reduce((m, r) => { const [, name, c] = zfam(r.code); (m[name] ||= [name, 0, c]); m[name][1] += r[zm]; return m; }, {} as Record<string, [string, number, string]>)).sort((a, b) => b[1] - a[1]) : zrows.map((r) => [LU[r.code]?.[0] || r.code, r[zm], LU[r.code]?.[1] || '#999']);
  const tree = cats.map(([g, v]) => ({ name: g, value: Math.round(v.total), itemStyle: { color: cc(g) }, children: jax.uses.filter((u) => u.cat === g && (u.total || 0) > 0).map((u) => ({ name: `${u.code} ${u.desc}`, value: Math.round(u.total || 0), n: u.n })) }));
  const sfG = jax.groups['Single-family'];
  const topZip = [...jax.zips].filter((x) => x.sf_med).sort((a, b) => (b.sf_med || 0) - (a.sf_med || 0))[0];
  const lowZip = [...jax.zips].filter((x) => x.sf_med && x.sf_n > 200).sort((a, b) => (a.sf_med || 0) - (b.sf_med || 0))[0];
  const fl100 = ['Coastal high hazard (VE)', '1% annual chance (A/AE)'].reduce((a, k) => a + Object.values(jax.flood[k] || {}).reduce((b, x) => b + (x.total || 0), 0), 0);
  const sfCat = cats.find(([c]) => c === 'Single-family')?.[1];
  const pud = zon?.zoning.find((r) => r.code === 'PUD');
  const zTot = zon ? zon.zoning.reduce((a, r) => a + r.v, 0) : 0;
  const under300 = hex ? hex.hexes.reduce((a, h) => a + ((h.g['Single-family']?.[1] ?? Infinity) <= 300000 ? h.g['Single-family'][0] : 0), 0) : 0;
  const findings: [string, string, string][] = [
    [sfCat ? Math.round(100 * sfCat.n / jax.parcels) + '%' : '', 'of parcels are single-family homes', sfCat ? `They hold ${Math.round(100 * sfCat.total / total)}% of Duval's ${usd(total)} in just value; the median home is worth ${usd(sfG.med)}.` : ''],
    [topZip ? (topZip.sf_med! / (sfG.med || 1)).toFixed(1) + '×' : '', `${topZip?.city} (${topZip?.zip}) vs the county`, topZip && lowZip ? `Its median home is ${usd(topZip.sf_med)}, against ${usd(sfG.med)} countywide and ${usd(lowZip.sf_med)} in ${lowZip.zip}, the lowest-priced ZIP with 200+ homes.` : ''],
    [usd(fl100), 'sits in the 100-year floodplain', `That's ${(100 * fl100 / total).toFixed(1)}% of all property value, in FEMA zones VE and A/AE.`],
    [pulse.kpis[2]?.[0] || '', 'single-family price change in a year', `The 3-month median sale price is ${pulse.kpis[1]?.[0]}, against a peak of ${pulse.kpis[3]?.[0]} since 2015.`],
    [hex ? Math.round(100 * under300 / (sfG.n || 1)) + '%' : '…', 'of homes are in neighborhoods with a median under $300K', 'Based on the 0.5 km neighborhood hexagons; try other budgets in the budget finder.'],
    [pud ? Math.round(100 * pud.n / jax.parcels) + '%' : '…', 'of parcels are zoned PUD', pud ? `Planned Unit Developments hold ${Math.round(100 * pud.v / (zTot || 1))}% of all just value, more than any other zoning district.` : ''],
  ];
  const mvLabel = { gmed: `Median just value, ${gl}`, gsale: `Median sale price of ${gl} parcels sold 2024–2026`, gn: `Number of ${gl} parcels`, med: 'Median just value, all parcels', homestead: 'Homestead share of single-family homes (%)' }[mv];
  return (
    <>
      <div className="jx-hero">
        {hex && <div className="jx-hero-bg"><Hex3D data={hex} grp="All" metric="med" cc={cc} height={470} bg /></div>}
        <div className="container jx-hero-in">
          <div className="eyebrow">Jacksonville · Duval County, Florida</div>
          <h1>Jacksonville property explorer</h1>
          <p>All {jax.parcels.toLocaleString()} parcels in Duval County, summarized by every Property Use, ZIP code, neighborhood, sale year and flood zone, plus a live lookup of any property on the City's official parcel service.</p>
          <div className="jx-hero-kpis">
            {[[jax.parcels.toLocaleString(), 'parcels'], [usd(total), 'total just value'], [String(jax.uses.length), 'Property Use codes'], [String(groupNames.length), 'Property Use groups'], [String(jax.zips.length), 'ZIP codes'], [hex ? hex.hexes.length.toLocaleString() : '…', 'neighborhood hexagons']].map(([b, t]) => <div key={t}><b>{b}</b><span>{t}</span></div>)}
          </div>
          <div className="jx-hero-by">Built by Sai Rithwik Nooguri · Data: City of Jacksonville JaxGIS &amp; Duval County Property Appraiser</div>
        </div>
      </div>
      <nav className="jx-nav" style={{ top: mh }}><div className="container">{[['findings', 'Key findings'], ['lookup', 'Lookup'], ['uses', 'Property Use'], ['zipmap', 'ZIP map'], ['hex', 'Hex map'], ['history', 'Price history'], ['compare', 'Compare groups'], ['pulse', 'Market pulse'], ['budget', 'Budget finder'], ['flood', 'Flood risk'], ['leader', 'ZIP leaderboard'], ['zipvs', 'ZIP vs ZIP'], ['zoning', 'Zoning'], ['codes', 'All codes'], ['more', 'More charts']].map(([id, l]) => <a key={id} href={'#' + id} onClick={(e) => { e.preventDefault(); const el = document.getElementById(id); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - mh - 56, behavior: 'smooth' }); }}>{l}</a>)}</div></nav>
      <div className="container section">
        <div id="findings" />
        <div className="jx-find">{findings.map(([big, head, body], i) => <div key={i}><b>{big}</b><h4>{head}</h4><p>{body}</p></div>)}</div>
        <div style={{ height: 18 }} />
        <div id="lookup" />
        <Lookup uses={jax.uses} />
        <div style={{ height: 18 }} />
        <div className="grid g2">
          <Panel title="Parcels by Property Use group"><Chart option={pie(cats.map(([name, v]) => ({ name, value: v.n })))} height={340} /></Panel>
          <Panel title="Just value by Property Use group" subtitle="Where Duval's property value sits"><Chart option={pie(cats.map(([name, v]) => ({ name, value: Math.round(v.total) })))} height={340} /></Panel>
        </div>
        <div style={{ height: 18 }} />
        <div id="uses" />
        <Panel title="Property Use focus" subtitle="Pick any Property Use group. The ZIP map, ZIP breakdown and price history below switch to it.">
          <div className="jx-chips">{groupNames.map((g) => <button key={g} className={g === grp ? 'on' : ''} onClick={() => setGrp(g)}><span className="jx-dot" style={{ background: cc(g) }} />{g} <small>{jax.groups[g].n.toLocaleString()}</small></button>)}</div>
          <div className="potd-stats jx-gs">{[[G.n.toLocaleString(), `${gl} parcels`], [(100 * G.n / jax.parcels).toFixed(1) + '%', 'of all parcels'], [usd(G.med), 'median just value'], [usd(G.avg), 'average just value'], [usd(G.sale_med), `median sale '24–26 (${G.sale_n.toLocaleString()} sales)`], [G.acres != null ? G.acres.toFixed(2) + ' ac' : '—', 'average parcel size']].map(([b, t]) => <div key={t}><b>{b}</b><span>{t}</span></div>)}</div>
        </Panel>
        <div style={{ height: 18 }} />
        <div id="zipmap" />
        <Panel title={`ZIP code map: ${grp}`} subtitle={`${mvLabel}. Click a ZIP for its breakdown.`} actions={<Segmented value={mv} onChange={setMv} options={[{ value: 'gmed', label: 'Just value' }, { value: 'gsale', label: 'Sale price' }, { value: 'gn', label: 'Parcels' }, { value: 'med', label: 'All uses' }, { value: 'homestead', label: 'Homestead %' }]} />}>
          <div className="jx-mapgrid">
            <ZipMap jax={jax} value={(x) => mv === 'gmed' ? gz(x.zip)?.med ?? null : mv === 'gsale' ? (gz(x.zip)?.sale_n ?? 0) >= 5 ? gz(x.zip)!.sale_med : null : mv === 'gn' ? gz(x.zip)?.n ?? null : x[mv]} sel={sel} onSel={setSel} />
            <div>{z ? <>
              <h3 style={{ marginTop: 0 }}>{z.zip} · {z.city}</h3>
              <h4 className="jx-sub"><span className="jx-dot" style={{ background: cc(grp) }} />{grp} in {z.zip}</h4>
              <div className="potd-stats jx-zs">{[[(gz(z.zip)?.n ?? 0).toLocaleString(), 'parcels'], [usd(gz(z.zip)?.med), 'median just value'], [usd(gz(z.zip)?.sale_med), `median sale '24–26 (${gz(z.zip)?.sale_n ?? 0})`]].map(([b, t]) => <div key={t}><b>{b}</b><span>{t}</span></div>)}</div>
              <h4 className="jx-sub">All parcels in {z.zip}</h4>
              <div className="potd-stats jx-zs">{[[z.n.toLocaleString(), 'parcels'], [usd(z.med), 'median value'], [usd(z.sf_med), 'median single-family'], [usd(z.sale_med), `median sale '24–26 (${z.sale_n})`], [z.homestead != null ? z.homestead + '%' : '—', 'homesteaded'], [z.sf_lot != null ? z.sf_lot.toFixed(2) + ' ac' : '—', 'avg home lot'], [usd(z.total), 'total value']].map(([b, s]) => <div key={s}><b>{b}</b><span>{s}</span></div>)}</div>
              <Chart option={pie(Object.entries(z.mix).map(([name, v]) => ({ name, value: v.n })).sort((a, b) => b.value - a.value))} height={260} />
            </> : <p className="muted">Click any ZIP code on the map to see its property mix and values.</p>}</div>
          </div>
        </Panel>
        <div style={{ height: 18 }} />
        <div id="hex" />
        {hex && <Panel title={`Neighborhood hex map: ${hg === 'grp' ? grp : 'all Property Uses'}`} subtitle={`Duval split into ${hex.hexes.length.toLocaleString()} hexagons about 0.5 km across, each summarizing the parcels inside it (hexagons with fewer than 5 parcels are left out). ${hm === 'top' ? 'Color: the most common Property Use.' : hm === 'n' ? 'Color: number of parcels.' : hm === 'sale' ? 'Color: median single-family sale price, 2024–26 (hexagons with 5+ sales).' : hm === 'dens' ? 'Color: total just value per acre of hexagon area.' : 'Color: median just value (5+ parcels).'} Hover a hexagon for details${h3 ? '; drag to rotate, scroll to zoom' : ''}.`} actions={<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Segmented value={hg} onChange={setHg} options={[{ value: 'grp', label: grp }, { value: 'all', label: 'All uses' }]} /><Segmented value={hm} onChange={setHm} options={[{ value: 'med', label: 'Just value' }, { value: 'n', label: 'Parcels' }, { value: 'sale', label: 'SF sale price' }, { value: 'dens', label: '$ per acre' }, { value: 'top', label: 'Main use' }]} /><Segmented value={h3 ? '3d' : '2d'} onChange={(v) => setH3(v === '3d')} options={[{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }]} /></div>}>
          {h3 ? <Hex3D data={hex} grp={hg === 'grp' && hm !== 'top' ? grp : 'All'} metric={hm} cc={cc} /> : <HexMap data={hex} grp={hg === 'grp' && hm !== 'top' ? grp : 'All'} metric={hm} cc={cc} />}
          {hm === 'top' && <div className="jx-chips" style={{ marginTop: 10 }}>{groupNames.map((g) => <span key={g} className="jx-sub" style={{ margin: 0 }}><span className="jx-dot" style={{ background: cc(g) }} />{g}</span>)}</div>}
        </Panel>}
        {hex && <><div id="budget" />
        <Panel title="Home budget finder" subtitle="Drag the slider to set a budget. Neighborhood hexagons where the median single-family just value fits it stay colored; the rest are greyed out.">
          <div className="jx-budget"><label>Budget <b>{usd(bud)}</b></label><input type="range" min={100000} max={1500000} step={25000} value={bud} onChange={(e) => setBud(+e.target.value)} />
            <div className="jx-bstats"><div><b>{budHex.length.toLocaleString()}</b><span>neighborhoods fit</span></div><div><b>{budHomes.toLocaleString()}</b><span>single-family homes in them</span></div><div><b>{Math.round(100 * budHomes / (jax.groups['Single-family'].n || 1))}%</b><span>of Duval's single-family homes</span></div></div></div>
          <div className="jx-mapgrid"><HexMap data={hex} grp="Single-family" metric="med" cc={cc} keep={(h) => (h.g['Single-family']?.[1] ?? Infinity) <= bud} />
            <div><h4 className="jx-sub">ZIP codes with a single-family median within {usd(bud)}</h4>
              <div className="jx-zlist">{budZips.length ? budZips.map((zz) => <button key={zz.zip} onClick={() => { setSel(zz.zip); const el = document.getElementById('zipmap'); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - mh - 56, behavior: 'smooth' }); }}><b>{zz.zip}</b><span>{zz.city}</span><em>{usd(zz.sf_med)}</em></button>) : <p className="muted">No ZIP code has a median this low; lower-priced pockets still show on the map.</p>}</div></div></div>
        </Panel>
        <div style={{ height: 18 }} /></>}
        <div id="history" />
        <Panel title={`${grp} sale price history, ${price[0]?.[0] ?? ''}–${price[price.length - 1]?.[0] ?? ''}`} subtitle="Median price of each parcel's most recent sale of $10K or more, by year of that sale (older sales are only counted if the parcel hasn't sold since). Years with fewer than 10 sales are hidden. A sale covering several parcels shows the full price on each, which inflates medians for vacant land and commercial groups. Bars: number of those sales. Nominal dollars.">
          <Chart option={{ tooltip: { trigger: 'axis' }, legend: { top: 0 }, grid: { left: 70, right: 70, top: 40, bottom: 50 }, dataZoom: [{ type: 'slider', height: 16, bottom: 6 }], xAxis: { type: 'category', data: price.map(([y]) => y) }, yAxis: [{ type: 'value', axisLabel: { formatter: (v: number) => usd(v) } }, { type: 'value', splitLine: { show: false } }], series: [{ name: 'Median sale price', type: 'line', smooth: true, symbol: 'none', lineStyle: { width: 3, color: cc(grp) }, itemStyle: { color: cc(grp) }, areaStyle: { opacity: 0.12, color: cc(grp) }, data: price.map(([, p]) => p.med) }, { name: 'Parcels sold', type: 'bar', yAxisIndex: 1, itemStyle: { color: 'rgba(250,180,40,.55)' }, data: price.map(([, p]) => p.n) }] } as any} height={360} />
        </Panel>
        <div style={{ height: 18 }} />
        <div id="compare" />
        <Panel title="Compare Property Use groups" subtitle="Median sale price by year of most recent sale, 1985–2026 (years with fewer than 10 sales are blank). Click groups to add or remove them.">
          <div className="jx-chips">{groupNames.map((g) => <button key={g} className={cmp.includes(g) ? 'on' : ''} onClick={() => setCmp(cmp.includes(g) ? cmp.filter((x) => x !== g) : [...cmp, g])}><span className="jx-dot" style={{ background: cc(g) }} />{g}</button>)}</div>
          <Chart option={{ tooltip: { trigger: 'axis', valueFormatter: (v: number) => usd(v) }, legend: { type: 'scroll', top: 0 }, grid: { left: 70, right: 20, top: 40, bottom: 50 }, dataZoom: [{ type: 'slider', height: 16, bottom: 6 }], xAxis: { type: 'category', data: cmpYears }, yAxis: { type: 'log', axisLabel: { formatter: (v: number) => usd(v) } }, series: cmp.map((g) => ({ name: g, type: 'line', smooth: true, symbol: 'none', connectNulls: false, lineStyle: { width: 2.5, color: cc(g) }, itemStyle: { color: cc(g) }, data: cmpYears.map((y) => { const p = jax.groups[g].price[y]; return p && p.n >= 10 ? p.med : null; }) })) } as any} height={380} />
        </Panel>
        <div style={{ height: 18 }} />
        <div className="grid g2">
          <Panel title="Median just value by Property Use group"><Chart option={{ tooltip: { trigger: 'axis', valueFormatter: (v: number) => usd(v) }, grid: { left: 140, right: 30, top: 10, bottom: 30 }, xAxis: { type: 'log', axisLabel: { formatter: (v: number) => usd(v) } }, yAxis: { type: 'category', inverse: true, data: [...groupNames].sort((a, b) => (jax.groups[b].med || 0) - (jax.groups[a].med || 0)) }, series: [{ type: 'bar', data: [...groupNames].sort((a, b) => (jax.groups[b].med || 0) - (jax.groups[a].med || 0)).map((g) => ({ value: jax.groups[g].med, itemStyle: { color: cc(g) } })) }] } as any} height={420} /></Panel>
          <Panel title="Recent sales by Property Use group" subtitle="Parcels sold 2024–2026 for $10K or more, and their median price"><Chart option={{ tooltip: { trigger: 'axis' }, legend: { top: 0 }, grid: { left: 140, right: 60, top: 40, bottom: 30 }, xAxis: [{ type: 'value', name: 'sales' }, { type: 'value', show: false }], yAxis: { type: 'category', inverse: true, data: [...groupNames].sort((a, b) => jax.groups[b].sale_n - jax.groups[a].sale_n) }, series: [{ name: 'Sales', type: 'bar', data: [...groupNames].sort((a, b) => jax.groups[b].sale_n - jax.groups[a].sale_n).map((g) => ({ value: jax.groups[g].sale_n, itemStyle: { color: cc(g) } })) }, { name: 'Median price', type: 'scatter', xAxisIndex: 1, symbolSize: 12, itemStyle: { color: '#0b1d36' }, tooltip: { valueFormatter: (v: number) => usd(v) }, data: [...groupNames].sort((a, b) => jax.groups[b].sale_n - jax.groups[a].sale_n).map((g) => jax.groups[g].sale_med) }] } as any} height={420} /></Panel>
        </div>
        <div style={{ height: 18 }} />
        {mon && <><div id="pulse" />
        <Panel title={`Monthly market pulse: ${pg}`} subtitle="Parcels sold for $10K or more each month since 2015, by month of each parcel's most recent sale, with the median price and its 3-month average. Parcels that sold again later count only in their latest month, so earlier months are undercounted. The two most recent months are left out because new sales take time to be recorded.">
          <div className="jx-chips">{Object.keys(mon).map((g) => <button key={g} className={g === pg ? 'on' : ''} onClick={() => setPg(g)}><span className="jx-dot" style={{ background: g === 'All parcels' ? '#0b1d36' : cc(g) }} />{g}</button>)}</div>
          <div className="potd-stats jx-gs jx-gs4">{pulse.kpis.map(([b, t]) => <div key={t}><b>{b}</b><span>{t}</span></div>)}</div>
          <Chart option={{ tooltip: { trigger: 'axis' }, legend: { top: 0 }, grid: { left: 70, right: 60, top: 40, bottom: 50 }, dataZoom: [{ type: 'slider', height: 16, bottom: 6 }], xAxis: { type: 'category', data: pulse.months }, yAxis: [{ type: 'value', axisLabel: { formatter: (v: number) => usd(v) } }, { type: 'value', splitLine: { show: false } }], series: [{ name: 'Sales', type: 'bar', yAxisIndex: 1, itemStyle: { color: 'rgba(250,180,40,.55)' }, data: pulse.months.map((m) => pulse.d[m]?.[0] ?? null) }, { name: 'Median price', type: 'line', symbol: 'none', lineStyle: { width: 1, color: '#9aa9bd' }, itemStyle: { color: '#9aa9bd' }, data: pulse.months.map((m) => pulse.d[m]?.[1] ?? null), tooltip: { valueFormatter: (v: number) => usd(v) } }, { name: '3-month average', type: 'line', smooth: true, symbol: 'none', lineStyle: { width: 3, color: pg === 'All parcels' ? '#0b1d36' : cc(pg) }, itemStyle: { color: pg === 'All parcels' ? '#0b1d36' : cc(pg) }, data: pulse.roll, tooltip: { valueFormatter: (v: number) => usd(v) } }] } as any} height={380} />
        </Panel>
        <div style={{ height: 18 }} /></>}
        <div id="flood" />
        <Panel title="Flood risk exposure" subtitle="Parcels and just value inside FEMA flood zones. VE is the coastal high-hazard zone with wave action; A/AE is the 1%-a-year (100-year) floodplain; the 0.2% zone is the 500-year floodplain.">
          <div className="jx-flood-kpis">{FZ.map((k, i) => { const f = jax.flood[k] || {}; const n = Object.values(f).reduce((a, x) => a + x.n, 0); const v = Object.values(f).reduce((a, x) => a + (x.total || 0), 0); return <div key={k} className={'fz' + i}><span>{k}</span><b>{usd(v)}</b><small>{n.toLocaleString()} parcels · {(100 * v / total).toFixed(1)}% of county value</small></div>; })}</div>
          <div className="grid g2">
            <Chart option={{ tooltip: { trigger: 'axis', valueFormatter: (v: number) => usd(v) }, legend: { type: 'scroll', top: 0 }, grid: { left: 190, right: 20, top: 40, bottom: 30 }, xAxis: { type: 'value', axisLabel: { formatter: (v: number) => usd(v) } }, yAxis: { type: 'category', data: FZ }, series: groupNames.map((g) => ({ name: g, type: 'bar', stack: 's', itemStyle: { color: cc(g) }, data: FZ.map((k) => Math.round(jax.flood[k]?.[g]?.total || 0)) })) } as any} height={340} />
            <Chart option={{ title: { text: 'Share of each group\'s value in the 100-year floodplain (VE + A/AE)', textStyle: { fontSize: 13, fontWeight: 600 }, left: 0 }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => v + '%' }, grid: { left: 140, right: 40, top: 36, bottom: 30 }, xAxis: { type: 'value', axisLabel: { formatter: '{value}%' } }, yAxis: { type: 'category', inverse: true, data: floodShare.map(([g]) => g) }, series: [{ type: 'bar', label: { show: true, position: 'right', formatter: '{c}%', fontSize: 11 }, data: floodShare.map(([g, v]) => ({ value: v, itemStyle: { color: cc(g) } })) }] } as any} height={340} />
          </div>
        </Panel>
        <div style={{ height: 18 }} />
        <div id="leader" />
        <Panel title="ZIP code leaderboard" subtitle="Click a column to sort, or a row to open that ZIP on the map.">
          <div className="table-wrap"><table className="data-table jx-lb"><thead><tr>{LB.map(([k, l]) => <th key={k} className={k === 'zip' || k === 'city' ? '' : 'num'} onClick={() => setLs({ k, d: ls.k === k ? -ls.d : -1 })} style={{ cursor: 'pointer' }}>{l}{ls.k === k ? (ls.d < 0 ? ' ▼' : ' ▲') : ''}</th>)}</tr></thead>
            <tbody>{[...jax.zips].sort((a: any, b: any) => { const x = a[ls.k], y = b[ls.k]; return (typeof x === 'string' ? String(x).localeCompare(y) : (x ?? -1) - (y ?? -1)) * ls.d; }).map((zz, i) => <tr key={zz.zip} onClick={() => { setSel(zz.zip); const el = document.getElementById('zipmap'); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - mh - 56, behavior: 'smooth' }); }} style={{ cursor: 'pointer' }}>
              <td><span className="jx-rank">{i + 1}</span><b>{zz.zip}</b></td><td>{zz.city}</td><td className="num">{zz.n.toLocaleString()}</td>
              <td className="num"><div className="jx-bar"><i style={{ width: (100 * (zz.med || 0) / maxMed) + '%' }} /><span>{usd(zz.med)}</span></div></td>
              <td className="num">{usd(zz.sf_med)}</td><td className="num">{usd(zz.sale_med)}</td><td className="num">{zz.homestead != null ? zz.homestead + '%' : '—'}</td><td className="num">{usd(zz.total)}</td></tr>)}</tbody></table></div>
        </Panel>
        <div style={{ height: 18 }} />
        <div id="zipvs" />
        <Panel title="ZIP vs ZIP" subtitle="Pick any two ZIP codes to compare them side by side.">
          <div className="jx-vs-pick"><select value={za} onChange={(e) => setZa(e.target.value)} style={{ borderColor: '#d83933' }}>{zipOpts}</select><span>VS</span><select value={zb} onChange={(e) => setZb(e.target.value)} style={{ borderColor: '#1a4480' }}>{zipOpts}</select></div>
          {ZA && ZB && <div className="grid g2">
            <div className="jx-vs">{VSROWS.map(([l, f, fm]) => { const a = f(ZA), b = f(ZB); const m = Math.max(a || 0, b || 0) || 1; return <div key={l} className="jx-vs-row"><div className="jx-vs-a"><span>{fm(a)}</span><em className="trk"><i style={{ width: (100 * (a || 0) / m) + '%' }} /></em></div><div className="jx-vs-l">{l}</div><div className="jx-vs-b"><em className="trk"><i style={{ width: (100 * (b || 0) / m) + '%' }} /></em><span>{fm(b)}</span></div></div>; })}</div>
            <Chart option={{ tooltip: { trigger: 'item', valueFormatter: (v: number) => v.toLocaleString() + ' parcels' }, title: [{ text: `${ZA.zip} ${ZA.city}`, left: '25%', top: 0, textAlign: 'center', textStyle: { fontSize: 13, color: '#d83933' } }, { text: `${ZB.zip} ${ZB.city}`, left: '75%', top: 0, textAlign: 'center', textStyle: { fontSize: 13, color: '#1a4480' } }], series: [ZA, ZB].map((zz, i) => ({ type: 'pie', radius: ['30%', '55%'], center: [i ? '75%' : '25%', '50%'], label: { show: false }, data: Object.entries(zz.mix).map(([name, v]) => ({ name, value: v.n, itemStyle: { color: cc(name) } })) })) } as any} height={340} />
          </div>}
        </Panel>
        <div style={{ height: 18 }} />
        {zon && <><div id="zoning" />
        <Panel title={zk === 'zoning' ? `Zoning districts (${zon.zoning.length})` : `Future land use categories (${zon.landuse.length})`} subtitle={zk === 'zoning' ? 'Every parcel by its zoning district from the City of Jacksonville zoning code, grouped into district families.' : "Every parcel by its 2045 Comprehensive Plan future land use category, which sets what each area is planned to become."} actions={<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Segmented value={zk} onChange={setZk} options={[{ value: 'zoning', label: 'Zoning' }, { value: 'landuse', label: 'Future land use' }]} /><Segmented value={zm} onChange={setZm} options={[{ value: 'v', label: 'Just value' }, { value: 'n', label: 'Parcels' }, { value: 'a', label: 'Acres' }]} /></div>}>
          <div className="grid g2">
            <Chart option={{ tooltip: { trigger: 'item', valueFormatter: zfmt }, series: [{ type: 'pie', radius: ['36%', '64%'], minShowLabelAngle: 5, label: { fontSize: 11 }, data: zfams.map(([name, v, c]) => ({ name, value: v, itemStyle: { color: c } })) }] } as any} height={380} />
            <Chart option={{ tooltip: { trigger: 'axis', valueFormatter: zfmt }, grid: { left: 90, right: 30, top: 10, bottom: 30 }, xAxis: { type: 'value', axisLabel: { formatter: zfmt } }, yAxis: { type: 'category', inverse: true, data: zrows.slice(0, 15).map((r) => r.code) }, series: [{ type: 'bar', data: zrows.slice(0, 15).map((r) => ({ value: r[zm], itemStyle: { color: zk === 'zoning' ? zfam(r.code)[2] : (LU[r.code]?.[1] || '#999') } })) }] } as any} height={380} />
          </div>
          <div className="table-wrap" style={{ maxHeight: 360, overflow: 'auto', marginTop: 10 }}><table className="data-table jx-lb"><thead><tr><th>Code</th><th>{zk === 'zoning' ? 'District family' : 'Category'}</th><th className="num">Parcels</th><th className="num">Just value</th><th className="num">Acres</th><th className="num">Value per acre</th><th className="num">Average value</th></tr></thead>
            <tbody>{zrows.map((r) => <tr key={r.code}><td><b>{r.code}</b></td><td><span className="jx-dot" style={{ background: zk === 'zoning' ? zfam(r.code)[2] : (LU[r.code]?.[1] || '#999') }} />{zk === 'zoning' ? zfam(r.code)[1] : (LU[r.code]?.[0] || r.code)}</td><td className="num">{r.n.toLocaleString()}</td><td className="num">{usd(r.v)}</td><td className="num">{r.a.toLocaleString()}</td><td className="num">{r.a ? usd(r.v / r.a) : '—'}</td><td className="num">{usd(r.v / r.n)}</td></tr>)}</tbody></table></div>
        </Panel>
        <div style={{ height: 18 }} /></>}
        <Panel title="Every Property Use code, sized by just value" subtitle="Treemap of all 141 codes inside their 14 groups. Click a group to zoom in; click the bar at the top to zoom out.">
          <Chart option={{ tooltip: { formatter: (p: any) => `<b>${p.name}</b><br/>${usd(p.value)}${p.data?.n ? '<br/>' + p.data.n.toLocaleString() + ' parcels' : ''}` }, series: [{ type: 'treemap', roam: false, width: '100%', height: '88%', top: 30, leafDepth: 2, breadcrumb: { bottom: 0 }, label: { fontSize: 11 }, upperLabel: { show: true, height: 22, color: '#fff', fontWeight: 600 }, levels: [{ itemStyle: { borderColor: '#fff', borderWidth: 3, gapWidth: 3 } }, { itemStyle: { borderColor: 'rgba(255,255,255,.6)', borderWidth: 1, gapWidth: 1 } }], data: tree }] } as any} height={560} />
        </Panel>
        <div style={{ height: 18 }} />
        <div id="codes" />
        <Panel title={`All Property Use codes (${uses.length})`} actions={<select value={cat} onChange={(e) => setCat(e.target.value)}><option>All</option>{cats.map(([c]) => <option key={c}>{c}</option>)}</select>}>
          <div className="table-scroll" style={{ maxHeight: 520 }}><table className="data"><thead><tr><th>Code</th><th>Property Use</th><th>Group</th><th className="num">Parcels</th><th className="num">Median value</th><th className="num">Average value</th><th className="num">Total value</th><th className="num">Acres</th></tr></thead><tbody>
            {uses.map((u) => <tr key={u.code + u.desc}><td>{u.code}</td><td><b>{u.desc}</b></td><td><span className="jx-dot" style={{ background: cc(u.cat) }} />{u.cat}</td><td className="num">{u.n.toLocaleString()}</td><td className="num">{usd(u.med)}</td><td className="num">{usd(u.avg)}</td><td className="num">{usd(u.total)}</td><td className="num">{Math.round(u.acres).toLocaleString()}</td></tr>)}
          </tbody></table></div>
        </Panel>
        <div style={{ height: 18 }} />
        <div className="grid g2">
          <div id="more" />
        <Panel title="Top 15 Property Uses by total value"><Chart option={{ tooltip: { trigger: 'axis', valueFormatter: (v: number) => usd(v) }, grid: { left: 190, right: 30, top: 10, bottom: 30 }, xAxis: { type: 'value', axisLabel: { formatter: (v: number) => usd(v) } }, yAxis: { type: 'category', inverse: true, data: [...jax.uses].sort((a, b) => (b.total || 0) - (a.total || 0)).slice(0, 15).map((u) => u.desc) }, series: [{ type: 'bar', data: [...jax.uses].sort((a, b) => (b.total || 0) - (a.total || 0)).slice(0, 15).map((u) => ({ value: u.total, itemStyle: { color: cc(u.cat) } })) }] } as any} height={420} /></Panel>
          <Panel title="Parcels by year of last sale" subtitle="Stacked by Property Use group"><Chart option={{ tooltip: { trigger: 'axis' }, legend: { type: 'scroll', top: 0 }, grid: { left: 60, right: 20, top: 40, bottom: 40 }, dataZoom: [{ type: 'slider', height: 16, bottom: 4 }], xAxis: { type: 'category', data: years }, yAxis: { type: 'value' }, series: cats.slice(0, 8).map(([c]) => ({ name: c, type: 'bar', stack: 's', itemStyle: { color: cc(c) }, data: years.map((y) => jax.sales[y]?.[c] || 0) })) } as any} height={420} /></Panel>
        </div>
        <div style={{ height: 18 }} />
        <div className="grid g2">
          <Panel title="Parcels in FEMA flood zones"><Chart option={{ tooltip: { trigger: 'axis' }, legend: { type: 'scroll', top: 0 }, grid: { left: 190, right: 20, top: 40, bottom: 30 }, xAxis: { type: 'value' }, yAxis: { type: 'category', data: Object.keys(jax.flood) }, series: cats.slice(0, 6).map(([c]) => ({ name: c, type: 'bar', stack: 's', itemStyle: { color: cc(c) }, data: Object.values(jax.flood).map((f) => f[c]?.n || 0) })) } as any} height={320} /></Panel>
          <Panel title="Parcels by hurricane evacuation zone"><Chart option={{ tooltip: { trigger: 'axis' }, grid: { left: 80, right: 20, top: 10, bottom: 30 }, xAxis: { type: 'category', data: Object.keys(jax.evac).sort() }, yAxis: { type: 'value' }, series: [{ type: 'bar', itemStyle: { color: '#0071bc' }, data: Object.keys(jax.evac).sort().map((k) => jax.evac[k]) }] } as any} height={320} /></Panel>
        </div>
        <p className="small muted">Source: {jax.source}, via the City's public ArcGIS REST service (maps.coj.net). Values are the Property Appraiser's certified just (market) value: land + buildings + extra features. Sale prices are each parcel's most recent recorded sale; year-by-year value history for a single property is on its official record. Summaries only; no owner information is stored on this site.</p>
      </div>
    </>
  );
}
