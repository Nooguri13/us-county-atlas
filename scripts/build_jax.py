"""Aggregate Duval County (Jacksonville) parcel data from the City of Jacksonville's public JaxGIS
ArcGIS REST service. Only server-side statistics are requested; no owner names are downloaded."""
import json, re, urllib.parse, urllib.request, os
from concurrent.futures import ThreadPoolExecutor
BASE = 'https://maps.coj.net/coj/rest/services/CityBiz'
P = BASE + '/Parcels/MapServer/0/query'
OUT = os.path.join(os.path.dirname(__file__), '..', 'web', 'public', 'data', 'jax.json')

def get(url, params):
    u = url + '?' + urllib.parse.urlencode({**params, 'f': params.get('f', 'json')})
    for _ in range(3):
        try:
            with urllib.request.urlopen(u, timeout=90) as r: return json.load(r)
        except Exception as e: err = e
    raise err

def stats(where, st, group, page=True):
    out, off = [], 0
    while True:
        p = {'where': where, 'outStatistics': json.dumps(st), 'groupByFieldsForStatistics': group, 'resultOffset': off, 'resultRecordCount': 2000}
        d = get(P, p)
        if 'error' in d: raise RuntimeError(d)
        fs = [f['attributes'] for f in d['features']]
        out += fs
        if len(fs) >= 2000: raise RuntimeError('statistics result truncated at 2000 rows: ' + where)
        return out

S = lambda t, f, n: {'statisticType': t, 'onStatisticField': f, 'outStatisticFieldName': n}
MED = lambda f, n: {'statisticType': 'percentile_cont', 'onStatisticField': f, 'outStatisticFieldName': n, 'statisticParameters': {'value': 0.5}}
JV = 'TOT_LND_VA + TOT_IMPR_V'  # just (market) value = land + buildings + extra features; CAMA_VAL is the last sale price
BASIC = [S('count', 'OBJECTID', 'n'), S('avg', JV, 'v'), S('avg', 'ACRES', 'a'), S('avg', 'TOT_LND_VA', 'lv'), S('avg', 'TOT_IMPR_V', 'bv'), S('sum', JV, 't')]

def cat(code):
    try: d = int(code[:2])
    except Exception: return 'Unclassified'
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

def r(x, k=0): return None if x is None else round(x, k)

ZIPS = [x['ZIPCODE'] for x in stats('ZIPCODE > 0', [S('count', 'OBJECTID', 'n')], 'ZIPCODE')]
print('zips', len(ZIPS))
jobs = {
  'use': lambda: stats('1=1', BASIC, 'PUSE,DESCPU'),
  'zip': lambda: stats('ZIPCODE > 0', BASIC + [MED(JV, 'med')], 'ZIPCODE'),
  'zipuse': lambda: [dict(a, ZIPCODE=z) for z in ZIPS for a in stats(f'ZIPCODE = {z}', [S('count', 'OBJECTID', 'n'), S('avg', JV, 'v')], 'PUSE')],
  'zipsf': lambda: stats("ZIPCODE > 0 AND PUSE = '0100'", [S('count', 'OBJECTID', 'n'), MED(JV, 'med'), S('avg', 'ACRES', 'a')], 'ZIPCODE'),
  'ziphx': lambda: stats("ZIPCODE > 0 AND PUSE = '0100' AND CURREXEMPT > 0", [S('count', 'OBJECTID', 'n')], 'ZIPCODE'),
  'usemed': lambda: stats('1=1', [MED(JV, 'med')], 'PUSE'),
  'sale': lambda: [a for y in range(1950, 2030, 10) for a in stats(f'SALESLYY >= {y} AND SALESLYY < {y + 10}', [S('count', 'OBJECTID', 'n')], 'SALESLYY,PUSE')],
  'price': lambda: stats("PUSE = '0100' AND SALESLYY >= 1950 AND CAMA_VAL >= 10000", [S('count', 'OBJECTID', 'n'), MED('CAMA_VAL', 'med')], 'SALESLYY'),
  'zipsale': lambda: stats("ZIPCODE > 0 AND PUSE = '0100' AND SALESLYY >= 2024 AND CAMA_VAL >= 10000", [S('count', 'OBJECTID', 'n'), MED('CAMA_VAL', 'med')], 'ZIPCODE'),
  'flood': lambda: stats('1=1', [S('count', 'OBJECTID', 'n'), S('avg', JV, 'v')], 'FLD_ZONE,PUSE'),
  'evac': lambda: stats('1=1', [S('count', 'OBJECTID', 'n')], 'EVAC_TYPE'),
  'zipgeo': lambda: get(BASE + '/zipcode/MapServer/0/query', {'where': '1=1', 'outFields': 'ZIPCODE,USPS_CITY', 'outSR': 4326, 'maxAllowableOffset': 0.0008, 'geometryPrecision': 4, 'f': 'geojson'}),
}
def rng(a, b): return f"(PUSE >= '{a}' AND PUSE < '{b}')"
GROUPS = {'Single-family': rng('0100', '0200'), 'Multi-family': rng('0300', '0400') + ' OR ' + rng('0800', '0900'), 'Condo & co-op': rng('0400', '0600'),
          'Mobile homes': rng('0200', '0300'), 'Other residential': rng('0600', '0800') + ' OR ' + rng('0900', '1000'), 'Vacant residential': rng('0000', '0100'),
          'Commercial': rng('1100', '4000'), 'Vacant commercial': rng('1000', '1100'), 'Industrial': rng('4100', '5000'), 'Vacant industrial': rng('4000', '4100'),
          'Agricultural': rng('5000', '7000'), 'Institutional': rng('7000', '8000'), 'Government': rng('8000', '9000'), 'Miscellaneous': "(PUSE >= '9000')"}
