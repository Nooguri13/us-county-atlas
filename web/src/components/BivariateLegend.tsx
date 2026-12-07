import { BIV } from '../lib/bivariate';

export default function BivariateLegend({ x, y, counts }: { x: string; y: string; counts?: number[][] }) {
  return (
    <div className="biv-legend">
      <div className="biv-grid">
        {[2, 1, 0].map((r) => [0, 1, 2].map((c) => <div key={`${r}${c}`} style={{ background: BIV[r][c] }} title={counts ? `${counts[r][c]} counties` : ''}>{counts ? counts[r][c] : ''}</div>))}
      </div>
      <div className="biv-x">{x} →</div>
      <div className="biv-y">{y} →</div>
    </div>
  );
}
