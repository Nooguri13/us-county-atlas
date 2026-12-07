"""Build the compact county dataset consumed by the web app from raw public sources."""
import csv, json, glob, os, math

RAW = os.path.join(os.path.dirname(__file__), '..', 'raw')
OUT = os.path.join(os.path.dirname(__file__), '..', 'web', 'public', 'data', 'atlas.json')

REGIONS = {
    'Northeast': ['09', '23', '25', '33', '44', '50', '34', '36', '42'],
    'Midwest': ['17', '18', '26', '39', '55', '19', '20', '27', '29', '31', '38', '46'],
    'South': ['10', '11', '12', '13', '24', '37', '45', '51', '54', '01', '21', '28', '47', '05', '22', '40', '48'],
    'West': ['04', '08', '16', '30', '32', '35', '49', '56', '02', '06', '15', '41', '53'],
}
STATE_REGION = {s: r for r, ss in REGIONS.items() for s in ss}

# key, label, short, category, unit, fmt, higher_is_better, source, agg, description
# fmt: int | dec1 | dec2 | pct | usd | score ; agg: sum | wmean | density
M = []
def m(key, label, cat, fmt, hib, source, desc, unit='', agg='wmean', featured=False, col=None, scale=1.0):
    M.append(dict(key=key, label=label, category=cat, fmt=fmt, higherIsBetter=hib, source=source,
                  description=desc, unit=unit, agg=agg, featured=featured, col=col, scale=scale))

CHR = 'County Health Rankings 2025'
NRI = 'FEMA National Risk Index'
QCEW = 'BLS QCEW 2023'
GAZ = 'Census Gazetteer 2023'

# ---- Featured top 20 ----
m('population', 'Population', 'People', 'int', None, CHR, 'Total resident population.', 'people', 'sum', True, 'Population')
m('density', 'Population density', 'People', 'dec1', None, GAZ, 'Residents per square mile of land.', 'per sq mi', 'density', True)
m('income', 'Median household income', 'Economy & Jobs', 'usd', True, CHR, 'Median annual household income.', 'USD', 'wmean', True, 'Median Household Income')
m('unemployment', 'Unemployment rate', 'Economy & Jobs', 'pct', False, CHR, 'Share of the labor force aged 16+ that is unemployed.', '%', 'wmean', True, 'Unemployment', 100)
m('child_poverty', 'Children in poverty', 'Economy & Jobs', 'pct', False, CHR, 'Share of people under 18 living in poverty.', '%', 'wmean', True, 'Children in Poverty', 100)
m('avg_pay', 'Average annual pay', 'Economy & Jobs', 'usd', True, QCEW, 'Average annual pay per job covered by unemployment insurance.', 'USD', 'wmean', True)
m('crash_deaths', 'Motor vehicle crash deaths', 'Safety & Accidents', 'dec1', False, CHR, 'Traffic crash deaths per 100,000 residents.', 'per 100k', 'wmean', True, 'Motor Vehicle Crash Deaths')
m('wildfire_risk', 'Wildfire risk', 'Environment & Hazards', 'score', False, NRI, 'FEMA wildfire risk score (0-100, national percentile).', 'score', 'wmean', True)
m('pm25', 'Air pollution (PM2.5)', 'Environment & Hazards', 'dec1', False, CHR, 'Average daily fine particulate matter, micrograms per cubic meter.', 'µg/m³', 'wmean', True, 'Air Pollution: Particulate Matter')
m('hazard_risk', 'Natural hazard risk', 'Environment & Hazards', 'score', False, NRI, 'FEMA composite risk score across 18 natural hazards (0-100).', 'score', 'wmean', True)
m('life_expectancy', 'Life expectancy', 'Health', 'dec1', True, CHR, 'Average years a person can expect to live.', 'years', 'wmean', True, 'Life Expectancy')
m('obesity', 'Adult obesity', 'Health', 'pct', False, CHR, 'Share of adults with a BMI of 30 or more.', '%', 'wmean', True, 'Adult Obesity', 100)
m('smoking', 'Adult smoking', 'Health', 'pct', False, CHR, 'Share of adults who currently smoke.', '%', 'wmean', True, 'Adult Smoking', 100)
m('uninsured', 'Uninsured', 'Health', 'pct', False, CHR, 'Share of people under 65 without health insurance.', '%', 'wmean', True, 'Uninsured', 100)
m('overdose', 'Drug overdose deaths', 'Safety & Accidents', 'dec1', False, CHR, 'Drug overdose deaths per 100,000 residents.', 'per 100k', 'wmean', True, 'Drug Overdose Deaths')
m('homicides', 'Homicides', 'Safety & Accidents', 'dec1', False, CHR, 'Homicide deaths per 100,000 residents.', 'per 100k', 'wmean', True, 'Homicides')
m('broadband', 'Broadband access', 'Education & Housing', 'pct', True, CHR, 'Share of households with a broadband internet connection.', '%', 'wmean', True, 'Broadband Access', 100)
m('hs_completion', 'High school completion', 'Education & Housing', 'pct', True, CHR, 'Share of adults 25+ with a high school diploma or equivalent.', '%', 'wmean', True, 'High School Completion', 100)
m('housing_problems', 'Severe housing problems', 'Education & Housing', 'pct', False, CHR, 'Share of households with overcrowding, high costs, or lacking kitchen or plumbing.', '%', 'wmean', True, 'Severe Housing Problems', 100)
m('injury_deaths', 'Injury deaths (all accidents)', 'Safety & Accidents', 'dec1', False, CHR, 'Deaths from intentional and unintentional injuries per 100,000.', 'per 100k', 'wmean', True, 'Injury Deaths')