SALE = 'SALESLYY >= 1950 AND CAMA_VAL >= 10000'
CM = [S('count', 'OBJECTID', 'n'), MED(JV, 'med')]
CS = [S('count', 'OBJECTID', 'n'), MED('CAMA_VAL', 'med')]
for g, w in GROUPS.items():
    jobs['g|' + g + '|all'] = (lambda w=w: stats(f'({w})', CM + [S('avg', JV, 'v'), S('avg', 'ACRES', 'a')], ''))
    jobs['g|' + g + '|zip'] = (lambda w=w: stats(f'ZIPCODE > 0 AND ({w})', CM, 'ZIPCODE'))
    jobs['g|' + g + '|zipsale'] = (lambda w=w: stats(f'ZIPCODE > 0 AND ({w}) AND SALESLYY >= 2024 AND CAMA_VAL >= 10000', CS, 'ZIPCODE'))
    jobs['g|' + g + '|price'] = (lambda w=w: stats(f'({w}) AND {SALE}', CS, 'SALESLYY'))
    jobs['g|' + g + '|recent'] = (lambda w=w: stats(f'({w}) AND SALESLYY >= 2024 AND CAMA_VAL >= 10000', CS, ''))
with ThreadPoolExecutor(6) as ex:
    fut = {k: ex.submit(f) for k, f in jobs.items()}
    R = {}
    for k, f in fut.items():
        try: R[k] = f.result(); None if k.startswith('g|') else print(k, 'ok', len(R[k]) if isinstance(R[k], list) else len(R[k].get('features', [])))
        except Exception as e: print(k, 'FAILED', str(e)[:200]); R[k] = []
json.dump(R, open(os.path.join(os.path.dirname(__file__), '..', 'raw', 'jax', 'raw.json'), 'w'))

med = {x['PUSE']: x['med'] for x in R['usemed']}
uses = []
for x in R['use']:
    code = (x['PUSE'] or '').strip()
    if not code: continue
    uses.append({'code': code, 'desc': (x['DESCPU'] or '').strip() or 'Unknown', 'cat': cat(code), 'n': x['n'], 'avg': r(x['v']), 'med': r(med.get(x['PUSE'])), 'acres': r(x['a'] * x['n'], 1) if x['a'] else 0, 'land': r(x['lv']), 'bldg': r(x['bv']), 'total': r(x['t'])})
uses.sort(key=lambda u: -u['n'])
sf = {x['ZIPCODE']: x for x in R['zipsf']}
zs = {x['ZIPCODE']: x for x in R['zipsale']}
hx = {x['ZIPCODE']: x['n'] for x in R['ziphx']}
zu = {}
for x in R['zipuse']:
    c = cat((x['PUSE'] or '').strip()); z = zu.setdefault(str(x['ZIPCODE']), {})
    z.setdefault(c, [0, 0.0]); z[c][0] += x['n']; z[c][1] += (x['v'] or 0) * x['n']
