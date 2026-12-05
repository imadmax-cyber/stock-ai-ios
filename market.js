/* Stock AI — live market map + asset sheet. Paper trading only. Not financial advice.
   LIVE:    crypto  -> Coinbase Exchange public WebSocket (wss://ws-feed.exchange.coinbase.com) + REST /stats (CORS-open, no key)
   DELAYED: stocks  -> quotes.json written every ~5 min in US market hours by a GitHub Action (server-side Yahoo fetch) and
            published to the `quotes` branch (raw.githubusercontent.com, CORS-open). Weekends/after hours = last close.
   CHARTS:  TradingView free Advanced Chart widget (real-time crypto, delayed stocks). */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const QUOTES_URL = 'https://raw.githubusercontent.com/imadmax-cyber/stock-ai-ios/quotes/quotes.json';
const CB = 'https://api.exchange.coinbase.com', WS = 'wss://ws-feed.exchange.coinbase.com';
const M = { uni: null, stocks: {}, qUpdated: 0, crypto: {}, ws: null, wsOK: false, lastTick: 0, filter: 'all', info: {}, tf: '1D', style: '3' };
const A = () => window.SAIapp;
const ET = { timeZone: 'America/New_York' };
const hms = ms => new Date(ms).toLocaleTimeString('en-US', { ...ET, hour12: false });
const fmtP = p => p == null ? '—' : p >= 1000 ? p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : p >= 1 ? p.toFixed(2) : p >= .01 ? p.toFixed(4) : p.toPrecision(3);
const usd = p => p == null ? '—' : '$' + fmtP(p);
const pct = n => n == null ? '—' : (n > 0 ? '+' : '') + n.toFixed(2) + '%';
const cls = n => n > 0 ? 'up' : n < 0 ? 'down' : 'mut';
const big = n => n == null ? '—' : n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : '$' + Math.round(n).toLocaleString();

/* ---------- asset model ---------- */
const isCrypto = s => !!M.cmap?.[s];
function asset(sym) {
  if (isCrypto(sym)) { const u = M.cmap[sym], c = M.crypto[sym] || {}; return { sym, name: u.n, kind: 'crypto', sector: 'Crypto', p: c.p, chg: c.o ? (c.p / c.o - 1) * 100 : null, prev: c.o, hi: c.hi, lo: c.lo, vol: c.v && c.p ? c.v * c.p : null, tv: 'COINBASE:' + sym + 'USD' } }
  const u = M.smap?.[sym]; if (!u) return null; const q = M.stocks[sym] || {};
  return { sym, name: u.n, kind: 'stock', sector: u.sec, p: q.p, chg: q.p && q.pc ? (q.p / q.pc - 1) * 100 : null, prev: q.pc, hi: q.h, lo: q.l, vol: q.v, tv: (u.x === 'Q' ? 'NASDAQ:' : 'NYSE:') + sym, t: q.t }
}
const allAssets = () => [...M.uni.stocks.map(s => asset(s.s)), ...M.uni.crypto.map(c => asset(c.s))];
function weight(a) { // sqrt-damped so mega-caps don't swallow the screen
  if (a.kind === 'crypto') return Math.sqrt(Math.max(.3, (a.vol || 2e8) / 1e9) * 25);
  return Math.sqrt(M.smap[a.sym].w);
}

/* ---------- market clock / labels ---------- */
function usOpen() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { ...ET, weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date()).map(x => [x.type, x.value]));
  if (p.weekday === 'Sat' || p.weekday === 'Sun') return false;
  const m = (+p.hour % 24) * 60 + +p.minute; return m >= 570 && m < 960;
}
const stockT = () => Math.max(0, ...Object.values(M.stocks).map(q => q.t || 0)) * 1000;
const dayLbl = ms => new Date(ms).toLocaleDateString('en-US', { ...ET, weekday: 'short', month: 'short', day: 'numeric' });
function stockStatus() {
  if (!M.qUpdated) return ['off', 'Stocks · loading…'];
  const t = stockT();
  return usOpen() ? ['delay', 'Stocks · delayed ~5–15 min'] : ['closed', 'Stocks · closed · ' + dayLbl(t) + ' close'];
}
function cryptoStatus() { return M.wsOK && Date.now() - M.lastTick < 30000 ? ['live', 'Crypto · live'] : Object.keys(M.crypto).length ? ['delay', 'Crypto · reconnecting'] : ['off', 'Crypto · connecting…'] }

