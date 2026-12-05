# Stock AI 2.0 — milestone summary (Dec 5, 2026)
Paper trading only. Nothing is published: code is on the `staging` branch (not served by Pages); the public site is still the old build until Castellion says yes.

## What is REAL (verified in headless Chrome 390×844, no console errors)
- **Live crypto**: Coinbase Exchange public WebSocket (18 coins), prices tick live; chart on asset sheet = TradingView widget (real-time).
- **Stocks**: 53 US stocks, **delayed**. A GitHub Action (every ~5 min in market hours) fetches Yahoo server-side and publishes `quotes.json` to the `quotes` branch. Weekends/after hours = last close; the app labels it (“Stocks · closed · Fri, Dec 4 close”).
- **Market map**: treemap by sector, colour = % change, tap tile → asset sheet (chart 1D/1W/1M/3M/1Y/All, stats, paper Buy/Sell). Movers strip, Live/Delayed chips, “Updated hh:mm:ss ET” stamp.
- **On-device accounts**: sign up, sign in/out, change password, delete account, clear all data. PBKDF2-SHA256 (150k) salted hashes, in this browser's localStorage only. Per-user paper portfolio ($10,000 simulated cash) drives the Portfolio tab.
- **Privacy**: hide-balances blur, privacy cover in app switcher, JSON data export, clear data, in-app policy + `privacy.html`, no analytics/ads/tracking of ours (TradingView's widget loads from tradingview.com).
- **Stock AI picks**: any pick failing the 2:1 reward-to-risk rule (DPZ, TSCO, COST are 0.25:1) is moved to “Flagged — not tradable”; no top pick is shown. Stale picks (last scan Nov 17) get a warning banner.
- **Android**: `android-release/StockAI-2.0.0-release.apk` (WebView shell, bundled web app, FLAG_SECURE), signed with a LOCAL release key (v2+v3 verified). Key: `android-release/keys/` (back it up; never committed).
- **iOS**: PWA (manifest + icons + service worker) at the Pages URL once approved; plus `ios-capacitor/` — generated Capacitor 6 Xcode project with the web app inside.

## SIMULATED / not real
- Buy/Sell = paper only: no broker, no Robinhood, no real orders. Real-money trading and store publishing are behind a disabled “Pending compliance” flag (`COMPLIANCE` in `account.js`).
- Email verification and password reset: the 6-digit code is shown on screen (“DEMO — nothing was sent”). Accounts exist only on one device; no sync, no recovery if data is cleared.
- Membership page: UI mockup, “DEMO — no real charges”; card fields are never read, stored, logged or sent (verified: fields empty after submit, nothing in localStorage).
- Stock tile sizes use approximate static market-cap tiers; crypto tiles use live 24h volume.

## NOT verified / remaining
- **APK was not run on a device or emulator** (no KVM permission on this box). Verified only: aapt badging, apksigner, contents. First install should be smoke-tested on an Android phone.
- **IPA cannot be built or signed from Linux.** Needs a Mac + Xcode + Apple team; `npm install && npx cap sync ios && npx cap open ios`.
- Quote Action cadence on GitHub is best-effort (cron can lag 5–15 min); ran once successfully (manual dispatch).
- TradingView chart needs internet; offline shows a message. Stock data is delayed, not tick-level.
- Design: Guardian Crest site has **no “diamond tier” section** (checked home + tiers pages); look = its Playfair Display/Source Sans type, navy, gold, silver + diamond-facet accents.