geo = R['zipgeo'] if isinstance(R['zipgeo'], dict) else {'features': []}
city = {str(f['properties']['ZIPCODE']): f['properties'].get('USPS_CITY') for f in geo.get('features', [])}
zips = []
for x in R['zip']:
    z = x['ZIPCODE']
    if x['n'] < 30: continue
    s = sf.get(z, {})
    zips.append({'zip': str(z), 'city': (city.get(str(z)) or '').title(), 'n': x['n'], 'avg': r(x['v']), 'med': r(x['med']), 'total': r(x['t']), 'acres': r((x['a'] or 0) * x['n'], 1),
                 'sf_n': s.get('n', 0), 'sf_med': r(s.get('med')), 'sf_lot': r(s.get('a'), 3), 'homestead': r(100 * hx.get(z, 0) / s['n'], 1) if s.get('n') else None,
                 'sale_med': r(zs.get(z, {}).get('med')), 'sale_n': zs.get(z, {}).get('n', 0), 'mix': {c: {'n': v[0], 'total': r(v[1])} for c, v in zu.get(str(z), {}).items()}})
zips.sort(key=lambda z: z['zip'])
sales = {}
for x in R['sale']:
    y = x['SALESLYY']; c = cat((x['PUSE'] or '').strip())
    if y > 2026: continue
    s = sales.setdefault(y, {}); s.setdefault(c, 0); s[c] += x['n']
def fz(s):
    s = (s or '').upper()
    if 'VE' in s.split(',') or s.startswith('VE'): return 'Coastal high hazard (VE)'
    if re.search(r'(^|,)(AE|A|AO|AH)(,|$)', s): return '1% annual chance (A/AE)'
    if '0.2' in s: return '0.2% annual chance (500-yr)'
    if s.strip() in ('X', '') or 'MINIMAL' in s: return 'Minimal (X)'
    return 'Other'
flood = {}
for x in R['flood']:
    k = fz(x['FLD_ZONE']); c = cat((x['PUSE'] or '').strip())
    f = flood.setdefault(k, {}); f.setdefault(c, [0, 0.0]); f[c][0] += x['n']; f[c][1] += (x['v'] or 0) * x['n']
out = {'source': 'City of Jacksonville JaxGIS parcel layer (Duval County Property Appraiser data)', 'parcels': sum(u['n'] for u in uses),
       'uses': uses, 'zips': zips, 'sales': {str(y): v for y, v in sorted(sales.items())},
       'flood': {k: {c: {'n': v[0], 'total': r(v[1])} for c, v in d.items()} for k, d in flood.items()},
       'price': {str(x['SALESLYY']): {'n': x['n'], 'med': r(x['med'])} for x in sorted(R['price'], key=lambda x: x['SALESLYY']) if x['SALESLYY'] <= 2026},
       'evac': {(x['EVAC_TYPE'] or 'None').strip() or 'None': x['n'] for x in R['evac']},
       'geo': {'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {'zip': str(f['properties']['ZIPCODE'])}, 'geometry': f['geometry']} for f in geo.get('features', [])]}}
groups = {}
for g in GROUPS:
    a = (R['g|' + g + '|all'] or [{}])[0]; rc = (R['g|' + g + '|recent'] or [{}])[0]
    zs2 = {x['ZIPCODE']: x for x in R['g|' + g + '|zipsale']}
    groups[g] = {'n': a.get('n', 0), 'med': r(a.get('med')), 'avg': r(a.get('v')), 'acres': r(a.get('a'), 3), 'sale_med': r(rc.get('med')), 'sale_n': rc.get('n', 0),
                 'zip': {str(x['ZIPCODE']): {'n': x['n'], 'med': r(x['med']), 'sale_med': r(zs2.get(x['ZIPCODE'], {}).get('med')), 'sale_n': zs2.get(x['ZIPCODE'], {}).get('n', 0)} for x in R['g|' + g + '|zip']},
                 'price': {str(x['SALESLYY']): {'n': x['n'], 'med': r(x['med'])} for x in sorted(R['g|' + g + '|price'], key=lambda x: x['SALESLYY']) if x['SALESLYY'] <= 2026}}
out['groups'] = groups
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print('parcels', out['parcels'], 'uses', len(uses), 'zips', len(zips), 'geo', len(out['geo']['features']), 'bytes', os.path.getsize(OUT))
