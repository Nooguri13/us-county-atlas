import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { countyLabel, useAtlas } from '../lib/data';
import { fmt } from '../lib/format';

export default function DataTable({ idx, keys, pageSize = 15, title = 'counties' }: { idx: number[]; keys: string[]; pageSize?: number; title?: string }) {
  const { atlas } = useAtlas();
  const [sortKey, setSortKey] = useState(keys[0]);
  const [desc, setDesc] = useState(true);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const v = atlas.counties.values[sortKey];
    const ql = q.toLowerCase();
    return idx
      .filter((i) => !ql || countyLabel(atlas, i).toLowerCase().includes(ql))
      .sort((a, b) => {
        if (sortKey === '__name') return (desc ? -1 : 1) * countyLabel(atlas, a).localeCompare(countyLabel(atlas, b));
        const x = v[a], y = v[b];
        if (x === null) return 1;
        if (y === null) return -1;
        return desc ? y - x : x - y;
      });
  }, [idx, sortKey, desc, q, atlas]);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const p = Math.min(page, pages - 1);
  const sort = (k: string) => { if (k === sortKey) setDesc(!desc); else { setSortKey(k); setDesc(true); } setPage(0); };

  const download = () => {
    const head = ['FIPS', 'County', 'State', ...keys.map((k) => atlas.metricByKey[k].label)];
    const lines = [head, ...rows.map((i) => [atlas.counties.fips[i], atlas.counties.name[i], atlas.states[atlas.stateOf[i]]?.abbr, ...keys.map((k) => atlas.counties.values[k][i] ?? '')])];
    const csv = lines.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `us-county-atlas-${keys[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="table-wrap">
      <div className="table-tools">
        <input type="search" placeholder={`Filter ${rows.length.toLocaleString()} ${title}…`} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        <button className="btn ghost" onClick={download}>Download CSV</button>
      </div>
      <div className="table-scroll">
        <table className="data">
          <thead>
            <tr>
              <th className="num">#</th>
              <th onClick={() => sort('__name')} className="sortable">County {sortKey === '__name' ? (desc ? '▾' : '▴') : ''}</th>
              {keys.map((k) => (
                <th key={k} className="num sortable" onClick={() => sort(k)} title={atlas.metricByKey[k].description}>
                  {atlas.metricByKey[k].label} {sortKey === k ? (desc ? '▾' : '▴') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(p * pageSize, (p + 1) * pageSize).map((i, r) => (
              <tr key={i}>
                <td className="num muted">{p * pageSize + r + 1}</td>
                <td><Link to={`/county/${atlas.counties.fips[i]}`}>{countyLabel(atlas, i)}</Link></td>
                {keys.map((k) => (
                  <td key={k} className="num">{fmt(atlas.metricByKey[k], atlas.counties.values[k][i])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <button className="btn ghost" disabled={p === 0} onClick={() => setPage(p - 1)}>Previous</button>
        <span className="muted small">Page {p + 1} of {pages}</span>
        <button className="btn ghost" disabled={p >= pages - 1} onClick={() => setPage(p + 1)}>Next</button>
      </div>
    </div>
  );
}
