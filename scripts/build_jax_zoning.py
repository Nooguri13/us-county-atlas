"""Parcels, just value and acres by zoning district and future land use category for Duval County,
from the City of Jacksonville JaxGIS parcel layer (server-side statistics only)."""
import json, os, urllib.parse, urllib.request
P = 'https://maps.coj.net/coj/rest/services/CityBiz/Parcels/MapServer/0/query'
OUT = os.path.join(os.path.dirname(__file__), '..', 'web', 'public', 'data', 'jax_zoning.json')
ST = [{'statisticType': 'count', 'onStatisticField': 'OBJECTID', 'outStatisticFieldName': 'n'},
      {'statisticType': 'sum', 'onStatisticField': 'TOT_LND_VA + TOT_IMPR_V', 'outStatisticFieldName': 'v'},
      {'statisticType': 'sum', 'onStatisticField': 'ACRES', 'outStatisticFieldName': 'a'}]
def stats(field):
    q = urllib.parse.urlencode({'where': '1=1', 'outStatistics': json.dumps(ST), 'groupByFieldsForStatistics': field, 'f': 'json'})
    d = json.load(urllib.request.urlopen(P + '?' + q, timeout=180))
    return sorted(({'code': (a[field] or '').strip() or 'None', 'n': a['n'], 'v': round(a['v'] or 0), 'a': round(a['a'] or 0)} for a in (f['attributes'] for f in d['features'])), key=lambda x: -x['n'])
out = {'zoning': stats('ZON_LABEL'), 'landuse': stats('LND_LABEL')}
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print({k: len(v) for k, v in out.items()})