/* ---------- feeds ---------- */
async function loadStocks() {
  try {
    const r = await fetch(QUOTES_URL + '?_=' + Math.floor(Date.now() / 60000), { cache: 'no-store' }); const j = await r.json();
    M.stocks = j.quotes; M.qUpdated = j.updated * 1000; M.qSource = j.source; syncApp(); return true;
  } catch { return false }
}
async function loadCryptoREST() { // initial snapshot + fallback poll when the socket is down (batched: Coinbase public limit ~10 req/s)
  const one = async c => { try { const j = await (await fetch(`${CB}/products/${c.id}/stats`)).json(); if (j.last == null) return; const o = M.crypto[c.s] = M.crypto[c.s] || {};
      o.p = +j.last; o.o = +j.open; o.hi = +j.high; o.lo = +j.low; o.v = +j.volume; M.lastRest = Date.now() } catch {} };
  for (let i = 0; i < M.uni.crypto.length; i += 6) { await Promise.all(M.uni.crypto.slice(i, i + 6).map(one)); await new Promise(r => setTimeout(r, 700)) }
}
function openWS() {
  try { M.ws?.close() } catch {}
  const ws = M.ws = new WebSocket(WS);
  ws.onopen = () => ws.send(JSON.stringify({ type: 'subscribe', channels: [{ name: 'ticker', product_ids: M.uni.crypto.map(c => c.id) }] }));
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data) } catch { return }
    if ((m.type === 'match' || m.type === 'last_match') && M.depthSym && m.product_id === M.depthSym + '-USD') { M.trades.unshift({ p: +m.price, s: +m.size, side: m.side, t: Date.parse(m.time) }); M.trades.length = Math.min(M.trades.length, 14); return }
    if (m.type !== 'ticker' || !m.price) return;
    const s = m.product_id.replace('-USD', ''), o = M.crypto[s] = M.crypto[s] || {};
    o.p = +m.price; if (m.open_24h) o.o = +m.open_24h; if (m.high_24h) o.hi = +m.high_24h; if (m.low_24h) o.lo = +m.low_24h; if (m.volume_24h) o.v = +m.volume_24h;
    M.wsOK = true; M.lastTick = Date.now(); };
  ws.onclose = ws.onerror = () => { if (M.ws !== ws) return; M.wsOK = false; clearTimeout(M.wsRetry); M.wsRetry = setTimeout(openWS, 4000) };
}
function syncApp() { const S = A()?.S; if (!S) return; for (const [t, q] of Object.entries(M.stocks)) S.live[t] = { price: q.p, prev: q.pc, t: q.t * 1000 }; S.liveOK = !!M.qUpdated }

