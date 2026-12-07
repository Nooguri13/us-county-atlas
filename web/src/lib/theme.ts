import { useSyncExternalStore } from 'react';

const subscribe = (cb: () => void) => { const o = new MutationObserver(cb); o.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); return () => o.disconnect(); };
export const isDark = () => document.documentElement.classList.contains('dark');
export function useDark() { return useSyncExternalStore(subscribe, isDark, () => false); }
export function initTheme() { try { const q = new URLSearchParams(location.search).get('theme'); if (q) localStorage.setItem('theme', q); if (localStorage.getItem('theme') === 'dark') document.documentElement.classList.add('dark'); } catch { /* ignore */ } }
export function toggleTheme() { const d = !isDark(); document.documentElement.classList.toggle('dark', d); try { localStorage.setItem('theme', d ? 'dark' : 'light'); } catch { /* ignore */ } }
