# Stock AI 2.1 — milestone summary (Dec 5, 2026, ~2:40 AM ET)
Paper trading only. **Not published anywhere.** Code is on GitHub branch `staging` (Pages still serves the old build on `main`). Real money and publishing stay disabled behind the `COMPLIANCE` flag.

## Tests (run on the final code)
- Unit tests (`node --test test/unit.test.js`): **11 / 11 pass**. Covers password hashing, validation, verification codes, buy/sell maths, overspend/oversell, alerts, reorder, search and the 2:1 rule.
- End-to-end in headless Chrome (`test/e2e.js`): **84 / 84 checks pass** (42 at iPhone 15 393×852 and 42 at iPhone SE 375×667). Covers every tab, search, the Bitcoin sheet (TradingView chart, order book, trades, live price), alerts, the stock "closed" label, flagged picks, watchlist reorder, sign-up with a wrong code and a short password, edit profile, passcode lock (on launch, wrong PIN, unlock), paper buy and overspend, portfolio, hide balances, export, privacy policy, card fields never kept, sign out of all sessions, wrong password, sign in, delete account, layout (no overflow, nav not overlapping, labels not cut off) and no app console errors.
- Earlier runs found 6 failures: 5 were bugs in the test script and 1 was an app bug (the TradingView container lost its id, so closing the sheet didn't stop the widget). All are fixed. Passing tests don't mean the app has no flaws (see the limits below).

## New in 2.1
- **Crypto:**
  - A live order book (Coinbase level-2, top 10 each side, spread, refreshed every 2 s).
  - Live recent trades (Coinbase `matches` WebSocket).
  - Price alerts (in-app toast and haptic, plus a system notification where the OS allows it).
  - Search across all 71 assets and watchlist reordering.
- **Accounts:**
  - Edit profile (an email change needs a code).
  - A Security page: change password, sign out of all sessions, passcode app lock that locks on launch and after 60 s in the background.
  - Delete account.
- **Privacy:**
  - `PrivacyInfo.xcprivacy`: no tracking, no data collected; it is added to the Xcode project.
  - Info.plist entries: Face ID usage string, dark style, light status bar, the export-compliance flag.
  - Data export and delete.
- **iOS readiness:**
  - All 18 app icon sizes and a navy splash with the bull mascot.
  - Safe-area handling (`viewport-fit=cover` + `env()` insets).
  - Haptics through Capacitor when present.
  - An offline banner and service-worker cache.
  - A "Share → Add to Home Screen" install prompt in iOS Safari.
- **App Store pack:** `/workspace/stock-ai/appstore/APPSTORE.md` plus 6 screenshots at 6.7″ (1290×2796) and 6 at 5.5″ (1242×2208).
- **Android:** `android-release/StockAI-2.1.0-release.apk` is rebuilt on the same code and signed with the local release key (v2 and v3 signatures verified).

## Real vs simulated
- **Real:**
  - Live crypto prices, order book and trades (Coinbase public).
  - Delayed stock quotes, labelled as delayed or closed.
  - TradingView charts.
  - On-device accounts with PBKDF2-hashed passwords.
  - Passcode lock, alerts, export and delete.
- **Simulated:**
  - All trades (paper).
  - Email verification, reset and email-change codes (shown on screen, nothing is sent).
  - The membership and card page (UI only, card data never read, stored or sent).
  - Accounts exist on one device only, with no sync and no recovery.

## Known limits
- **Not tested on a real device or simulator.** There is no Mac here, and the Android emulator can't run without KVM. Everything was tested in headless Chrome.
- The IPA can't be built or signed on Linux.
- Face ID is passcode-only on the web; the native version needs a biometric plugin.
- Alerts only run while the app is open (no push server). iOS web notifications only work after installing the app (iOS 16.4+).
- Stock quotes depend on GitHub's cron (5–15 min, best effort).
- The order book is a 2-second snapshot, not a tick-by-tick book. Coinbase's trade side is the maker side.
- The TradingView chart needs internet and loads tradingview.com.
- Stock tile sizes are static approximate tiers.
- The membership mock may draw App Review objections; I recommend hiding it for v1.

## Needs Castellion
1. A Mac with Xcode 15+ and CocoaPods, and an Apple Developer account in good standing. Then run `npm install && npx cap sync ios && npx cap open ios`, set the Team, Archive and Validate.
2. A real support URL and his yes to publish `privacy.html` and the app on GitHub Pages.
3. Decisions on the membership mock and the store category and rating.
4. A back-up of the Android release key (`android-release/keys/`).
