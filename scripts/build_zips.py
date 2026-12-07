"""ZIP Code Tabulation Areas (Census 2020 ZCTAs): location, land area, main county and overlapping cities.
Sources: Census 2023 ZCTA Gazetteer and 2020 ZCTA-to-county / ZCTA-to-place relationship files."""
import csv, json, os
from collections import defaultdict
ROOT = os.path.join(os.path.dirname(__file__), '..')
RAW = os.path.join(ROOT, 'raw', 'zip')
OUT = os.path.join(ROOT, 'web', 'public', 'data', 'zips.json')
places = set(json.load(open(os.path.join(ROOT, 'web', 'public', 'data', 'places.json')))['geoid'])
gaz = {}
for r in csv.reader(open(os.path.join(RAW, '2023_Gaz_zcta_national.txt')), delimiter='\t'):
    if r[0].strip() == 'GEOID': continue
    gaz[r[0].strip()] = (round(float(r[5]), 4), round(float(r[6]), 4), round(float(r[3]), 1))
def rel(fn, idx):
    out = defaultdict(list)
    for r in csv.reader(open(os.path.join(RAW, fn), encoding='utf-8-sig'), delimiter='|'):
        if r[0].startswith('OID') or not r[1]: continue
        z, g, zl, gl, part = r[1], r[idx], float(r[3] or 0), float(r[11] or 0), float(r[16] or 0)
        out[z].append((g, part, zl, gl))
    return out
cty, plc = rel('tab20_zcta520_county20_natl.txt', 9), rel('tab20_zcta520_place20_natl.txt', 9)
out = {}
for z, (lat, lon, sq) in sorted(gaz.items()):
    c = max(cty.get(z, []), key=lambda x: x[1], default=None)
    ps = [g for g, part, zl, gl in sorted(plc.get(z, []), key=lambda x: -x[1]) if g in places and part > 0 and (part >= 0.2 * zl or part >= 0.1 * gl)]
    out[z] = [lat, lon, sq, c[0] if c else None, ps]
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print(len(out), 'zctas', os.path.getsize(OUT), 'bytes', out.get('32207'), out.get('10001'), out.get('33602'))
