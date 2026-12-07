import type { Atlas } from './data';

export const HAZ: { key: string; name: string; color: string }[] = [
  { key: 'hrcn_risk', name: 'Hurricane', color: '#1f77b4' }, { key: 'trnd_risk', name: 'Tornado', color: '#7d4fb3' },
  { key: 'ifld_risk', name: 'Riverine flooding', color: '#17becf' }, { key: 'cfld_risk', name: 'Coastal flooding', color: '#0b4f99' },
  { key: 'erqk_risk', name: 'Earthquake', color: '#8c564b' }, { key: 'wildfire_risk', name: 'Wildfire', color: '#d62728' },
  { key: 'hwav_risk', name: 'Heat wave', color: '#ff7f0e' }, { key: 'drgt_risk', name: 'Drought', color: '#c9a227' },
  { key: 'wntw_risk', name: 'Winter weather', color: '#9ecae1' }, { key: 'hail_risk', name: 'Hail', color: '#2ca02c' },
  { key: 'ltng_risk', name: 'Lightning', color: '#ffd92f' }, { key: 'swnd_risk', name: 'Strong wind', color: '#e377c2' },
  { key: 'lnds_risk', name: 'Landslide', color: '#6b4f2a' }, { key: 'cwav_risk', name: 'Cold wave', color: '#4a6fa5' }
];
export const OTHER_HAZ_COLORS: Record<string, string> = { Avalanche: '#cfd8e3', 'Ice storm': '#a6bddb', Tsunami: '#003f5c', 'Volcanic activity': '#4d4d4d' };
export const hazColor = (name: string) => HAZ.find((h) => h.name === name)?.color || OTHER_HAZ_COLORS[name] || '#999';

export function topThreat(a: Atlas) {
  return a.counties.hazardLoss.map((row) => {
    if (!row) return null;
    let b = -1; row.forEach((v, j) => { if (v > 0 && (b < 0 || v > row[b])) b = j; });
    return b < 0 ? null : a.hazards[b];
  });
}
