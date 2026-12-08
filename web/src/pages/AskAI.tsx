import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { speak, useChat } from '../components/AskAtlas';

const P: Record<string, string> = {
  pin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zm0-9a3 3 0 1 1 0-6 3 3 0 0 1 0 6z',
  home: 'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  scale: 'M12 3v18M5 21h14M4 8h16M7 8l-3 7h6zM17 8l-3 7h6z',
  city: 'M3 21V9l6-3v15M9 21V3l8 4v14M17 21v-9l4 2v7M3 21h18',
  car: 'M5 16l1.5-5h11L19 16M4 16h16v4H4zM7 18h.01M17 18h.01',
  fire: 'M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8a7 7 0 0 0 7 7z',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7',
  mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM19 11a7 7 0 0 1-14 0M12 18v3',
  speaker: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
};
export const Icon = ({ n, s = 18 }: { n: string; s?: number }) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>;

const CARDS: [string, string, string][] = [
  ['pin', 'Where is New York?', 'Locate any city, county, state or ZIP'],
  ['home', 'Are homes overpriced in Jacksonville?', 'Data-backed verdict on housing'],
  ['mail', 'How many ZIP codes are in Jacksonville?', '33,791 ZIP codes mapped'],
  ['scale', 'Compare Austin and Denver', 'Head-to-head on every factor'],
  ['city', 'Is Austin a good place to live?', 'Strengths and weak spots'],
  ['car', 'Most car accidents in Texas', 'Rank any of 88 factors'],
  ['fire', 'Worst wildfire risk in California', 'Disasters, pollution, heat'],
  ['route', 'How far is Tampa from Miami?', 'Distances, nearby cities, capitals'],
];

type SR = { start: () => void; stop: () => void; onresult: (e: any) => void; onend: () => void; lang: string; interimResults: boolean };

export default function AskAI() {
  const [sp, setSp] = useSearchParams();
  const { msgs, ask, busy, reset } = useChat(null, 420);
  const [q, setQ] = useState('');
  const [listening, setListening] = useState(false);
  const [copied, setCopied] = useState(-1);
  const end = useRef<HTMLDivElement>(null);
  const refs = useRef<Record<number, HTMLDivElement | null>>({});
  const rec = useRef<SR | null>(null);
  const first = useRef(true);
  const W = window as any;
  const canVoice = !!(W.SpeechRecognition || W.webkitSpeechRecognition);
  const go = (t: string) => { if (!t.trim() || busy) return; setQ(''); ask(t); };
  useEffect(() => { const q0 = sp.get('q'); if (q0 && first.current) { first.current = false; go(q0); setSp({}, { replace: true }); } }, []); // eslint-disable-line
  useEffect(() => { if (msgs.length) end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs]);
  const mic = () => {
    if (listening) { rec.current?.stop(); return; }
    const C = W.SpeechRecognition || W.webkitSpeechRecognition; if (!C) return;
    const r: SR = new C(); r.lang = 'en-US'; r.interimResults = true;
    r.onresult = (e: any) => { const t = Array.from(e.results).map((x: any) => x[0].transcript).join(''); setQ(t); if (e.results[e.results.length - 1].isFinal) { r.stop(); go(t); } };
    r.onend = () => setListening(false); rec.current = r; setListening(true); r.start();
  };
  const input = (
    <form className="ai-input" onSubmit={(e) => { e.preventDefault(); go(q); }}>
      <span className="ai-spark">✦</span>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={listening ? 'Listening…' : 'Ask anything about any US city, county, state or ZIP…'} autoFocus aria-label="Ask the Atlas AI" />
      {canVoice && <button type="button" className={`ai-mic ${listening ? 'on' : ''}`} onClick={mic} aria-label="Ask by voice" title="Ask by voice"><Icon n="mic" /></button>}
      <button type="submit" className="ai-send" disabled={busy || !q.trim()} aria-label="Send">↑</button>
    </form>
  );
  const empty = msgs.length === 0;
  return (
    <div className={`ai-page ${empty ? 'empty' : ''}`}>
      {empty ? (
        <section className="ai-hero">
          <div className="ai-orb" aria-hidden="true"><i /><i /><i /></div>
          <div className="ai-badge">✦ Atlas AI · runs entirely in your browser</div>
          <h1>Ask America anything.</h1>
          <p>An AI assistant that answers from 1.7 million official data points: every state, all 3,144 counties, 10,216 cities and 33,791 ZIP codes. Ask in plain English; typos are fine.</p>
          {input}
          <div className="ai-cards">{CARDS.map(([ic, t, d]) => <button key={t} onClick={() => go(t)}><span className="ai-ic"><Icon n={ic} s={20} /></span><b>{t}</b><small>{d}</small></button>)}</div>
          <div className="ai-foot">Sources: Census · CDC · FEMA · BLS · BEA · NHTSA · City of Jacksonville. Built by <b>Sai Rithwik Nooguri</b>. <Link to="/case-study">How it works →</Link></div>
        </section>
      ) : (
        <>
          <div className="ai-thread">
            {msgs.map((m, k) => m.me ? <div key={k} className="ai-me">{m.body}</div> : (
              <div key={k} className="ai-bot">
                <div className="ai-avatar">✦</div>
                <div className="ai-bubble">
                  {m.trace && <ul className={`ai-trace ${m.typing ? 'live' : 'done'}`}>{m.trace.map((t, i) => <li key={i} style={{ animationDelay: `${i * 0.42}s` }}>{t}</li>)}</ul>}
                  {m.typing ? (!m.trace && <span className="ask-typing"><i /><i /><i /></span>) : <>
                    <div className="ai-answer" ref={(el) => { refs.current[k] = el; }}>{m.body}</div>
                    <div className="ai-actions">
                      <button onClick={() => speak(refs.current[k])} title="Read aloud"><Icon n="speaker" s={13} /> Listen</button>
                      <button onClick={() => { navigator.clipboard?.writeText(refs.current[k]?.innerText || ''); setCopied(k); setTimeout(() => setCopied(-1), 1500); }}>{copied === k ? '✓ Copied' : <><Icon n="copy" s={13} /> Copy</>}</button>
                      {m.q && <button onClick={() => { navigator.clipboard?.writeText(`${location.origin}${import.meta.env.BASE_URL}ask?q=${encodeURIComponent(m.q!)}`); setCopied(1000 + k); setTimeout(() => setCopied(-1), 1500); }}>{copied === 1000 + k ? '✓ Link copied' : <><Icon n="link" s={13} /> Share</>}</button>}
                    </div>
                    {m.follow && m.follow.length > 0 && <div className="ai-follow">{m.follow.map((f) => <button key={f} onClick={() => go(f)}>{f}</button>)}</div>}
                  </>}
                </div>
              </div>
            ))}
            <div ref={end} />
          </div>
          <div className="ai-dock"><div className="ai-dock-in">{input}<button className="ai-new" onClick={reset}>+ New chat</button></div></div>
        </>
      )}
    </div>
  );
}