/* ---------- treemap ---------- */
function squarify(items, x, y, w, h) { // items: [{v}] sorted desc; returns rects
  const out = [], tot = items.reduce((a, i) => a + i.v, 0); if (!tot || w <= 0 || h <= 0) return out;
  const sc = w * h / tot; let rest = items.map(i => ({ it: i, a: i.v * sc }));
  while (rest.length) {
    const side = Math.min(w, h), row = []; let sum = 0, worst = Infinity;
    const wst = (r, s) => { const mx = Math.max(...r.map(z => z.a)), mn = Math.min(...r.map(z => z.a)); return Math.max(side * side * mx / (s * s), s * s / (side * side * mn)) };
    while (rest.length) { const t = rest[0], nr = [...row, t], ns = sum + t.a, nw = wst(nr, ns); if (row.length && nw > worst) break; row.push(t); sum = ns; worst = nw; rest.shift() }
    const th = sum / side;
    if (w >= h) { let yy = y; row.forEach(r => { const hh = r.a / th; out.push({ it: r.it, x, y: yy, w: th, h: hh }); yy += hh }); x += th; w -= th }
    else { let xx = x; row.forEach(r => { const ww = r.a / th; out.push({ it: r.it, x: xx, y, w: ww, h: th }); xx += ww }); y += th; h -= th }
  }
  return out;
}
const NEUTRAL = [30, 52, 112], UPC = [26, 170, 108], DNC = [205, 64, 58];
function tint(c, kind) {
  if (c == null) return 'rgb(30,52,112)';
  const t = Math.max(-1, Math.min(1, c / (kind === 'crypto' ? 6 : 3))), a = Math.pow(Math.abs(t), .75), T = t >= 0 ? UPC : DNC;
  return `rgb(${NEUTRAL.map((n, i) => Math.round(n + (T[i] - n) * a)).join(',')})`;
}
function layoutMap(host) {
  const W = host.clientWidth, H = host.clientHeight, groups = {};
  allAssets().filter(a => M.filter === 'all' || (M.filter === 'crypto') === (a.kind === 'crypto')).forEach(a => (groups[a.sector] = groups[a.sector] || []).push(a));
  const G = Object.entries(groups).map(([name, arr]) => ({ name, arr: arr.sort((a, b) => weight(b) - weight(a)), v: arr.reduce((s, a) => s + weight(a), 0) })).sort((a, b) => b.v - a.v);
  const stockSum = G.filter(g => g.name !== 'Crypto').reduce((a, g) => a + g.v, 0), cg = G.find(g => g.name === 'Crypto');
  if (cg && stockSum) { cg.k = .17 * stockSum / .83 / cg.v; cg.v *= cg.k } else if (cg) cg.k = 1; // crypto always gets a readable share
  let html = '';
  squarify(G.map(g => ({ ...g })), 0, 0, W, H).forEach(r => {
    const g = r.it, lab = r.h > 40 && r.w > 60 ? 15 : 0, inner = squarify(g.arr.map(a => ({ a, v: weight(a) * (g.k || 1) })), r.x + 1.5, r.y + 1.5 + lab, r.w - 3, r.h - 3 - lab);
    html += `<div class="grp" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></div>`;
    if (lab) html += `<div class="gl" style="left:${r.x + 5}px;top:${r.y + 2}px;max-width:${r.w - 8}px">${g.name}</div>`;
    inner.forEach(t => { const a = t.it.a, w = t.w - 2, h = t.h - 2, showS = w > 30 && h > 22, showP = w > 40 && h > 38;
      html += `<button class="tile" data-asset="${a.sym}" style="left:${t.x + 1}px;top:${t.y + 1}px;width:${w}px;height:${h}px;background:${tint(a.chg, a.kind)};font-size:${Math.max(9, Math.min(17, Math.sqrt(w * h) / 4.2))}px">${showS ? `<b>${a.sym}</b>` : ''}${showP ? `<i data-tp="${a.sym}">${pct(a.chg)}</i>` : ''}</button>`; });
  });
  host.innerHTML = html;
}
function paintMap() {
  $$('.tile').forEach(el => { const a = asset(el.dataset.asset); if (!a) return; const bg = tint(a.chg, a.kind); if (el.style.background !== bg) el.style.background = bg; const i = $('i', el); if (i) i.textContent = pct(a.chg) });
}
function moversHTML() {
  const A_ = allAssets().filter(a => a.chg != null && (M.filter === 'all' || (M.filter === 'crypto') === (a.kind === 'crypto'))).sort((a, b) => b.chg - a.chg);
  const chip = a => `<button class="mv" data-asset="${a.sym}"><b>${a.sym}</b><span class="${cls(a.chg)}" data-tp="${a.sym}">${pct(a.chg)}</span></button>`;
  return A_.slice(0, 5).map(chip).join('') + '<i class="sep"></i>' + A_.slice(-5).reverse().map(chip).join('');
}
function statusHTML() {
  const c = cryptoStatus(), s = stockStatus(), st = M.wsOK ? M.lastTick : M.qUpdated;
  return `<span class="pill ${c[0]}"><i class="dot"></i>${c[1]}</span><span class="pill ${s[0]}"><i class="dot"></i>${s[1]}</span><span class="stamp">Updated ${st ? hms(Math.max(M.lastTick, M.lastRest || 0, M.qUpdated)) : '—'} ET</span>`;
}
function mapView() {
  const gl = allAssets().filter(a => a.chg != null);
  return `<div class="search"><input class="in" id="q" type="search" placeholder="Search ${allAssets().length} stocks &amp; crypto" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Search assets"><div id="sres" class="sres"></div></div><div class="mapstatus" id="mstat">${statusHTML()}</div>
  <div class="seg" id="mfil">${['all', 'stocks', 'crypto'].map(k => `<button data-fil="${k}" class="${M.filter === k ? 'on' : ''}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
  <div class="movers" id="mov"><span class="mvl">Movers</span>${moversHTML()}</div>
  <div id="tm" class="treemap"></div>
  <div class="legend"><span>−3%</span><i></i><span>+3%</span><em>Colour = % change (stocks: day · crypto: 24h) · size = ${M.filter === 'crypto' ? 'live 24h volume' : 'approx. market-cap tier'}</em></div>
  <div class="note">Crypto: Coinbase public WebSocket — truly live ticks. Stocks: ${esc(M.qSource || 'quote feed')}, refreshed every ~5 min while the US market is open — delayed, and on weekends it is Friday's close. Paper trading only. Not financial advice.</div>`;
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function sizeMap() {
  const tm = $('#tm'), v = $('#view'); if (!tm) return;
  const top = tm.getBoundingClientRect().top - v.getBoundingClientRect().top + v.scrollTop;
  tm.style.height = Math.max(380, v.clientHeight - (top - v.scrollTop) - 24) + 'px'; layoutMap(tm);
}

/* ---------- watchlist ---------- */
function rowHTML(a, i = 0, sub) {
  const S = A().S; return `<div class="card item press rise" style="--i:${i}" data-open="${a.sym}"><div class="l"><div class="t">${a.sym}</div><div class="s">${esc(sub ?? a.name)}</div></div><div class="r"><b data-ap="${a.sym}">${usd(a.p)}</b><span data-ac="${a.sym}" class="${cls(a.chg)}">${pct(a.chg)}</span></div>${A().item ? `<button class="star ${A().watchSet().has(a.sym) ? 'on' : ''}" data-star="${a.sym}" aria-label="Watch ${a.sym}">${A().watchSet().has(a.sym) ? '★' : '☆'}</button>` : ''}</div>`;
}
function watchView() {
  const w = [...A().watchSet()].map(asset).filter(Boolean), rest = allAssets().filter(a => !A().watchSet().has(a.sym));
  return `<h2>Watchlist <button class="btn link sm" data-wedit style="margin:0;padding:0">${M.wedit ? 'Done' : 'Reorder'}</button></h2>` + (w.map((a, i) => M.wedit ? `<div class="card item"><div class="l"><div class="t">${a.sym}</div><div class="s">${esc(a.name)}</div></div><button class="btn ghost sm" data-mvw="-1" data-sym="${a.sym}" ${i ? '' : 'disabled'} aria-label="Move up">▲</button><button class="btn ghost sm" data-mvw="1" data-sym="${a.sym}" ${i < w.length - 1 ? '' : 'disabled'} aria-label="Move down">▼</button></div>` : rowHTML(a, i)).join('') || '<div class="note">Nothing here yet — add an asset below.</div>') +
    (rest.length ? `<h2>Add</h2><div class="card" style="display:flex;flex-wrap:wrap;gap:8px">${rest.map(a => `<button class="chip press" data-star="${a.sym}">＋ ${a.sym}</button>`).join('')}</div>` : '') + `<div class="disc">Paper trading only. This is not financial advice.</div>`;
}

/* ---------- asset sheet (TradingView chart) ---------- */
const TFS = { '1D': ['1D', null], '1W': ['5D', '30'], '1M': ['1M', '60'], '3M': ['3M', 'D'], '1Y': ['12M', 'D'], 'All': ['ALL', 'W'] };
function loadTV() { return M.tvP || (M.tvP = new Promise((res, rej) => { if (window.TradingView) return res(); const s = document.createElement('script'); s.src = 'https://s3.tradingview.com/tv.js'; s.onload = res; s.onerror = () => { M.tvP = null; rej() }; document.head.appendChild(s); setTimeout(() => rej(), 12000) })) }
async function drawTV(a) {
  const host = $('#tvc'); if (!host) return; host.innerHTML = '<div class="tvwait">Loading TradingView chart…</div>';
  try { await loadTV() } catch { host.innerHTML = '<div class="tvwait">Chart needs an internet connection (TradingView). Prices above still update.</div>'; return }
  if (M.cur !== a.sym) return; const [range, iv] = TFS[M.tf], id = 'tv_' + Date.now(); host.innerHTML = `<div id="${id}" style="position:absolute;inset:0"></div>`;
  const bg = '#0D1F4A';
  new TradingView.widget({ container_id: id, autosize: true, symbol: a.tv, interval: iv || (a.kind === 'crypto' ? '1' : '5'), range, timezone: 'America/New_York', theme: 'dark', style: M.style, locale: 'en',
    toolbar_bg: bg, backgroundColor: bg, gridColor: 'rgba(192,192,192,.08)', hide_top_toolbar: true, hide_side_toolbar: true, hide_legend: false, allow_symbol_change: false, save_image: false, withdateranges: false, details: false, calendar: false,
    overrides: { 'paneProperties.background': bg, 'paneProperties.backgroundType': 'solid', 'paneProperties.vertGridProperties.color': 'rgba(192,192,192,.07)', 'paneProperties.horzGridProperties.color': 'rgba(192,192,192,.07)',
      'scalesProperties.textColor': '#9aabd0', 'scalesProperties.lineColor': 'rgba(192,192,192,.2)', 'mainSeriesProperties.areaStyle.color1': 'rgba(239,225,180,.38)', 'mainSeriesProperties.areaStyle.color2': 'rgba(13,31,74,0)', 'mainSeriesProperties.areaStyle.linecolor': '#efe1b4', 'mainSeriesProperties.areaStyle.linewidth': 2,
      'mainSeriesProperties.candleStyle.upColor': '#4fd18b', 'mainSeriesProperties.candleStyle.downColor': '#ef6a5e', 'mainSeriesProperties.candleStyle.borderUpColor': '#4fd18b', 'mainSeriesProperties.candleStyle.borderDownColor': '#ef6a5e', 'mainSeriesProperties.candleStyle.wickUpColor': '#4fd18b', 'mainSeriesProperties.candleStyle.wickDownColor': '#ef6a5e' } });
}
function priceLine(a) {
  if (a.kind === 'crypto') { const [c, t] = cryptoStatus(); return c === 'live' ? `Live · Coinbase WebSocket · ${hms(M.lastTick)} ET` : 'Reconnecting to Coinbase feed…' }
  if (!M.qUpdated) return 'Loading quote…';
  return usOpen() ? `Delayed ~5–15 min · quote as of ${hms(M.qUpdated)} ET` : `Market closed · showing ${dayLbl((a.t || 0) * 1000)} close (not live)`;
}
function statsHTML(a) {
  const r = (k, v) => `<tr><td class="mut">${k}</td><td>${v}</td></tr>`;
  return a.kind === 'crypto' ? r('24h open', usd(a.prev)) + r('24h high', usd(a.hi)) + r('24h low', usd(a.lo)) + r('24h volume', big(a.vol)) + r('Feed', 'Coinbase Exchange')
    : r('Prev close', usd(a.prev)) + r('Day high', usd(a.hi)) + r('Day low', usd(a.lo)) + r('Volume', a.vol ? Math.round(a.vol).toLocaleString() : '—') + r('Sector', esc(a.sector));
}
const rr = p => { const e = p.entry ?? p.price; return (p.target - e) / (e - p.stop) };
function openAsset(sym) {
  const a = asset(sym), ap = A(); if (!a) return ap.openDetail(sym);
  M.cur = sym; ap.S.detailT = sym; const d = $('#detail'), p = ap.pickOf(sym), o = ap.openOf(sym), lv = p || o;
  d.innerHTML = `<button class="back" data-act="close">‹ Back</button>
  <div class="row rise"><div><div class="serif" style="font-size:40px;font-weight:600;line-height:1">${sym}</div><div class="mut" style="font-size:12.5px;margin-top:4px">${esc(a.name)} · ${a.kind === 'crypto' ? 'Crypto' : esc(a.sector)}${p ? ' · <span class="gold-t">Stock AI pick ' + p.score.toFixed(2) + '</span>' : ''}</div></div>
   <button class="star ${ap.watchSet().has(sym) ? 'on' : ''}" data-star="${sym}">${ap.watchSet().has(sym) ? '★' : '☆'}</button></div>
  <div class="rise" style="--i:1;margin:12px 0 4px"><b id="ap" style="font:600 32px var(--font-ui)">${usd(a.p)}</b> <span id="ac" class="${cls(a.chg)}" style="font-size:16px;font-weight:600;margin-left:6px">${pct(a.chg)}</span> <small class="mut">${a.kind === 'crypto' ? '24h' : 'day'}</small><div class="mut" style="font-size:11.5px;margin-top:2px" id="asrc">${priceLine(a)}</div></div>
  <div class="card rise" style="--i:2;padding:10px 10px 8px"><div class="seg"><button data-sty="3" class="${M.style === '3' ? 'on' : ''}">Line</button><button data-sty="1" class="${M.style === '1' ? 'on' : ''}">Candles</button></div>
   <div id="tvc" class="tvbox"></div><div class="tf">${Object.keys(TFS).map(k => `<button data-atf="${k}" class="${k === M.tf ? 'on' : ''}">${k}</button>`).join('')}</div>
   <div class="note" style="margin:6px 2px 0">Chart: TradingView · ${a.kind === 'crypto' ? 'real-time Coinbase data' : 'delayed US stock data'}</div></div>
  <div id="atrade">${window.SAI.tradeCard ? SAI.tradeCard(sym) : ''}</div>
  ${lv && rr(lv) < 2 ? `<div class="stale rise" style="--i:3">⚑ Flagged: reward-to-risk is ${rr(lv).toFixed(2)} : 1 — below the 2 : 1 rule. Not a tradable Stock AI pick.</div>` : ''}${lv ? `<div class="lv rise" style="--i:3"><div><small>Stop</small><b class="down">${usd(lv.stop)}</b></div><div><small>Target</small><b class="up">${usd(lv.target)}</b></div><div><small>${o ? 'Entry' : 'R : R'}</small><b>${o ? usd(o.entry) : ((lv.target - lv.price) / (lv.price - lv.stop)).toFixed(2)}</b></div></div>` : ''}
  ${a.kind === 'crypto' ? `<h2>Order book <small>live depth · Coinbase</small></h2><div class="card rise" style="--i:4" id="depth"><div class="note">Loading order book…</div></div><h2>Recent trades <small>live · WebSocket</small></h2><div class="card rise" style="--i:4"><div class="tr th"><span>Price</span><span>Size</span><span>Time</span></div><div id="trades"></div><div class="note" style="margin:6px 2px 0">Green = buyer-initiated, red = seller-initiated (Coinbase reports the maker side).</div></div>` : ''}
  <h2>Price alert</h2><div class="card rise" style="--i:4" id="alertbox">${alertHTML(sym)}</div>
  <div class="card rise" style="--i:4"><table class="tbl" id="astats">${statsHTML(a)}</table></div>
  <div class="disc">Paper trading only. This is not financial advice.</div>`;
  d.classList.add('open'); d.setAttribute('aria-hidden', 'false'); d.scrollTop = 0; ap.tap();
  d.onclick = e => { const f = e.target.closest('[data-atf]'), s = e.target.closest('[data-sty]');
    if (f) { M.tf = f.dataset.atf; $$('[data-atf]', d).forEach(b => b.classList.toggle('on', b === f)); drawTV(a) }
    if (s) { M.style = s.dataset.sty; $$('[data-sty]', d).forEach(b => b.classList.toggle('on', b === s)); drawTV(a) } };
  requestAnimationFrame(() => drawTV(a)); if (a.kind === 'crypto') startDepth(sym); else stopDepth();
}
/* ---------- order book + recent trades (crypto) ---------- */
function wsSend(o) { try { if (M.ws?.readyState === 1) M.ws.send(JSON.stringify(o)) } catch {} }
function startDepth(sym) { stopDepth(); M.depthSym = sym; M.trades = []; M.book = null; wsSend({ type: 'subscribe', channels: [{ name: 'matches', product_ids: [sym + '-USD'] }] }); pullBook(); M.bookT = setInterval(pullBook, 2000) }
function stopDepth() { if (M.depthSym) wsSend({ type: 'unsubscribe', channels: [{ name: 'matches', product_ids: [M.depthSym + '-USD'] }] }); clearInterval(M.bookT); M.depthSym = null }
async function pullBook() { const s = M.depthSym; if (!s || document.hidden) return; try { const j = await (await fetch(`${CB}/products/${s}-USD/book?level=2`)).json(); if (s === M.depthSym && j.bids) { M.book = { b: j.bids.slice(0, 10).map(x => [+x[0], +x[1]]), a: j.asks.slice(0, 10).map(x => [+x[0], +x[1]]), t: Date.now() }; paintDepth() } } catch {} }
function paintDepth() {
  const el = $('#depth'); if (!el || !M.book) return; const { b, a } = M.book, mx = Math.max(...b.map(x => x[1]), ...a.map(x => x[1])), sp = a[0][0] - b[0][0];
  const row = (x, k) => `<div class="dr ${k}"><i style="width:${Math.max(2, x[1] / mx * 100)}%"></i><span>${fmtP(x[0])}</span><span>${x[1] < 1e-4 ? '<0.0001' : x[1] < 1 ? +x[1].toPrecision(3) : x[1].toFixed(2)}</span></div>`;
  el.innerHTML = `<div class="dcols"><div><div class="dh"><span>Bid</span><span>Size</span></div>${b.map(x => row(x, 'b')).join('')}</div><div><div class="dh"><span>Ask</span><span>Size</span></div>${a.map(x => row(x, 'a')).join('')}</div></div><div class="note" style="margin:6px 2px 0">Spread ${usd(sp)} (${(sp / a[0][0] * 1e4).toFixed(1)} bps) · Coinbase book, refreshed every 2 s · ${hms(M.book.t)} ET</div>`;
  const tr = $('#trades'); if (tr) tr.innerHTML = M.trades.length ? M.trades.map(t => `<div class="tr"><span class="${t.side === 'sell' ? 'up' : 'down'}">${fmtP(t.p)}</span><span>${t.s < 1 ? t.s.toFixed(5) : t.s.toFixed(3)}</span><span class="mut">${hms(t.t)}</span></div>`).join('') : '<div class="note">Waiting for trades…</div>';
}
function tickAsset() {
  const sym = M.cur, d = $('#detail'); if (!sym || !d.classList.contains('open')) return; const a = asset(sym), ap = $('#ap'); if (!a || !ap) return;
  const t = usd(a.p); if (ap.textContent !== t) { const up = +ap.dataset.l < a.p; ap.textContent = t; if (ap.dataset.l) { ap.classList.remove('flash-up', 'flash-down'); void ap.offsetWidth; ap.classList.add(up ? 'flash-up' : 'flash-down') } ap.dataset.l = a.p }
  const c = $('#ac'); c.textContent = pct(a.chg); c.className = cls(a.chg); $('#asrc').textContent = priceLine(a); $('#astats').innerHTML = statsHTML(a); window.SAI.tradeTick?.(sym);
}

/* ---------- price alerts (in-app toast + system notification when the OS allows it) ---------- */
const alerts = () => { try { return JSON.parse(localStorage.getItem('sai.alerts')) || [] } catch { return [] } }, saveAlerts = l => { try { localStorage.setItem('sai.alerts', JSON.stringify(l)) } catch {} };
function alertHTML(sym) {
  const l = alerts().filter(x => x.sym === sym);
  return `<div class="row" style="gap:8px"><select class="in" id="alop" style="flex:0 0 96px"><option value=">">Above</option><option value="<">Below</option></select><input class="in" id="alpx" inputmode="decimal" placeholder="Price" autocomplete="off"><button class="btn gold sm" data-addalert="${sym}" style="margin:0">Add</button></div>
  ${l.map(x => `<div class="row tg"><span>${x.op === '>' ? 'Above' : 'Below'} ${usd(x.px)}</span><button class="btn link sm" data-delalert="${x.id}">Remove</button></div>`).join('') || '<div class="note">No alerts. Alerts fire once, inside the app (and as a notification if you allow it). They are checked while the app is open.</div>'}`;
}
function checkAlerts() {
  const l = alerts(); if (!l.length) return; let ch = false;
  for (const al of l) { const a = asset(al.sym); if (a && SAI_CORE.alertHit(al, a.p)) { al.done = true; ch = true; const msg = `${al.sym} is ${al.op === '>' ? 'above' : 'below'} ${usd(al.px)} — now ${usd(a.p)}`; A().toast('🔔 ' + msg); A().tap(); try { if (window.Notification?.permission === 'granted') new Notification('Stock AI alert', { body: msg, icon: 'icons/icon-192.png' }) } catch {} } }
  if (ch) { saveAlerts(l.filter(x => !x.done)); const b = $('#alertbox'); if (b && M.cur) b.innerHTML = alertHTML(M.cur) }
}

/* ---------- search across every tile ---------- */
function searchHTML(q) { const r = SAI_CORE.search(allAssets(), q); return r.map(a => `<button class="sr" data-asset="${a.sym}"><b>${a.sym}</b><span>${esc(a.name)}</span><em class="${cls(a.chg)}">${usd(a.p)} · ${pct(a.chg)}</em></button>`).join('') || (q ? '<div class="note">No match.</div>' : '') }

/* ---------- ticker loop ---------- */
function tick() {
  if (document.hidden) return; const A_ = A(); if (!A_) return; tick.n = (tick.n || 0) + 1;
  const S = A_.S;
  if (S.tab === 'map' && $('#tm')) { paintMap(); $('#mstat').innerHTML = statusHTML(); if (tick.n % 5 === 0) $('#mov').innerHTML = '<span class="mvl">Movers</span>' + moversHTML() }
  if (S.tab === 'watch') $$('[data-ap]').forEach(el => { const a = asset(el.dataset.ap); if (a) { el.textContent = usd(a.p); const c = $(`[data-ac="${a.sym}"]`); c.textContent = pct(a.chg); c.className = cls(a.chg) } });
  tickAsset(); if (M.depthSym && (tick.n % 2 === 0)) paintDepth(); checkAlerts(); A_.setChip(); window.SAI.portTick?.();
}
function fixLoop() { // poll REST only when the socket is silent
  if (!document.hidden && (!M.wsOK || Date.now() - M.lastTick > 30000)) loadCryptoREST();
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-asset]'); if (t) return openAsset(t.dataset.asset);
  const f = e.target.closest('[data-fil]'); if (f) { M.filter = f.dataset.fil; $$('#mfil button').forEach(b => b.classList.toggle('on', b === f)); $('#mov').innerHTML = '<span class="mvl">Movers</span>' + moversHTML(); sizeMap(); A().tap() }
});
document.addEventListener('input', e => { if (e.target.id === 'q') $('#sres').innerHTML = searchHTML(e.target.value) });
document.addEventListener('click', e => {
  const ad = e.target.closest('[data-addalert]'); if (ad) { const px = +$('#alpx').value; if (!(px > 0)) return A().toast('Enter a price'); const l = alerts(); l.push({ id: Date.now().toString(36), sym: ad.dataset.addalert, op: $('#alop').value, px }); saveAlerts(l); $('#alertbox').innerHTML = alertHTML(ad.dataset.addalert); A().toast('Alert set'); try { window.Notification?.permission === 'default' && Notification.requestPermission() } catch {} return }
  const dl = e.target.closest('[data-delalert]'); if (dl) { saveAlerts(alerts().filter(x => x.id !== dl.dataset.delalert)); if (M.cur) $('#alertbox').innerHTML = alertHTML(M.cur) }
  const mv = e.target.closest('[data-mvw]'); if (mv) { const S = A().watchSet(), arr = [...S], i = arr.indexOf(mv.dataset.sym), n = SAI_CORE.moveItem(arr, i, +mv.dataset.mvw); S.clear(); n.forEach(x => S.add(x)); A().saveWatch(); A().render(false) }
  const ed = e.target.closest('[data-wedit]'); if (ed) { M.wedit = !M.wedit; A().render(false) }
});
window.addEventListener('resize', () => { if (A()?.S.tab === 'map') sizeMap() });

window.SAI = {
  async init() {
    M.uni = await (await fetch('data/universe.json')).json(); M.smap = Object.fromEntries(M.uni.stocks.map(s => [s.s, s])); M.cmap = Object.fromEntries(M.uni.crypto.map(c => [c.s, c]));
    await Promise.all([loadStocks(), loadCryptoREST()]); openWS(); syncApp();
    setInterval(tick, 1000); setInterval(loadStocks, 60000); setInterval(fixLoop, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { loadStocks(); if (!M.wsOK) openWS() } });
  },
  mapView, watchView, open: openAsset, after(tab) { if (tab === 'map') requestAnimationFrame(sizeMap); window.SAI.afterTab?.(tab) },
  portView: f => f(), profView: f => f(),
  chip() { const c = cryptoStatus(); return c[0] === 'live' ? ['live', 'Live'] : ['snap', 'Delayed'] },
  chipInfo() { return cryptoStatus()[1] + ' · ' + stockStatus()[1] },
  closed() { M.cur = null; stopDepth(); const h = $('#tvc'); if (h) h.innerHTML = '' },
  stockQuote: s => M.stocks[s], asset, allAssets, price: s => asset(s)?.p, fmt: { usd, pct, cls, big, hms, esc }, M
};
})();
