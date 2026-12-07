import type { Atlas } from './data';
import { getMapShapes } from '../components/MiniMap';

export interface CardStat { label: string; value: string; sub?: string; tone?: 'good' | 'bad' }
const W = 1200, H = 630;

function base(title: string, eyebrow: string) {
  const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
  const x = c.getContext('2d')!; x.scale(2, 2);
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0b1d36'); g.addColorStop(0.6, '#13305a'); g.addColorStop(1, '#1a4480');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#ffbe2e'; x.fillRect(0, 0, W, 8);
  x.fillStyle = '#ffbe2e'; x.font = '800 18px "Public Sans", sans-serif'; x.fillText(eyebrow.toUpperCase(), 56, 66);
  x.fillStyle = '#fff'; x.font = `900 ${title.length > 26 ? 44 : 56}px Merriweather, Georgia, serif`; x.fillText(title, 56, 128);
  return { c, x };
}
function footer(x: CanvasRenderingContext2D) {
  x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(0, H - 54, W, 54);
  x.fillStyle = '#c9d6e6'; x.font = '600 16px "Public Sans", sans-serif';
  x.fillText('US County Atlas · designed & built by Sai Rithwik Nooguri', 56, H - 21);
  x.textAlign = 'right'; x.fillText('Data: U.S. Census Bureau · CDC · FEMA · BLS · BEA', W - 56, H - 21); x.textAlign = 'left';
}
function drawMap(x: CanvasRenderingContext2D, atlas: Atlas, topo: any, colorOf: (i: number | undefined) => string, ox: number, oy: number, w: number) {
  const { shapes, borders } = getMapShapes(atlas, topo);
  const s = w / 975;
  x.save(); x.translate(ox, oy); x.scale(s, s);
  for (const sh of shapes) { x.fillStyle = colorOf(sh.i); x.fill(sh.p); }
  x.strokeStyle = 'rgba(11,29,54,.9)'; x.lineWidth = 1.2; x.stroke(borders);
  x.restore();
}
function save(c: HTMLCanvasElement, filename: string) {
  c.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }, 'image/png');
}
function wrap(x: CanvasRenderingContext2D, t: string, max: number) { if (x.measureText(t).width <= max) return t; while (t.length > 3 && x.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }

export async function downloadCard(o: { atlas: Atlas; topo: any; eyebrow: string; title: string; subtitle: string; stats: CardStat[]; highlight: number[]; grade?: { letter: string; color: string; note: string }; filename: string }) {
  await document.fonts?.ready;
  const { c, x } = base(o.title, o.eyebrow);
  x.fillStyle = '#c9d6e6'; x.font = '500 22px "Public Sans", sans-serif'; x.fillText(o.subtitle, 56, 166);
  const hl = new Set(o.highlight);
  drawMap(x, o.atlas, o.topo, (i) => (i !== undefined && hl.has(i) ? '#ffbe2e' : '#2b4c7e'), 650, 200, 500);
  o.stats.slice(0, 6).forEach((s, k) => {
    const cx = 56 + (k % 2) * 285, cy = 200 + Math.floor(k / 2) * 112;
    x.fillStyle = 'rgba(255,255,255,.09)'; x.beginPath(); x.roundRect(cx, cy, 270, 98, 12); x.fill();
    x.fillStyle = s.tone === 'good' ? '#5ee07a' : s.tone === 'bad' ? '#ff8a80' : '#ffbe2e'; x.fillRect(cx, cy + 12, 4, 74);
    x.fillStyle = '#9fb3cc'; x.font = '700 14px "Public Sans", sans-serif'; x.fillText(wrap(x, s.label.toUpperCase(), 240), cx + 18, cy + 30);
    x.fillStyle = '#fff'; x.font = '800 30px "Public Sans", sans-serif'; x.fillText(s.value, cx + 18, cy + 64);
    if (s.sub) { x.fillStyle = '#c9d6e6'; x.font = '500 14px "Public Sans", sans-serif'; x.fillText(wrap(x, s.sub, 240), cx + 18, cy + 86); }
  });
  if (o.grade) {
    x.fillStyle = o.grade.color; x.beginPath(); x.roundRect(W - 186, 40, 130, 130, 22); x.fill();
    x.fillStyle = '#fff'; x.font = '900 64px Merriweather, serif'; x.textAlign = 'center'; x.fillText(o.grade.letter, W - 121, 128);
    x.font = '700 14px "Public Sans", sans-serif'; x.fillText(o.grade.note, W - 121, 156); x.textAlign = 'left';
  }
  footer(x); save(c, o.filename);
}

export async function downloadVersusCard(o: { atlas: Atlas; topo: any; a: string; b: string; wa: number; wb: number; rows: [string, string, string, 'A' | 'B' | null][]; ha: number[]; hb: number[]; level: string; filename: string }) {
  await document.fonts?.ready;
  const { c, x } = base('', `Head-to-head · ${o.level}`);
  const half = W / 2;
  const rg = x.createLinearGradient(0, 0, half, 0); rg.addColorStop(0, 'rgba(216,57,51,.55)'); rg.addColorStop(1, 'rgba(216,57,51,0)');
  x.fillStyle = rg; x.fillRect(0, 84, half, 170);
  const bg = x.createLinearGradient(W, 0, half, 0); bg.addColorStop(0, 'rgba(0,94,162,.6)'); bg.addColorStop(1, 'rgba(0,94,162,0)');
  x.fillStyle = bg; x.fillRect(half, 84, half, 170);
  x.fillStyle = '#fff'; x.font = '900 44px Merriweather, serif'; x.fillText(wrap(x, o.a, 460), 56, 150);
  x.textAlign = 'right'; x.fillText(wrap(x, o.b, 460), W - 56, 150);
  x.font = '900 72px Merriweather, serif'; x.fillStyle = '#ff8a80'; x.textAlign = 'left'; x.fillText(String(o.wa), 56, 236);
  x.fillStyle = '#8cc4ff'; x.textAlign = 'right'; x.fillText(String(o.wb), W - 56, 236); x.textAlign = 'left';
  x.fillStyle = '#0b1d36'; x.beginPath(); x.arc(half, 170, 48, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 4; x.stroke();
  x.fillStyle = '#ffbe2e'; x.font = '900 34px Merriweather, serif'; x.textAlign = 'center'; x.fillText('VS', half, 182);
  x.fillStyle = '#c9d6e6'; x.font = '600 16px "Public Sans", sans-serif'; x.fillText('factors won', half, 250); x.textAlign = 'left';
  const A = new Set(o.ha), B = new Set(o.hb);
  drawMap(x, o.atlas, o.topo, (i) => (i === undefined ? '#2b4c7e' : A.has(i) ? '#ff5a4f' : B.has(i) ? '#3f9bff' : '#2b4c7e'), 56, 290, 420);
  o.rows.slice(0, 6).forEach(([l, va, vb, w], k) => {
    const y = 300 + k * 44;
    x.fillStyle = k % 2 ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.09)'; x.fillRect(520, y - 26, 624, 40);
    x.fillStyle = '#c9d6e6'; x.font = '600 16px "Public Sans", sans-serif'; x.fillText(wrap(x, l, 250), 536, y);
    x.font = '800 20px "Public Sans", sans-serif'; x.textAlign = 'right';
    x.fillStyle = w === 'A' ? '#ff8a80' : '#fff'; x.fillText(va, 940, y);
    x.fillStyle = w === 'B' ? '#8cc4ff' : '#fff'; x.fillText(vb, 1128, y); x.textAlign = 'left';
  });
  footer(x); save(c, o.filename);
}
