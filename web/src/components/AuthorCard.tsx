import { Link } from 'react-router-dom';
import { useAtlas } from '../lib/data';

export default function AuthorCard() {
  const { atlas } = useAtlas();
  return (
    <div className="author">
      <div className="author-avatar" aria-hidden>SRN</div>
      <div>
        <div className="eyebrow" style={{ color: 'var(--gold)' }}>About the author</div>
        <h2>Designed and built by Sai Rithwik Nooguri</h2>
        <p>Sai Rithwik Nooguri built the US County Atlas end to end: merging eight public datasets into one county-level model, designing the interactive maps and charts, and writing the statistics and machine-learning behind the AI insights.</p>
        <div className="author-skills">
          {['Data engineering', 'Geospatial mapping', 'Data visualization', 'Statistics & ML', 'React + TypeScript', 'UX design'].map((s) => <span key={s}>{s}</span>)}
        </div>
        <div style={{ marginTop: 14 }}><Link className="btn gold" to="/story">Read the data story</Link> <Link className="btn ghost" to="/about">Methods & sources</Link></div>
      </div>
      <div className="author-stats">
        <div><b>{atlas.n.toLocaleString()}</b><span>counties</span></div>
        <div><b>{atlas.metrics.length}</b><span>indicators</span></div>
        <div><b>1.7M</b><span>data points</span></div>
        <div><b>1969–2025</b><span>years of history</span></div>
        <div><b>20</b><span>pages</span></div>
        <div><b>12+</b><span>chart types</span></div>
        <div><b>10</b><span>public sources</span></div>
      </div>
    </div>
  );
}
