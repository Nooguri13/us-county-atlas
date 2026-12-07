"""Build long-run county/state/US time series from official sources into web/public/data/ts/."""
import csv, glob, io, json, os, re, zipfile
from collections import defaultdict
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'raw', 'ts')
OUT = os.path.join(ROOT, 'web', 'public', 'data', 'ts')
os.makedirs(OUT, exist_ok=True)
atlas = json.load(open(os.path.join(ROOT, 'web', 'public', 'data', 'atlas.json')))
FIPS = atlas['counties']['fips']
NAMES = atlas['counties']['name']
FSET = set(FIPS)
STATES = sorted(atlas['states'])
ABBR = {s: atlas['states'][s]['abbr'] for s in STATES}
ST_BY_ABBR = {v: k for k, v in ABBR.items()}

def num(x):
    if x is None: return None
    if isinstance(x, (int, float)): return float(x)
    x = str(x).strip().replace(',', '')
    try: return float(x)
    except ValueError: return None

ALIAS = {'12086': '12025', '46102': '46113', '02158': '02270'}  # renamed/recoded counties

def save(key, meta, years, county, state, us, digits=0):
    years = sorted(years)
    county = dict(county)
    for new, old in ALIAS.items():
        if old in county: county[new] = {**county[old], **county.get(new, {})}
    def arr(d):
        if not d: return None
        out = [d.get(y) for y in years]
        out = [None if v is None else (round(v, digits) if digits else int(round(v))) for v in out]
        return out if any(v is not None for v in out) else None
    data = {'key': key, **meta, 'years': years,
            'us': arr(us), 'states': {s: arr(state.get(s)) for s in STATES},
            'counties': [arr(county.get(f)) for f in FIPS]}
    with open(os.path.join(OUT, key + '.json'), 'w') as fh:
        json.dump(data, fh, separators=(',', ':'))
    n = sum(1 for c in data['counties'] if c)
    print(key, years[0], years[-1], 'counties', n, 'bytes', os.path.getsize(os.path.join(OUT, key + '.json')))
    return {'key': key, **meta, 'start': years[0], 'end': years[-1], 'counties': n}

# ---------------- Population (Census) ----------------
def population():
    cty, st = defaultdict(dict), defaultdict(dict)
    for fn in ['e7079co.txt', 'e8089co.txt']:
        years, pend, buf = [], None, []
        def flush():
            if pend and len(buf) >= len(years):
                for y, v in zip(years, buf[-len(years):]):
                    v = num(v)
                    if pend.endswith('000'): st[pend[:2]][y] = v
                    else: cty[pend][y] = v
        for line in open(os.path.join(RAW, fn), encoding='latin-1'):
            if line.startswith('Code'):
                flush(); pend, buf = None, []
                years = [int(y) for y in re.findall(r'\b(19[789]\d)\b', line)]
                continue
            m = re.match(r'^(\d{5})\s(.*)$', line)
            if m and years:
                flush()
                pend = m.group(1)
                toks = m.group(2).split()
                buf = []
                for t in reversed(toks):
                    if re.fullmatch(r'\d+', t): buf.insert(0, t)
                    else: break
            elif pend is not None:
                toks = line.split()
                tail = []
                for t in reversed(toks):
                    if re.fullmatch(r'\d+', t): tail.insert(0, t)
                    else: break
                if tail: buf += tail
                else: flush(); pend, buf = None, []
        flush()
    block1 = False
    for line in open(os.path.join(RAW, '99c8_00.txt'), encoding='latin-1'):
        if line.startswith('Block 1'): block1 = True; continue
        if line.startswith('Block 2'): break
        if not block1: continue
        m = re.match(r'^\d+\s+(\d{2}|\d{5})\s+((?:[\d,]+\s+){11})', line)
        if not m: continue
        f = m.group(1); vals = [num(v) for v in m.group(2).split()][:10]
        for y, v in zip(range(1999, 1989, -1), vals):
            if len(f) == 2: st[f][y] = v
            else: cty[f][y] = v
    for fn, ys in [('co-est00int-tot.csv', range(2000, 2010)), ('co-est2020-alldata.csv', range(2010, 2020)), ('co-est2025-alldata.csv', range(2020, 2026))]:
        for r in csv.DictReader(open(os.path.join(RAW, fn), encoding='latin-1')):
            s = r['STATE'].zfill(2); f = s + r['COUNTY'].zfill(3)
            for y in ys:
                v = num(r.get(f'POPESTIMATE{y}'))
                if int(r['SUMLEV']) == 40: st[s][y] = v
                elif int(r['SUMLEV']) == 50: cty[f][y] = v
    us = defaultdict(float)
    for s in STATES:
        for y, v in st[s].items():
            if v: us[y] += v
    years = set(range(1970, 2026))
    return cty, st, dict(us), years