# ---- Extended ----
m('employment', 'Total employment', 'Economy & Jobs', 'int', None, QCEW, 'Average number of jobs covered by unemployment insurance.', 'jobs', 'sum')
m('establishments', 'Business establishments', 'Economy & Jobs', 'int', None, QCEW, 'Number of business establishments.', 'establishments', 'sum')
m('job_growth', 'Job growth (1 yr)', 'Economy & Jobs', 'pct', True, QCEW, 'Change in total employment from 2022 to 2023.', '%', 'wmean')
m('income_inequality', 'Income inequality ratio', 'Economy & Jobs', 'dec2', False, CHR, 'Ratio of household income at the 80th percentile to the 20th percentile.', 'ratio', 'wmean', col='Income Inequality')
m('gender_pay_gap', 'Gender pay ratio', 'Economy & Jobs', 'dec2', True, CHR, "Women's median earnings divided by men's.", 'ratio', 'wmean', col='Gender Pay Gap')
m('disconnected_youth', 'Disconnected youth', 'Economy & Jobs', 'pct', False, CHR, 'Share of 16-19 year olds neither working nor in school.', '%', 'wmean', col='Disconnected Youth', scale=100)
m('child_care_cost', 'Child care cost burden', 'Economy & Jobs', 'pct', False, CHR, 'Child care costs for two children as a share of median household income.', '%', 'wmean', col='Child Care Cost Burden', scale=100)
m('firearm_fatalities', 'Firearm fatalities', 'Safety & Accidents', 'dec1', False, CHR, 'Firearm deaths per 100,000 residents.', 'per 100k', 'wmean', col='Firearm Fatalities')
m('suicides', 'Suicides', 'Safety & Accidents', 'dec1', False, CHR, 'Suicide deaths per 100,000 residents (age-adjusted).', 'per 100k', 'wmean', col='Suicides')
m('alcohol_driving', 'Alcohol-impaired driving deaths', 'Safety & Accidents', 'pct', False, CHR, 'Share of driving deaths involving alcohol.', '%', 'wmean', col='Alcohol-Impaired Driving Deaths', scale=100)
m('traffic_volume', 'Traffic volume', 'Safety & Accidents', 'dec1', False, CHR, 'Average traffic volume per meter of major roadways.', 'vehicles/m', 'wmean', col='Traffic Volume')
m('long_commute', 'Long solo commute', 'Safety & Accidents', 'pct', False, CHR, 'Share of solo drivers commuting more than 30 minutes.', '%', 'wmean', col='Long Commute - Driving Alone', scale=100)
m('wildfire_loss', 'Wildfire expected annual loss', 'Environment & Hazards', 'usd', False, NRI, 'Expected annual dollar loss from wildfire.', 'USD', 'sum')
m('hazard_loss', 'Expected annual loss (all hazards)', 'Environment & Hazards', 'usd', False, NRI, 'Expected annual dollar loss from all natural hazards.', 'USD', 'sum')
m('social_vulnerability', 'Social vulnerability', 'Environment & Hazards', 'score', False, NRI, 'FEMA social vulnerability score (0-100).', 'score', 'wmean')
m('resilience', 'Community resilience', 'Environment & Hazards', 'score', True, NRI, 'FEMA community resilience score (0-100).', 'score', 'wmean')
for k, lab in [('HRCN', 'Hurricane'), ('TRND', 'Tornado'), ('IFLD', 'Riverine flooding'), ('CFLD', 'Coastal flooding'), ('ERQK', 'Earthquake'),
               ('HWAV', 'Heat wave'), ('DRGT', 'Drought'), ('WNTW', 'Winter weather'), ('HAIL', 'Hail'), ('LTNG', 'Lightning'),
               ('SWND', 'Strong wind'), ('LNDS', 'Landslide'), ('CWAV', 'Cold wave')]:
    m(k.lower() + '_risk', lab + ' risk', 'Environment & Hazards', 'score', False, NRI, f'FEMA {lab.lower()} risk score (0-100).', 'score', 'wmean')
