# Stock AI API v1

Free, no-key, read-only JSON. CORS is open (`Access-Control-Allow-Origin: *`).

Base URL (preferred, ~5 minute cache):

```
https://raw.githubusercontent.com/imadmax-cyber/stock-ai-ios/quotes/api/v1
```

Fallback (CDN, may cache for hours):

```
https://cdn.jsdelivr.net/gh/imadmax-cyber/stock-ai-ios@quotes/api/v1
```

The existing root file `https://raw.githubusercontent.com/imadmax-cyber/stock-ai-ios/quotes/quotes.json` is unchanged for the current app.

## Endpoints

| Path | What it returns |
| --- | --- |
| `/quotes.json` | Delayed Yahoo stock quotes (`p` price, `pc` prior close, `h`/`l` day range, `v` volume, `t` trade time). `delayed: true`. |
| `/picks.json` | Stock AI picks with the 2:1 reward-to-risk filter already applied. Passing names are in `tradable`; failures are in `flagged` with `reward_to_risk` and `tradable: false`. `stale` is true when the scanner is more than a day old. `top_pick` is the first tradable name, or `null`. |
| `/status.json` | Health snapshot: quote time and count, market session, whether picks are stale, and tradable vs flagged counts. |

All three include `"api": "v1"`. This is read-only market data. It is not a broker, and it is not financial advice.

## Example

```js
const BASE = 'https://raw.githubusercontent.com/imadmax-cyber/stock-ai-ios/quotes/api/v1';

const status = await fetch(BASE + '/status.json?_=' + Date.now(), { cache: 'no-store' })
  .then(r => r.json());

const quotes = await fetch(BASE + '/quotes.json?_=' + Date.now(), { cache: 'no-store' })
  .then(r => r.json());
// quotes.quotes.AAPL.p  → last delayed price

const picks = await fetch(BASE + '/picks.json?_=' + Date.now(), { cache: 'no-store' })
  .then(r => r.json());
if (picks.stale) console.warn(picks.stale_note);
const usable = picks.tradable; // already filtered to 2:1 or better
```

```bash
curl -sI "https://raw.githubusercontent.com/imadmax-cyber/stock-ai-ios/quotes/api/v1/status.json"
curl -s "https://raw.githubusercontent.com/imadmax-cyber/stock-ai-ios/quotes/api/v1/status.json"
```

## Notes

- Stock quotes refresh about every 5 minutes during US market hours, after the quotes GitHub Action on `main` is updated to publish `/api/v1` (see below). Weekends and after hours serve the last close.
- Crypto is not in this API; the app still reads Coinbase directly.
- Picks stay stale until the Stock AI scanner runs again (last scan: 17 Nov 2026).
