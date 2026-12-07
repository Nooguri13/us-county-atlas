import { useSearchParams, Link } from 'react-router-dom';
import { useAtlas } from '../lib/data';
import { placeLabel, usePlaces } from '../lib/places';
import Panel, { PageHeader } from '../components/Panel';
import AreaSearch from '../components/AreaSearch';
import Chart from '../components/Chart';

const usd = (v: number) => (v < 0 ? '−' : '') + '$' + Math.round(Math.abs(v)).toLocaleString();
const POP: [string, string, string][] = [['1235000', '4805000', 'Jacksonville → Austin'], ['3651000', '4835000', 'New York → Houston'], ['0667000', '0820000', 'San Francisco → Denver'], ['1714000', '4752006', 'Chicago → Nashville'], ['5363000', '0455000', 'Seattle → Phoenix'], ['2507000', '3712000', 'Boston → Charlotte']];

export default function Moving() {
  const { atlas } = useAtlas();
  const p = usePlaces(true);
  const [sp, setSp] = useSearchParams();
  const a = sp.get('a') || '1235000', b = sp.get('b') || '4805000';
  const sal = Number(sp.get('s') || 75000);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); n.set(k, v); setSp(n, { replace: true }); };
  if (!p) return <div className="container section">Loading cities…</div>;
  const ia = p.index[a], ib = p.index[b];
  if (ia == null || ib == null) return <div className="container section">City not found.</div>;
  const ab = (s: string) => atlas.states[s]?.abbr || s;
  const v = (k: string, i: number) => (p.values[k][i] as number | null) ?? 0;
  const na = placeLabel(p, ia, ab), nb = placeLabel(p, ib, ab);
  const rentA = v('rent', ia) * 12, rentB = v('rent', ib) * 12;
  const need = sal + (rentB - rentA);
  const after = (s: number, r: number) => s - r;
  const rows = [
    { l: 'Median rent (yearly)', a: usd(rentA), b: usd(rentB) },
    { l: 'Rent as % of your salary', a: (rentA / sal * 100).toFixed(1) + '%', b: (rentB / sal * 100).toFixed(1) + '%' },
    { l: 'Median home value', a: usd(v('home_value', ia)), b: usd(v('home_value', ib)) },
    { l: 'Years of local median income to buy a home', a: (v('home_value', ia) / v('income', ia)).toFixed(1), b: (v('home_value', ib) / v('income', ib)).toFixed(1) },
    { l: 'Median household income', a: usd(v('income', ia)), b: usd(v('income', ib)) },
    { l: 'Your salary vs local median income', a: Math.round(sal / v('income', ia) * 100) + '%', b: Math.round(sal / v('income', ib) * 100) + '%' },
    { l: 'Unemployment rate', a: v('unemployment', ia).toFixed(1) + '%', b: v('unemployment', ib).toFixed(1) + '%' },
  ];
  const opt = { tooltip: { trigger: 'axis', valueFormatter: (x: number) => usd(x) }, legend: { top: 0 }, grid: { left: 70, right: 20, top: 40, bottom: 30 }, xAxis: { type: 'category', data: [na, nb] }, yAxis: { type: 'value', axisLabel: { formatter: (x: number) => '$' + x / 1000 + 'K' } },
    series: [{ name: 'Rent', type: 'bar', stack: 's', data: [rentA, rentB], itemStyle: { color: '#d83933' } }, { name: 'Left after rent', type: 'bar', stack: 's', data: [after(sal, rentA), after(sal, rentB)], itemStyle: { color: '#00a91c' } }] };
  const up = need >= sal;
  return (
    <>
      <div className="dz-top"><PageHeader eyebrow="Calculator" title="Moving calculator">Thinking of moving? See what you'd need to earn in another city to keep the same money left over after rent, using Census median rents, home values and incomes for 10,216 cities.</PageHeader></div>
      <div className="container section">
        <div className="mv-form">
          <label className="field"><span>Your salary</span><input type="number" step={1000} value={sal} onChange={(e) => set('s', e.target.value || '0')} /></label>
          <label className="field"><span>Moving from: <b>{na}</b></span><AreaSearch levels={['city']} placeholder="Search a city…" onPick={(r) => set('a', r.slice(2))} /></label>
          <label className="field"><span>Moving to: <b>{nb}</b></span><AreaSearch levels={['city']} placeholder="Search a city…" onPick={(r) => set('b', r.slice(2))} /></label>
        </div>
        <div className="mv-pop">{POP.map(([x, y, l]) => <button key={l} className="chip" onClick={() => { const n = new URLSearchParams(sp); n.set('a', x); n.set('b', y); setSp(n, { replace: true }); }}>{l}</button>)}</div>
        <div className="mv-hero">
          <div><small>{usd(sal)} in {na} is like earning</small><b>{usd(need)}</b><small>in {nb}</small></div>
          <p className={up ? 'no' : 'ok'}>{up ? `You'd need ${usd(need - sal)} more a year to keep the same money after rent.` : `You'd keep ${usd(sal - need)} more a year after rent at the same salary.`}</p>
        </div>
        <div className="grid g2">
          <Panel title="Your money after rent" subtitle={`Salary of ${usd(sal)}, paying the city's median rent`}><Chart option={opt as any} height={300} /></Panel>
          <Panel title="Side by side"><table className="data"><thead><tr><th></th><th>{na}</th><th>{nb}</th></tr></thead><tbody>{rows.map((r) => <tr key={r.l}><td>{r.l}</td><td>{r.a}</td><td>{r.b}</td></tr>)}</tbody></table>
            <p style={{ marginTop: 10 }}><Link to={`/compare?lv=city&a=p:${a}&b=p:${b}`}>Full head-to-head on 32 factors ⚔</Link></p></Panel>
        </div>
        <p className="small muted">Estimate: equivalent salary = your salary + (yearly median rent in new city − yearly median rent in current city). It covers housing only, not taxes, groceries or transport. Source: Census ACS 2019–2023 5-year estimates.</p>
      </div>
    </>
  );
}