m('water_violations', 'Drinking water violations', 'Environment & Hazards', 'pct', False, CHR, 'Indicator of a health-based drinking water violation in the county (100 = yes).', '%', 'wmean', col='Drinking Water Violations', scale=100)
m('exercise_access', 'Access to exercise', 'Environment & Hazards', 'pct', True, CHR, 'Share of residents with adequate access to places for physical activity.', '%', 'wmean', col='Access to Exercise Opportunities', scale=100)
m('parks_access', 'Access to parks', 'Environment & Hazards', 'pct', True, CHR, 'Share of residents living within half a mile of a park.', '%', 'wmean', col='Access to Parks', scale=100)
m('premature_death', 'Premature death (YPLL)', 'Health', 'int', False, CHR, 'Years of potential life lost before 75 per 100,000.', 'per 100k', 'wmean', col='Premature Death')
m('poor_health', 'Poor or fair health', 'Health', 'pct', False, CHR, 'Share of adults reporting poor or fair health.', '%', 'wmean', col='Poor or Fair Health', scale=100)
m('mental_distress', 'Frequent mental distress', 'Health', 'pct', False, CHR, 'Share of adults with 14+ poor mental health days per month.', '%', 'wmean', col='Frequent Mental Distress', scale=100)
m('diabetes', 'Diabetes prevalence', 'Health', 'pct', False, CHR, 'Share of adults with diagnosed diabetes.', '%', 'wmean', col='Diabetes Prevalence', scale=100)
m('inactivity', 'Physical inactivity', 'Health', 'pct', False, CHR, 'Share of adults with no leisure-time physical activity.', '%', 'wmean', col='Physical Inactivity', scale=100)
m('excessive_drinking', 'Excessive drinking', 'Health', 'pct', False, CHR, 'Share of adults reporting binge or heavy drinking.', '%', 'wmean', col='Excessive Drinking', scale=100)
m('food_insecurity', 'Food insecurity', 'Health', 'pct', False, CHR, 'Share of people lacking adequate access to food.', '%', 'wmean', col='Food Insecurity', scale=100)
m('insufficient_sleep', 'Insufficient sleep', 'Health', 'pct', False, CHR, 'Share of adults sleeping less than 7 hours.', '%', 'wmean', col='Insufficient Sleep', scale=100)
m('loneliness', 'Feelings of loneliness', 'Health', 'pct', False, CHR, 'Share of adults who always, usually or sometimes feel lonely.', '%', 'wmean', col='Feelings of Loneliness', scale=100)
m('low_birth_weight', 'Low birth weight', 'Health', 'pct', False, CHR, 'Share of live births under 2,500 grams.', '%', 'wmean', col='Low Birth Weight', scale=100)
m('infant_mortality', 'Infant mortality', 'Health', 'dec1', False, CHR, 'Infant deaths per 1,000 live births.', 'per 1k', 'wmean', col='Infant Mortality')
m('teen_births', 'Teen births', 'Health', 'dec1', False, CHR, 'Births per 1,000 females aged 15-19.', 'per 1k', 'wmean', col='Teen Births')
m('primary_care', 'Primary care physicians', 'Health', 'dec1', True, CHR, 'Primary care physicians per 100,000 residents.', 'per 100k', 'wmean', col='Primary Care Physicians', scale=100000)
m('mental_providers', 'Mental health providers', 'Health', 'dec1', True, CHR, 'Mental health providers per 100,000 residents.', 'per 100k', 'wmean', col='Mental Health Providers', scale=100000)
m('dentists', 'Dentists', 'Health', 'dec1', True, CHR, 'Dentists per 100,000 residents.', 'per 100k', 'wmean', col='Dentists', scale=100000)
m('preventable_stays', 'Preventable hospital stays', 'Health', 'int', False, CHR, 'Preventable hospital stays per 100,000 Medicare enrollees.', 'per 100k', 'wmean', col='Preventable Hospital Stays')
m('flu_vaccinations', 'Flu vaccinations', 'Health', 'pct', True, CHR, 'Share of Medicare enrollees receiving a flu vaccination.', '%', 'wmean', col='Flu Vaccinations', scale=100)
m('some_college', 'Some college', 'Education & Housing', 'pct', True, CHR, 'Share of adults 25-44 with some post-secondary education.', '%', 'wmean', col='Some College', scale=100)
m('hs_graduation', 'High school graduation', 'Education & Housing', 'pct', True, CHR, 'Share of ninth graders who graduate in four years.', '%', 'wmean', col='High School Graduation', scale=100)
m('homeownership', 'Homeownership', 'Education & Housing', 'pct', True, CHR, 'Share of occupied housing units that are owner-occupied.', '%', 'wmean', col='Homeownership', scale=100)
m('housing_cost_burden', 'Severe housing cost burden', 'Education & Housing', 'pct', False, CHR, 'Share of households spending 50% or more of income on housing.', '%', 'wmean', col='Severe Housing Cost Burden', scale=100)
m('single_parent', 'Children in single-parent homes', 'Education & Housing', 'pct', None, CHR, 'Share of children living in single-parent households.', '%', 'wmean', col='Children in Single-Parent Households', scale=100)
m('voter_turnout', 'Voter turnout', 'Education & Housing', 'pct', True, CHR, 'Share of the citizen voting-age population that voted.', '%', 'wmean', col='Voter Turnout', scale=100)
m('social_associations', 'Social associations', 'Education & Housing', 'dec1', True, CHR, 'Membership associations per 10,000 residents.', 'per 10k', 'wmean', col='Social Associations')
m('pct_under18', 'Under 18', 'People', 'pct', None, CHR, 'Share of population under 18.', '%', 'wmean', col='% Below 18 Years of Age', scale=100)
m('pct_65plus', 'Age 65 and older', 'People', 'pct', None, CHR, 'Share of population aged 65+.', '%', 'wmean', col='% 65 and Older', scale=100)
m('pct_female', 'Female', 'People', 'pct', None, CHR, 'Share of population that is female.', '%', 'wmean', col='% Female', scale=100)
m('pct_rural', 'Rural population', 'People', 'pct', None, CHR, 'Share of population living in rural areas.', '%', 'wmean', col='% Rural', scale=100)
m('pct_white', 'Non-Hispanic White', 'People', 'pct', None, CHR, 'Share of population that is non-Hispanic White.', '%', 'wmean', col='% Non-Hispanic White', scale=100)
m('pct_black', 'Non-Hispanic Black', 'People', 'pct', None, CHR, 'Share of population that is non-Hispanic Black.', '%', 'wmean', col='% Non-Hispanic Black', scale=100)
m('pct_hispanic', 'Hispanic', 'People', 'pct', None, CHR, 'Share of population that is Hispanic.', '%', 'wmean', col='% Hispanic', scale=100)
m('pct_asian', 'Asian', 'People', 'pct', None, CHR, 'Share of population that is Asian.', '%', 'wmean', col='% Asian', scale=100)
m('pct_aian', 'American Indian / Alaska Native', 'People', 'pct', None, CHR, 'Share of population that is American Indian or Alaska Native.', '%', 'wmean', col='% American Indian or Alaska Native', scale=100)
m('pct_disability', 'Disability (functional limitations)', 'People', 'pct', None, CHR, 'Share of adults with a functional disability.', '%', 'wmean', col='% Disability: Functional Limitations', scale=100)
m('pct_limited_english', 'Not proficient in English', 'People', 'pct', None, CHR, 'Share of population not proficient in English.', '%', 'wmean', col='% Not Proficient in English', scale=100)
m('land_area', 'Land area', 'People', 'int', None, GAZ, 'Land area in square miles.', 'sq mi', 'sum')

