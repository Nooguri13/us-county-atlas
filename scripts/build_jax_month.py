"""Monthly sales pulse for Duval County from the City of Jacksonville JaxGIS parcel layer (most recent sale per parcel).
Server-side statistics only; no owner names or addresses."""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
sys.argv = [sys.argv[0]]
import importlib.util
spec = importlib.util.spec_from_file_location('bj', os.path.join(os.path.dirname(__file__), 'build_jax.py'))
src = open(spec.origin).read().split('\nSALE = ')[0]
ns = {'__file__': spec.origin}; exec(compile(src, spec.origin, 'exec'), ns)
stats, S, MED, GROUPS = ns['stats'], ns['S'], ns['MED'], ns['GROUPS']
OUT = os.path.join(os.path.dirname(__file__), '..', 'web', 'public', 'data', 'jax_month.json')
GS = {'All parcels': '1=1', 'Single-family': GROUPS['Single-family'], 'Condo & co-op': GROUPS['Condo & co-op'], 'Multi-family': GROUPS['Multi-family'], 'Mobile homes': GROUPS['Mobile homes'], 'Commercial': GROUPS['Commercial'], 'Vacant residential': GROUPS['Vacant residential']}
def job(item):
    g, w = item
    rows = stats(f'({w}) AND SALESLYY >= 2015 AND CAMA_VAL >= 10000', [S('count', 'OBJECTID', 'n'), MED('CAMA_VAL', 'med')], 'SALESLYY,SALESLMM')
    return g, {f"{r['SALESLYY']}-{int(r['SALESLMM']):02d}": [r['n'], round(r['med']) if r['med'] else None] for r in rows if r['SALESLMM']}
with ThreadPoolExecutor(4) as ex: out = dict(ex.map(job, GS.items()))
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
for g, m in out.items(): print(g, len(m), sorted(m)[-3:], [m[k] for k in sorted(m)[-3:]])
