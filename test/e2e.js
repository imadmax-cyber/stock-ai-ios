/* Stock AI end-to-end test: every tab/flow at iPhone 15 (393x852) and iPhone SE (375x667). Usage: node e2e.js [baseURL] */
const p = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = process.argv[2] || 'http://localhost:8765/', OUT = '/workspace/app-shots/e2e';
const SIZES = [['iphone15', 393, 852], ['iphoneSE', 375, 667]];
const res = [];
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const b = await p.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  for (const [name, w, h] of SIZES) {
    const ctx = await b.createBrowserContext(); const pg = await ctx.newPage();
    await pg.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/tradingview|support-portal|widget-sheriff|telemetry/i.test(m.text())) errs.push(m.text().slice(0, 150)) });
    pg.on('dialog', d => d.accept());
    const ok = (id, cond, info = '') => { res.push({ size: name, id, pass: !!cond, info }); console.log((cond ? 'PASS' : 'FAIL'), name, id, info) };
    const shot = n => pg.screenshot({ path: `${OUT}/${name}-${n}.png` });
    const T = async sel => { await pg.waitForSelector(sel, { timeout: 8000 }); await pg.tap(sel); await sleep(450) };
    const typ = async (sel, v) => { await pg.waitForSelector(sel); await pg.$eval(sel, e => { e.value = '' }); await pg.focus(sel); await pg.type(sel, v) };
    const ev = f => pg.evaluate(f);
    const layout = async scr => { const r = await ev(() => { const t = document.querySelector('#tabs').getBoundingClientRect(); return { ov: document.documentElement.scrollWidth > innerWidth + 1, navIn: t.bottom <= innerHeight + 1, trunc: [...document.querySelectorAll('#tabs span')].some(s => s.scrollWidth > s.clientWidth + 1) } }); ok(`layout:${scr}`, !r.ov && r.navIn && !r.trunc, JSON.stringify(r)) };
    const tab = async t => { await T(`#tabs [data-tab=${t}]`); await sleep(600) };
    try {
      await pg.goto(BASE + '?t=' + Date.now(), { waitUntil: 'networkidle2' }); await sleep(3500);
      ok('map:tiles', await ev(() => document.querySelectorAll('.tile').length) >= 60); ok('map:status', /CRYPTO/i.test(await ev(() => document.querySelector('#mstat').innerText))); await layout('map'); await shot('01-map');
      await T('[data-fil=crypto]'); ok('map:filter-crypto', await ev(() => document.querySelectorAll('.tile').length) === 18); await T('[data-fil=all]');
      await typ('#q', 'bitc'); await sleep(300); ok('search:results', await ev(() => [...document.querySelectorAll('.sr b')].map(x => x.textContent).includes('BTC'))); await shot('02-search');
      await T('.sr[data-asset=BTC]'); await sleep(7000);
      ok('asset:open', await ev(() => document.querySelector('#detail.open .serif')?.textContent) === 'BTC');
      ok('asset:tv-chart', await ev(() => !!document.querySelector('#tvc iframe')));
      ok('asset:depth', await ev(() => document.querySelectorAll('#depth .dr').length) >= 10);
      await sleep(4000); ok('asset:trades', await ev(() => document.querySelectorAll('#trades .tr').length) > 0);
      const p1 = await ev(() => document.querySelector('#ap').textContent); await shot('03-btc'); await sleep(12000); const p2 = await ev(() => document.querySelector('#ap').textContent);
      ok('asset:live-price-updates', /Live/.test(await ev(() => document.querySelector('#asrc').textContent)), `${p1} -> ${p2}`); await shot('04-btc-later');
      await pg.evaluate(() => document.querySelector('#alertbox').scrollIntoView()); await pg.select('#alop', '<'); await typ('#alpx', '999999999'); await T('[data-addalert]');
      await sleep(1600); ok('alert:fires-and-clears', await ev(() => !(JSON.parse(localStorage.getItem('sai.alerts')) || []).length && /🔔/.test(document.querySelector('#toast').textContent)));
      await pg.select('#alop', '>'); await typ('#alpx', '999999999'); await T('[data-addalert]'); ok('alert:listed', await ev(() => document.querySelectorAll('[data-delalert]').length) === 1); await shot('05-alert'); await T('[data-delalert]');
      await T('[data-act=close]'); await sleep(700); await T('.tile[data-asset=AAPL]'); await sleep(2500);
      ok('asset:stock-honest-label', /closed|Delayed/i.test(await ev(() => document.querySelector('#asrc').textContent)), await ev(() => document.querySelector('#asrc').textContent)); await shot('06-aapl'); await T('[data-act=close]');
      await tab('home'); ok('today:flagged-rr', await ev(() => /flagged/i.test(document.body.innerText) && !document.querySelector('.hero'))); ok('today:stale-banner', await ev(() => /Stale picks/.test(document.body.innerText))); await layout('today'); await shot('07-today');
      await tab('watch'); const before = await ev(() => [...document.querySelectorAll('#view .item .t')].map(x => x.textContent)); await T('[data-wedit]'); await T('[data-mvw="1"]');
      const after = await ev(() => [...document.querySelectorAll('#view .item .t')].map(x => x.textContent)); ok('watch:reorder', before[0] === after[1] && before[1] === after[0], `${before.slice(0, 2)} -> ${after.slice(0, 2)}`); await shot('08-watch-edit'); await T('[data-wedit]'); await layout('watch');
      await tab('port'); ok('portfolio:guest-prompt', await ev(() => !!document.querySelector('[data-goprof]'))); await layout('portfolio');
      await tab('prof'); await shot('09-auth'); await T('[data-authmode=up]'); await typ('#aname', 'Castellion'); await typ('#aemail', 'qa@example.com'); await typ('#apw', 'short'); await T('[data-auth=signup]'); await sleep(500);
      ok('auth:rejects-short-password', /8\+/.test(await ev(() => document.querySelector('.err').textContent)));
      await typ('#aemail', 'qa@example.com'); await typ('#apw', 'correct horse 1'); await T('[data-auth=signup]'); await sleep(1500);
      await typ('#acode', '000000'); await T('[data-auth=finish]'); ok('auth:wrong-code', /Wrong code/.test(await ev(() => document.body.innerText)));
      const code = await ev(() => document.querySelector('.demo b').textContent); await typ('#acode', code); await T('[data-auth=finish]'); await sleep(800);
      ok('auth:verified-profile', await ev(() => /Email verified/.test(document.body.innerText))); await layout('profile'); await shot('10-profile');
      const hashed = await ev(() => { const u = JSON.parse(localStorage.getItem('sai.users'))['qa@example.com']; return u.hash && !JSON.stringify(u).includes('correct horse') }); ok('auth:password-hashed-not-stored', hashed);
      await T('[data-sheet=edit]'); await typ('#ename', 'Castellion QA'); await T('#ego'); ok('profile:edit-name', await ev(() => /Castellion QA/.test(document.body.innerText)));
      await T('[data-sheet=security]'); await shot('11-security'); await typ('#pin1', '2468'); await typ('#pin2', '2468'); await T('#lon'); ok('lock:enabled', await ev(() => !!localStorage.getItem('sai.lock')));
      await pg.reload({ waitUntil: 'networkidle2' }); await sleep(2500); ok('lock:shows-on-launch', await ev(() => !!document.querySelector('#lock'))); await shot('12-lock');
      for (const k of '1111') await T(`[data-pin="${k}"]`); await sleep(600); ok('lock:wrong-pin', await ev(() => /Wrong passcode/.test(document.querySelector('#lock')?.innerText || '')));
      for (const k of '2468') await T(`[data-pin="${k}"]`); await sleep(800); ok('lock:unlocks', await ev(() => !document.querySelector('#lock')));
      await tab('map'); await T('.tile[data-asset=ETH]'); await sleep(3000); await pg.evaluate(() => document.querySelector('[data-trade=buy]').scrollIntoView()); await T('[data-trade=buy]'); await typ('#tamt', '20000'); await T('#tgo'); ok('trade:rejects-overspend', /Not enough/.test(await ev(() => document.querySelector('#terr').textContent)));
      await typ('#tamt', '2500'); await shot('13-trade'); await T('#tgo'); await sleep(500); ok('trade:buy-fills', await ev(() => /You hold/.test(document.querySelector('#atrade').innerText)));
      await T('[data-act=close]'); await sleep(600); await tab('port'); ok('portfolio:holding', await ev(() => /ETH/.test(document.querySelector('#pfbox')?.innerText || ''))); await shot('14-portfolio');
      await tab('prof'); await pg.evaluate(() => document.querySelector('[data-pref=hide]').scrollIntoView()); await T('[data-pref=hide]'); ok('privacy:hide-balances', await ev(() => document.body.classList.contains('hidebal'))); await T('[data-pref=hide]');
      await T('[data-act2=export]'); ok('privacy:export', /Exported/.test(await ev(() => document.querySelector('#toast').textContent)));
      await T('[data-sheet=policy]'); ok('privacy:policy', /Privacy policy/.test(await ev(() => document.querySelector('#sheet').innerText))); await T('.sh-x');
      await T('[data-sheet=member]'); await shot('15-membership'); await pg.evaluate(() => { const i = document.querySelectorAll('#cardform input'); i[0].value = '4242424242424242'; i[3].value = '123' }); await T('#cardform button[type=submit]');
      ok('membership:card-never-kept', await ev(() => [...document.querySelectorAll('#cardform input')].every(i => !i.value) && !JSON.stringify(localStorage).includes('4242') && /Nothing was charged/.test(document.body.innerText))); await T('.sh-x');
      await T('[data-sheet=security]'); await T('#sall'); ok('security:sign-out-all', await ev(() => !!document.querySelector('[data-auth=signin]')));
      await typ('#aemail', 'qa@example.com'); await typ('#apw', 'wrong password'); await T('[data-auth=signin]'); await sleep(500); ok('auth:wrong-password', /Wrong email or password/.test(await ev(() => document.body.innerText)));
      await typ('#aemail', 'qa@example.com'); await typ('#apw', 'correct horse 1'); await T('[data-auth=signin]'); await sleep(800); ok('auth:sign-in', await ev(() => /Castellion QA/.test(document.body.innerText)));
      await T('[data-sheet=delacct]'); await typ('#dpw', 'correct horse 1'); await T('#dgo'); await sleep(2500); ok('account:deleted', await ev(() => !JSON.parse(localStorage.getItem('sai.users') || '{}')['qa@example.com']));
      await sleep(1500); if (await ev(() => !!document.querySelector('#lock'))) { for (const k of '2468') await T(`[data-pin="${k}"]`) }
      await ev(() => localStorage.clear());
    } catch (e) { ok('runner:exception', false, e.message.slice(0, 200)) }
    ok('console:no-app-errors', errs.length === 0, errs.join(' | ').slice(0, 400));
    await ctx.close();
  }
  await b.close();
  const pass = res.filter(r => r.pass).length; console.log(`\nRESULT ${pass}/${res.length} passed, ${res.length - pass} failed`); require('fs').writeFileSync(OUT + '/results.json', JSON.stringify(res, null, 1));
})();