INDUSTRIES = [('1011', 'Natural resources & mining'), ('1012', 'Construction'), ('1013', 'Manufacturing'),
              ('1021', 'Trade, transport & utilities'), ('1022', 'Information'), ('1023', 'Financial activities'),
              ('1024', 'Professional & business services'), ('1025', 'Education & health services'),
              ('1026', 'Leisure & hospitality'), ('1027', 'Other services')]
HAZARDS = [('AVLN', 'Avalanche'), ('CFLD', 'Coastal flooding'), ('CWAV', 'Cold wave'), ('DRGT', 'Drought'), ('ERQK', 'Earthquake'),
           ('HAIL', 'Hail'), ('HWAV', 'Heat wave'), ('HRCN', 'Hurricane'), ('ISTM', 'Ice storm'), ('LNDS', 'Landslide'),
           ('LTNG', 'Lightning'), ('IFLD', 'Riverine flooding'), ('SWND', 'Strong wind'), ('TRND', 'Tornado'),
           ('TSUN', 'Tsunami'), ('VLCN', 'Volcanic activity'), ('WFIR', 'Wildfire'), ('WNTW', 'Winter weather')]


def num(x):
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (TypeError, ValueError):
        return None


# ---- CHR ----
rows = list(csv.reader(open(os.path.join(RAW, 'chr2025.csv'), encoding='latin-1')))
hdr, data = rows[0], rows[2:]
ci = {h: i for i, h in enumerate(hdr)}
counties, states, us = {}, {}, {}
state_names = {}
for r in data:
    fips, abbr, name = r[ci['5-digit FIPS Code']], r[ci['State Abbreviation']], r[ci['Name']]
    vals = {}
    for mm in M:
        if mm['col']:
            v = num(r[ci[mm['col'] + ' raw value']])
            vals[mm['key']] = None if v is None else v * mm['scale']
    if fips == '00000':
        us = vals
    elif fips.endswith('000'):
        states[fips[:2]] = vals
        state_names[fips[:2]] = (abbr, name)
    else:
        counties[fips] = dict(name=name, state=fips[:2], vals=vals)

