import { useSyncExternalStore } from 'react';
const K = 'atlas-favs';
const subs = new Set<() => void>();
let cache: string[] | null = null;
const read = () => { if (!cache) { try { cache = JSON.parse(localStorage.getItem(K) || '[]'); } catch { cache = []; } } return cache!; };
export function toggleFav(ref: string) {
  const cur = read(); cache = cur.includes(ref) ? cur.filter((r) => r !== ref) : [...cur, ref];
  try { localStorage.setItem(K, JSON.stringify(cache)); } catch { /* ignore */ }
  subs.forEach((f) => f());
}
export function useFavs() { return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, read, () => []); }
