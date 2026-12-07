"""Bin Duval County parcels into ~0.5 km hexagons from the City of Jacksonville JaxGIS parcel layer.
Downloads only Property Use, value fields and centroid coordinates (no owner names or addresses) and
publishes per-hexagon summaries; hexagons with fewer than 5 parcels are dropped."""
import json, math, os, statistics, urllib.parse, urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
P = 'https://maps.coj.net/coj/rest/services/CityBiz/Parcels/MapServer/0/query'
HERE = os.path.dirname(__file__)
OUT = os.path.join(HERE, '..', 'web', 'public', 'data', 'jax_hex.json')
CACHE = os.path.join(HERE, '..', 'raw', 'jax', 'points.json')
LON0, LAT0, SIZE = -81.66, 30.33, 300.0
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110540

def get(params):
    u = P + '?' + urllib.parse.urlencode(params)
    for _ in range(4):
        try:
            with urllib.request.urlopen(u, timeout=120) as r: return json.load(r)
        except Exception as e: err = e
    raise err

def page(off):
    d = get({'where': '1=1', 'outFields': 'PUSE,TOT_LND_VA,TOT_IMPR_V,LAT,LONG,SALESLYY,CAMA_VAL', 'returnGeometry': 'false',
             'orderByFields': 'OBJECTID', 'resultOffset': off, 'resultRecordCount': 2000, 'f': 'json'})
    return [[a['PUSE'], (a['TOT_LND_VA'] or 0) + (a['TOT_IMPR_V'] or 0), a['LAT'], a['LONG'], a['SALESLYY'], a['CAMA_VAL']] for a in (f['attributes'] for f in d['features'])]

def cat(code):
    try: d = int((code or '')[:2])
    except Exception: return None
    if d == 0: return 'Vacant residential'
    if d == 1: return 'Single-family'
    if d == 2: return 'Mobile homes'
    if d in (3, 8): return 'Multi-family'
    if d in (4, 5): return 'Condo & co-op'
    if d in (6, 7, 9): return 'Other residential'
    if d == 10: return 'Vacant commercial'
    if 11 <= d <= 39: return 'Commercial'
    if d == 40: return 'Vacant industrial'
    if 41 <= d <= 49: return 'Industrial'
    if 50 <= d <= 69: return 'Agricultural'
    if 70 <= d <= 79: return 'Institutional'
    if 80 <= d <= 89: return 'Government'
    return 'Miscellaneous'

def hexof(lat, lon):
    x, y = (lon - LON0) * KX, (lat - LAT0) * KY
    q = (2 / 3 * x) / SIZE; r = (-1 / 3 * x + math.sqrt(3) / 3 * y) / SIZE
    s = -q - r; rq, rr, rs = round(q), round(r), round(s)
    dq, dr, ds = abs(rq - q), abs(rr - r), abs(rs - s)
    if dq > dr and dq > ds: rq = -rr - rs
    elif dr > ds: rr = -rq - rs
    return rq, rr

if os.path.exists(CACHE): pts = json.load(open(CACHE))
else:
    n = get({'where': '1=1', 'returnCountOnly': 'true', 'f': 'json'})['count']
    with ThreadPoolExecutor(6) as ex: pts = [p for ps in ex.map(page, range(0, n, 2000)) for p in ps]
    json.dump(pts, open(CACHE, 'w'))
print('points', len(pts))
H = defaultdict(lambda: defaultdict(list)); S = defaultdict(list)
for code, v, lat, lon, yy, price in pts:
    c = cat(code)
    if c is None or not lat or not lon: continue
    k = hexof(lat, lon); H[k][c].append(v)
    if yy and yy >= 2024 and price and price >= 10000 and c == 'Single-family': S[k].append(price)
med = lambda xs: round(statistics.median(xs)) if xs else None
hexes = []
for (q, r), g in H.items():
    allv = [v for vs in g.values() for v in vs]
    if len(allv) < 5: continue
    top = max(g.items(), key=lambda kv: len(kv[1]))[0]
    hexes.append({'q': q, 'r': r, 'n': len(allv), 'med': med(allv), 'tot': round(sum(allv)), 'top': top, 'sale': med(S[(q, r)]) if len(S[(q, r)]) >= 5 else None,
                  'g': {c: [len(vs), med(vs) if len(vs) >= 5 else None, round(sum(vs))] for c, vs in g.items()}})
json.dump({'lon0': LON0, 'lat0': LAT0, 'size': SIZE, 'kx': KX, 'ky': KY, 'hexes': hexes}, open(OUT, 'w'), separators=(',', ':'))
print('hexes', len(hexes), 'bytes', os.path.getsize(OUT))