# ---- Gazetteer ----
for r in csv.DictReader(open(os.path.join(RAW, '2023_Gaz_counties_national.txt')), delimiter='\t'):
    r = {k.strip(): v.strip() for k, v in r.items()}
    c = counties.get(r['GEOID'])
    if c:
        c['vals']['land_area'] = num(r['ALAND_SQMI'])
        c['lat'], c['lon'] = num(r['INTPTLAT']), num(r['INTPTLONG'])

# ---- NRI ----
hazard_loss = {}
for f in sorted(glob.glob(os.path.join(RAW, 'nri_*.json'))):
    for feat in json.load(open(f))['features']:
        a = feat['attributes']
        c = counties.get(a['STCOFIPS'])
        if not c:
            continue
        v = c['vals']
        v['hazard_risk'] = a['RISK_SCORE']; v['hazard_loss'] = a['EAL_VALT']
        v['social_vulnerability'] = a['SOVI_SCORE']; v['resilience'] = a['RESL_SCORE']
        v['wildfire_risk'] = a['WFIR_RISKS']; v['wildfire_loss'] = a['WFIR_EALT']
        for k in ['HRCN', 'TRND', 'IFLD', 'CFLD', 'ERQK', 'HWAV', 'DRGT', 'WNTW', 'HAIL', 'LTNG', 'SWND', 'LNDS', 'CWAV']:
            v[k.lower() + '_risk'] = a.get(k + '_RISKS')
        c['risk_rating'] = a['RISK_RATNG']
        hazard_loss[a['STCOFIPS']] = [round(a.get(h + '_EALT') or 0) for h, _ in HAZARDS]

# ---- QCEW ----
def qcew(code):
    out = {}
    for r in csv.DictReader(open(os.path.join(RAW, f'qcew_{code}.csv'))):
        out.setdefault((r['area_fips'], r['own_code'], r['agglvl_code']), r)
    return out
q10 = qcew('10')
industry_emp = {}
ind_tables = {code: qcew(code) for code, _ in INDUSTRIES}
for fips, c in counties.items():
    t = q10.get((fips, '0', '70'))
    if t and t['disclosure_code'] != 'N':
        c['vals']['employment'] = num(t['annual_avg_emplvl'])
        c['vals']['establishments'] = num(t['annual_avg_estabs'])
        c['vals']['avg_pay'] = num(t['avg_annual_pay'])
        c['vals']['job_growth'] = num(t['oty_annual_avg_emplvl_pct_chg'])
    row = []
    for code, _ in INDUSTRIES:
        t = ind_tables[code].get((fips, '5', '73'))
        row.append(int(num(t['annual_avg_emplvl']) or 0) if t and t['disclosure_code'] != 'N' else 0)
    gov = 0
    for own in '123':
        t = q10.get((fips, own, '71'))
        if t and t['disclosure_code'] != 'N':
            gov += int(num(t['annual_avg_emplvl']) or 0)
    row.append(gov)
    industry_emp[fips] = row

