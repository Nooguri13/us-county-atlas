"""Build city/town (Census place) dataset: ACS 2019-2023 5-year, Census 2020-2024 estimates, CDC PLACES 2024."""
import csv, json, os
from collections import defaultdict
import shapefile
from shapely.geometry import shape, Point
from shapely.strtree import STRtree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'raw', 'places')
OUT = os.path.join(ROOT, 'web', 'public', 'data', 'places.json')
atlas = json.load(open(os.path.join(ROOT, 'web', 'public', 'data', 'atlas.json')))
STATES = set(atlas['states'])
MIN_POP = 2500

def acs(table):
    out = {}
    with open(os.path.join(RAW, f'acsdt5y2023-{table}.dat')) as fh:
        head = fh.readline().rstrip('\n').split('|')
        for line in fh:
            if not line.startswith('1600000US'): continue
            r = line.rstrip('\n').split('|')
            row = {}
            for h, v in zip(head[1:], r[1:]):
                if '_E' in h:
                    try:
                        x = float(v); row[int(h.split('_E')[1])] = None if x < -100000 else x
                    except ValueError: row[int(h.split('_E')[1])] = None
            out[r[0][9:]] = row
    return out

T = {t: acs(t) for t in ['b01003', 'b19013', 'b19301', 'b17001', 'b25077', 'b25064', 'b15003', 'b23025', 'b01002', 'b08303', 'b28002', 'b25003', 'b03002', 'b25002', 'b08301', 'b27010', 'b19083']}
pop = T['b01003']
gaz = {}
for r in csv.DictReader(open(os.path.join(RAW, '2023_Gaz_place_national.txt'), encoding='latin-1'), delimiter='\t'):
    r = {k.strip(): v.strip() for k, v in r.items()}
    gaz[r['GEOID']] = r

def ratio(t, nums, den=1, scale=100):
    def f(g):
        row = T[t].get(g)
        if not row or not row.get(den): return None
        n = [row.get(k) for k in nums]
        return None if any(x is None for x in n) else sum(n) / row[den] * scale
    return f

def val(t, k=1):
    return lambda g: (T[t].get(g) or {}).get(k)

health = defaultdict(dict)
for r in csv.DictReader(open(os.path.join(RAW, 'places_health.csv'))):
    try: health[r['locationid']][r['measureid']] = float(r['data_value'])
    except ValueError: pass

sub = {}
parts = defaultdict(list)
for r in csv.DictReader(open(os.path.join(RAW, 'sub.csv'), encoding='latin-1')):
    g = r['STATE'] + r['PLACE']
    if r['SUMLEV'] == '162': sub[g] = (float(r['POPESTIMATE2020'] or 0), float(r['POPESTIMATE2024'] or 0))
    if r['SUMLEV'] == '157': parts[g].append((float(r['POPESTIMATE2024'] or 0), r['STATE'] + r['COUNTY']))

sf = shapefile.Reader(os.path.join(ROOT, 'raw', 'cb', 'cb_2023_us_county_5m'))
geoms, gfips = [], []
for sr in sf.shapeRecords():
    geoms.append(shape(sr.shape.__geo_interface__)); gfips.append(sr.record['GEOID'])
tree = STRtree(geoms)
def county_of(g):
    if parts.get(g): return max(parts[g])[1]
    z = gaz.get(g)
    if not z: return None
    p = Point(float(z['INTPTLONG']), float(z['INTPTLAT']))
    for j in tree.query(p):
        if geoms[j].contains(p): return gfips[j]
    return None

