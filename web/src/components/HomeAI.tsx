import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

const ROT = ['Where is New York?', 'Are homes overpriced in Jacksonville?', 'How many ZIP codes are in Tampa?', 'Is Austin a good place to live?', 'Most car accidents in Texas', 'Compare Miami and Denver'];

export default function HomeAI() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [k, setK] = useState(0);
  const [n, setN] = useState(0);
  useEffect(() => { const t = setInterval(() => setN((x) => { if (x >= ROT[k].length + 14) { setK((y) => (y + 1) % ROT.length); return 0; } return x + 1; }), 70); return () => clearInterval(t); }, [k]);
  const go = (t: string) => t.trim() && nav(`/ask?q=${encodeURIComponent(t.trim())}`);
  return (
    <div className="home-ai">
      <div className="home-ai-label"><span className="ai-live" /> Atlas AI · ask in plain English</div>
      <form className="ai-input glow" onSubmit={(e) => { e.preventDefault(); go(q || ROT[k]); }}>
        <span className="ai-spark">✦</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={ROT[k].slice(0, n) + (n <= ROT[k].length ? '▍' : '')} aria-label="Ask the Atlas AI" />
        <button type="submit" className="ai-send" aria-label="Ask">↑</button>
      </form>
      <div className="home-ai-chips">{ROT.slice(0, 4).map((t) => <button key={t} onClick={() => go(t)}>{t}</button>)}</div>
    </div>
  );
}