# ---- Density ----
for c in counties.values():
    v = c['vals']
    if v.get('population') and v.get('land_area'):
        v['density'] = v['population'] / v['land_area']

# ---- State & US aggregates for non-CHR metrics ----
def aggregate(group_keys):
    res = {}
    for mm in M:
        k = mm['key']
        groups = {}
        for fips, c in counties.items():
            g = group_keys(fips)
            v = c['vals'].get(k); p = c['vals'].get('population') or 0
            if v is None:
                continue
            s = groups.setdefault(g, [0.0, 0.0])
            if mm['agg'] == 'sum':
                s[0] += v; s[1] = 1
            else:
                s[0] += v * p; s[1] += p
        for g, (a, b) in groups.items():
            res.setdefault(g, {})[k] = a if mm['agg'] == 'sum' else (a / b if b else None)
    return res

CHR_KEYS = {mm['key'] for mm in M if mm['col'] and mm['key'] != 'land_area'}
def merge(dst, src):
    for k, v in src.items():
        if k not in CHR_KEYS or dst.get(k) is None:
            dst[k] = v
for st, vals in aggregate(lambda f: f[:2]).items():
    merge(states.setdefault(st, {}), vals)
merge(us, aggregate(lambda f: 'US')['US'])
for d in list(states.values()) + [us]:
    if d.get('population') and d.get('land_area'):
        d['density'] = d['population'] / d['land_area']
# job growth & pay for states should be employment-weighted; recompute from QCEW state rows
for st in states:
    t = q10.get((st + '000', '0', '50'))
    if t:
        states[st]['avg_pay'] = num(t['avg_annual_pay']); states[st]['job_growth'] = num(t['oty_annual_avg_emplvl_pct_chg'])
t = q10.get(('US000', '0', '10'))
if t:
    us['avg_pay'] = num(t['avg_annual_pay']); us['job_growth'] = num(t['oty_annual_avg_emplvl_pct_chg'])

# ---- Emit ----
def rnd(v, fmt):
    if v is None:
        return None
    if fmt in ('int', 'usd'):
        return round(v)
    if fmt == 'dec2':
        return round(v, 3)
    return round(v, 2)

topo_ids = {str(g['id']).zfill(5) for g in json.load(open(os.path.join(os.path.dirname(OUT), 'us.topo.json')))['objects']['counties']['geometries']}
fips_list = sorted(f for f in counties if f[:2] in STATE_REGION and f in topo_ids)
fmt = {mm['key']: mm['fmt'] for mm in M}
out = dict(
    generated='2025 County Health Rankings, FEMA NRI (v1.20), BLS QCEW 2023, Census Gazetteer 2023',
    metrics=[{k: v for k, v in mm.items() if k not in ('col', 'scale')} for mm in M],
    regions=REGIONS,
    states={s: dict(abbr=state_names[s][0], name=state_names[s][1], region=STATE_REGION[s],
                    values={k: rnd(v, fmt[k]) for k, v in states[s].items() if k in fmt})
            for s in sorted(states) if s in STATE_REGION},
    us={k: rnd(v, fmt[k]) for k, v in us.items() if k in fmt},
    industries=[n for _, n in INDUSTRIES] + ['Government'],
    hazards=[n for _, n in HAZARDS],
    counties=dict(
        fips=fips_list,
        name=[counties[f]['name'] for f in fips_list],
        lat=[counties[f].get('lat') for f in fips_list],
        lon=[counties[f].get('lon') for f in fips_list],
        riskRating=[counties[f].get('risk_rating') for f in fips_list],
        values={mm['key']: [rnd(counties[f]['vals'].get(mm['key']), mm['fmt']) for f in fips_list] for mm in M},
        industryEmp=[industry_emp.get(f) for f in fips_list],
        hazardLoss=[hazard_loss.get(f) for f in fips_list],
    ),
)
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print('counties', len(fips_list), 'metrics', len(M), 'bytes', os.path.getsize(OUT))
for mm in M:
    vals = out['counties']['values'][mm['key']]
    nn = sum(v is not None for v in vals)
    print(f"{mm['key']:22} n={nn:5} us={out['us'].get(mm['key'])}")