H = lambda m: (lambda g: health.get(g, {}).get(m))
M = [
    ('population', 'Population', 'People', 'int', None, val('b01003')),
    ('growth', 'Population growth 2020–24', 'People', 'pct', True, lambda g: (sub[g][1] / sub[g][0] - 1) * 100 if g in sub and sub[g][0] else None),
    ('density', 'Population density', 'People', 'dec1', None, lambda g: (pop[g][1] / float(gaz[g]['ALAND_SQMI'])) if g in gaz and float(gaz[g]['ALAND_SQMI'] or 0) > 0 and pop[g].get(1) else None),
    ('median_age', 'Median age', 'People', 'dec1', None, val('b01002')),
    ('income', 'Median household income', 'Economy & Jobs', 'usd', True, val('b19013')),
    ('per_capita_income', 'Per capita income', 'Economy & Jobs', 'usd', True, val('b19301')),
    ('poverty', 'Poverty rate', 'Economy & Jobs', 'pct', False, ratio('b17001', [2])),
    ('unemployment', 'Unemployment rate', 'Economy & Jobs', 'pct', False, ratio('b23025', [5], 3)),
    ('gini', 'Income inequality (Gini)', 'Economy & Jobs', 'dec2', False, val('b19083')),
    ('home_value', 'Median home value', 'Housing', 'usd', None, val('b25077')),
    ('rent', 'Median gross rent', 'Housing', 'usd', None, val('b25064')),
    ('owner_occupied', 'Homeownership rate', 'Housing', 'pct', True, ratio('b25003', [2])),
    ('vacancy', 'Housing vacancy rate', 'Housing', 'pct', False, ratio('b25002', [3])),
    ('bachelors', "Bachelor's degree or higher", 'Education', 'pct', True, ratio('b15003', [22, 23, 24, 25])),
    ('broadband', 'Households with broadband', 'Education', 'pct', True, ratio('b28002', [4])),
    ('long_commute', 'Commute 45+ minutes', 'Commuting', 'pct', False, ratio('b08303', [11, 12, 13])),
    ('transit', 'Commute by public transit', 'Commuting', 'pct', None, ratio('b08301', [10])),
    ('wfh', 'Work from home', 'Commuting', 'pct', None, ratio('b08301', [21])),
    ('uninsured', 'Uninsured', 'Health', 'pct', False, ratio('b27010', [17, 33, 50, 66])),
    ('obesity', 'Adult obesity', 'Health', 'pct', False, H('OBESITY')),
    ('smoking', 'Adult smoking', 'Health', 'pct', False, H('CSMOKING')),
    ('diabetes', 'Diabetes', 'Health', 'pct', False, H('DIABETES')),
    ('high_bp', 'High blood pressure', 'Health', 'pct', False, H('BPHIGH')),
    ('depression', 'Depression', 'Health', 'pct', False, H('DEPRESSION')),
    ('inactivity', 'Physical inactivity', 'Health', 'pct', False, H('LPA')),
    ('binge', 'Binge drinking', 'Health', 'pct', False, H('BINGE')),
    ('short_sleep', 'Short sleep (<7 hrs)', 'Health', 'pct', False, H('SLEEP')),
    ('mental_distress', 'Frequent mental distress', 'Health', 'pct', False, H('MHLTH')),
    ('hispanic', 'Hispanic or Latino', 'People', 'pct', None, ratio('b03002', [12])),
    ('white', 'White (non-Hispanic)', 'People', 'pct', None, ratio('b03002', [3])),
    ('black', 'Black (non-Hispanic)', 'People', 'pct', None, ratio('b03002', [4])),
    ('asian', 'Asian (non-Hispanic)', 'People', 'pct', None, ratio('b03002', [6])),
]
SRC = {'Health': 'CDC PLACES 2024 (model-based, 2022)', 'growth': 'Census population estimates (Vintage 2024)'}
ids = sorted(g for g in pop if g[:2] in STATES and (pop[g].get(1) or 0) >= MIN_POP and g in gaz)
names = [gaz[g]['NAME'] for g in ids]
out = {
    'metrics': [{'key': k, 'label': l, 'category': c, 'fmt': f, 'higherIsBetter': h,
                 'source': SRC.get(k) or SRC.get(c) or 'Census ACS 2019–2023 5-year'} for k, l, c, f, h, _ in M],
    'geoid': ids, 'name': names, 'county': [county_of(g) for g in ids],
    'lat': [round(float(gaz[g]['INTPTLAT']), 4) for g in ids], 'lon': [round(float(gaz[g]['INTPTLONG']), 4) for g in ids],
    'values': {},
}
for k, l, c, f, h, fn in M:
    vs = []
    for g in ids:
        try: v = fn(g)
        except (KeyError, ZeroDivisionError, TypeError): v = None
        vs.append(None if v is None else round(v, 3 if f == 'dec2' else 1))
    out['values'][k] = vs
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print('places', len(ids), 'metrics', len(M), 'bytes', os.path.getsize(OUT), 'no county', sum(1 for c in out['county'] if not c))
for k in out['values']:
    print(k, sum(1 for v in out['values'][k] if v is not None), end='; ')
i = ids.index('3651000'); print('\nNYC', {k: out['values'][k][i] for k in out['values']}, out['county'][i])