# ---------------- BEA ----------------
def bea_rows(zipname):
    z = zipfile.ZipFile(os.path.join(RAW, zipname))
    for n in z.namelist():
        if not n.endswith('.csv') or 'definition' in n.lower(): continue
        rows = csv.reader(io.TextIOWrapper(z.open(n), encoding='latin-1'))
        head = next(rows)
        ycols = [(i, int(h)) for i, h in enumerate(head) if h.strip().isdigit()]
        for r in rows:
            if len(r) < len(head): continue
            yield r[0].strip().strip('"').strip(), r[1], r[4].strip(), {y: num(r[i]) for i, y in ycols}

def combo_members(f, name):
    m = re.match(r'^(.*),\s*([A-Z]{2})\*?$', name.strip())
    if not m or '+' not in m.group(1): return []
    st = ST_BY_ABBR.get(m.group(2)); parts = [p.strip() for p in re.split(r'[,+]', m.group(1)) if p.strip()]
    lookup = {NAMES[i]: FIPS[i] for i in range(len(FIPS)) if FIPS[i][:2] == st}
    out = []
    for k, p in enumerate(parts):
        p2 = re.sub(r' City$', '', p)
        cands = [p + ' County', p2 + ' city', p + ' city'] if k == 0 else [p2 + ' city', p + ' County', p]
        for c in cands:
            if c in lookup: out.append(lookup[c]); break
    return out

def bea(zipnames, line, share_combos):
    cty, st, us, years = defaultdict(dict), defaultdict(dict), {}, set()
    for zn in zipnames:
        for f, name, lc, vals in bea_rows(zn):
            if lc != line or not re.fullmatch(r'\d{5}', f): continue
            vals = {y: v for y, v in vals.items() if v is not None}
            years |= set(vals)
            if f == '00000': us.update(vals)
            elif f.endswith('000'): st[f[:2]].update(vals)
            elif f in FSET: cty[f].update(vals)
            elif share_combos:
                for m in combo_members(f, name): cty[m].update(vals)
    return cty, st, us, years

# ---------------- LAUS ----------------
def laus():
    lf, un, cty = defaultdict(lambda: defaultdict(float)), defaultdict(lambda: defaultdict(float)), defaultdict(dict)
    years = set()
    for fn in sorted(glob.glob(os.path.join(RAW, 'laucnty[0-9][0-9].xlsx'))):
        ws = openpyxl.load_workbook(fn, read_only=True).active
        for r in ws.iter_rows(values_only=True):
            if not r or not r[1] or not str(r[1]).strip().isdigit() or not r[2] or not str(r[2]).strip().isdigit(): continue
            s = str(r[1]).strip().zfill(2); f = s + str(r[2]).strip().zfill(3)
            y = int(str(r[4]).strip()[:4]); L, U = num(r[5]), num(r[7])
            if not L or U is None: continue
            years.add(y)
            cty[f][y] = U / L * 100
            lf[s][y] += L; un[s][y] += U
    st = {s: {y: un[s][y] / lf[s][y] * 100 for y in lf[s]} for s in lf}
    us = {y: sum(un[s][y] for s in STATES if y in un[s]) / sum(lf[s][y] for s in STATES if y in lf[s]) * 100 for y in years}
    return cty, st, us, years

