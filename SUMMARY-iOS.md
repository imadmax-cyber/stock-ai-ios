# Stock AI for iPhone — one-page summary

**What it is:** a full-screen installable iPhone app (PWA, Capacitor-ready) in the Guardian look: royal navy and champagne gold (deep midnight-blue grounds, silver-white type, soft gold accent), serif headings, a drawn crest, glass cards, animated entrances and pull-to-refresh. All colours live in `theme.css`.

**Screens:** Today (market trend banner from the equal-weight index vs its 50-day average, top-pick hero with sparkline, win-rate ring, picks list with sparklines, open trades) · Pick detail (live price with pulse and flash, interactive Line/Candles chart with volume, 1W/1M/3M/1Y/All with animated range changes, inertia pan, pinch zoom, double-tap to reset, long-press magnified crosshair, two-finger % measure, live last-price line, stop/target/entry lines, score-breakdown bar) · Watchlist (sparklines, star to add or remove, saved on the phone) · Portfolio (paper-trade equity curve, backtest curve, win ring, open and closed trades) · About.

**Data:** `data/snapshot.json` from `./refresh_data.sh` (picks, metrics, trades, 5-year daily bars for 11 tickers). Live prices come from a key-less feed in the phone's browser during market hours, with automatic fallback to the snapshot.

**Install:** host over HTTPS → open in Safari → Share → Add to Home Screen. Native: README.md "Native iOS" (needs a Mac).

**What's left / honest gaps**
- Hosting was approved, but this box could not publish it: `gh` is not logged in, and the GitHub connector can only read existing repos (it cannot create `stock-ai-ios`). The account `imadmax-cyber` currently has 0 repos. The app is ready to push from `/workspace/stock-ai/ios-app` (paths already use `/stock-ai-ios/` for Pages).
- The Stock AI data is from Nov 17: the loop's last export. The app shows a stale-data notice. Run `./refresh_data.sh` after the loop is restarted.
- Live quotes are untested against the real feed (the box has no browser route to it); tested with a mock. If iOS Safari blocks it, add a small proxy.
- Only 11 tickers have chart history; a new pick appears with price but no chart until the next refresh.
- Paper results are 2 trades, so the 100% win ring is a tiny sample (labelled in the app). The backtest curve is illustrative (3% sizing).
- Colours are my luxury guess; edit `theme.css` once the real site is seen. Not tested on a physical iPhone.
