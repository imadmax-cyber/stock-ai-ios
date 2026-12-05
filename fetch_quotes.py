#!/usr/bin/env python3
"""Server-side stock quote fetch (browsers can't call Yahoo directly: no CORS). Writes quotes.json.
Run by .github/workflows/quotes.yml every ~5 min in market hours and published to the `quotes` branch."""
import json, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
U = json.load(open('data/universe.json')); SYMS = [s['s'] for s in U['stocks']]
def get(sym):
    for host in ('query1', 'query2'):
        try:
            r = urllib.request.Request(f'https://{host}.finance.yahoo.com/v8/finance/chart/{sym}?interval=1d&range=5d', headers={'User-Agent': 'Mozilla/5.0'})
            d = json.load(urllib.request.urlopen(r, timeout=15))['chart']['result'][0]
            m = d['meta']; cl = [c for c in d['indicators']['quote'][0]['close'] if c is not None]
            p = m['regularMarketPrice']; pc = cl[-2] if len(cl) >= 2 else m.get('chartPreviousClose')
            return sym, {'p': round(p, 4), 'pc': round(pc, 4), 'h': m.get('regularMarketDayHigh') and round(m['regularMarketDayHigh'], 2), 'l': m.get('regularMarketDayLow') and round(m['regularMarketDayLow'], 2), 'v': m.get('regularMarketVolume'), 't': m['regularMarketTime']}
        except Exception as e:
            err = e
    print('fail', sym, err, file=sys.stderr); return sym, None
with ThreadPoolExecutor(8) as ex: res = dict(ex.map(get, SYMS))
q = {k: v for k, v in res.items() if v}
if len(q) < len(SYMS) // 2: sys.exit('too few quotes: %d' % len(q))
json.dump({'updated': int(time.time()), 'source': 'Yahoo Finance (server-side, delayed)', 'quotes': q}, open('quotes.json', 'w'), separators=(',', ':'))
print('ok', len(q), 'of', len(SYMS))