# ---------------- FARS ----------------
def fars():
    cty, st = defaultdict(dict), defaultdict(dict)
    years = set()
    for fn in sorted(glob.glob(os.path.join(RAW, 'FARS*NationalCSV.zip'))):
        y = int(re.search(r'FARS(\d{4})', fn).group(1))
        try: z = zipfile.ZipFile(fn)
        except zipfile.BadZipFile: print('bad zip', fn); continue
        mem = [n for n in z.namelist() if os.path.basename(n).lower() == 'accident.csv']
        if not mem: print('no accident.csv', fn); continue
        years.add(y)
        c, s_ = defaultdict(float), defaultdict(float)
        for r in csv.DictReader(io.TextIOWrapper(z.open(mem[0]), encoding='latin-1')):
            r = {re.sub(r'[^A-Z_]', '', k.upper()): v for k, v in r.items() if k}
            s = str(int(r['STATE'])).zfill(2); k = int(r['COUNTY'] or 0); d = num(r['FATALS']) or 0
            s_[s] += d
            if 0 < k < 997: c[s + str(k).zfill(3)] += d
        for f, d in c.items(): cty[f][y] = d
        for s, d in s_.items(): st[s][y] = d
    us = {y: sum(st[s].get(y, 0) for s in st) for y in years}
    return cty, st, us, years

def rate(num_, den, per=1e5):
    out = defaultdict(dict)
    for k, d in num_.items():
        for y, v in d.items():
            p = den.get(k, {}).get(y)
            if p: out[k][y] = v / p * per
    return out

index = []
pc, ps, pu, py = population()
index.append(save('population', {'label': 'Population', 'unit': 'people', 'format': 'int', 'source': 'U.S. Census Bureau population estimates (intercensal 1970–2020, postcensal 2020–2025)'}, py, pc, ps, pu))

c, s, u, y = bea(['CAINC1.zip'], '3', True)
index.append(save('per_capita_income', {'label': 'Per capita personal income', 'unit': '$ (current)', 'format': 'usd', 'source': 'U.S. Bureau of Economic Analysis, CAINC1'}, y, c, s, u))
c, s, u, y = bea(['CAINC1.zip'], '1', False)
index.append(save('personal_income', {'label': 'Total personal income', 'unit': '$ thousands (current)', 'format': 'usdk', 'source': 'U.S. Bureau of Economic Analysis, CAINC1'}, y, c, s, u))
c, s, u, y = bea(['CAEMP25S.zip', 'CAEMP25N.zip'], '10', False)
index.append(save('employment', {'label': 'Total jobs', 'unit': 'jobs', 'format': 'int', 'source': 'U.S. Bureau of Economic Analysis, CAEMP25S (SIC, 1969–2000) and CAEMP25N (NAICS, 2001+)'}, y, c, s, u))

c, s, u, y = laus()
index.append(save('unemployment_rate', {'label': 'Unemployment rate', 'unit': '%', 'format': 'pct1', 'source': 'U.S. Bureau of Labor Statistics, Local Area Unemployment Statistics'}, y, c, s, u, 1))

fc, fs, fu, fy = fars()
if fy:
    index.append(save('crash_deaths_total', {'label': 'Traffic crash deaths', 'unit': 'deaths', 'format': 'int', 'source': 'NHTSA Fatality Analysis Reporting System (FARS)'}, fy, fc, fs, fu))
    popk = {**{f: pc[f] for f in pc}}
    index.append(save('crash_rate', {'label': 'Traffic deaths per 100,000 people', 'unit': 'per 100k', 'format': 'num1', 'source': 'NHTSA FARS; Census population estimates'},
                      fy, rate(fc, popk), rate(fs, ps), rate({'us': fu}, {'us': pu})['us'], 1))

json.dump(index, open(os.path.join(OUT, 'index.json'), 'w'), indent=1)
print('series', len(index))
