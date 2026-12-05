# Tests
- Unit (account + portfolio + alerts + search + R:R logic in core.js): `node --test test/unit.test.js`
- End-to-end, every tab and flow at iPhone 15 (393×852) and iPhone SE (375×667): serve the app (`python3 -m http.server 8765`), then
  `NODE_PATH=/workspace/map-test/node_modules node test/e2e.js http://localhost:8765/` (needs puppeteer-core + Google Chrome; screenshots → /workspace/app-shots/e2e/).
