if (!Array.prototype.at) Array.prototype.at = function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return this[i] };
/* Stock AI — Guardian (iPhone PWA). Paper trading only. Not financial advice. */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const S = { snap: null, live: {}, tab: 'map', watch: null, liveFail: 0, liveOK: false, chart: null, detailT: null };
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} } };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const usd = n => n == null ? '—' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n, d = 2) => n == null ? '—' : (n > 0 ? '+' : '') + n.toFixed(d) + '%';
const cls = n => n > 0 ? 'up' : n < 0 ? 'down' : 'mut';
const tap = () => { try { window.Capacitor?.Plugins?.Haptics?.impact({ style: 'LIGHT' }) } catch {} try { navigator.vibrate?.(8) } catch {} };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2200) };

/* ---------- data ---------- */
const bars = t => S.snap?.series?.[t] || [];
const lastBar = t => bars(t).at(-1);
const prevClose = t => S.live[t]?.prev ?? bars(t).at(-2)?.[4];
const price = t => S.live[t]?.price ?? lastBar(t)?.[4];
const chg = t => { const p = price(t), q = prevClose(t); return p && q ? (p / q - 1) * 100 : null };
const rrOf = p => (p.target - p.price) / (p.price - p.stop), rrOK = p => rrOf(p) >= 2;
const pickOf = t => S.snap.picks.find(p => p.ticker === t);
const openOf = t => S.snap.open_trades.find(p => p.ticker === t);
const allTickers = () => Object.keys(S.snap.series);
const watchSet = () => S.watch || (S.watch = new Set(LS.get('sai.watch', null) || [...S.snap.picks.slice(0, 3).map(p => p.ticker), ...S.snap.open_trades.map(t => t.ticker), 'AAPL', 'NVDA']));
const saveWatch = () => LS.set('sai.watch', [...watchSet()]);
function marketOpen() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date()).map(x => [x.type, x.value]));
  if (p.weekday === 'Sat' || p.weekday === 'Sun') return false;
  const m = (+p.hour % 24) * 60 + +p.minute; return m >= 570 && m < 960;
}
const ageDays = () => (Date.now() - new Date(S.snap.exported_at)) / 864e5;
const when = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

async function loadSnap(quiet) {
  try {
    const r = await fetch('data/snapshot.json?_=' + Date.now(), { cache: 'no-store' });
    const j = await r.json();
    const fresh = !S.snap || j.exported_at !== S.snap.exported_at;
    S.snap = j; return fresh;
  } catch (e) { if (!S.snap) throw e; if (!quiet) toast('Offline — showing saved data'); return false }
}
/* Stock quotes now come from market.js (server-side feed published by a GitHub Action: browsers can't call Yahoo, no CORS). */
async function quote(t) { const q = window.SAI?.stockQuote(t); if (!q) throw 0; return { price: q.p, prev: q.pc, t: q.t * 1000 } }
async function pollLive() {
  if (!S.snap || S.liveFail >= 3 && Date.now() - S.liveFailAt < 6e5) return setChip();
  const tk = new Set([...watchSet(), ...S.snap.picks.map(p => p.ticker), ...S.snap.open_trades.map(t => t.ticker), S.detailT].filter(Boolean));
  let ok = 0;
  await Promise.all([...tk].filter(t => S.snap.series[t]).map(async t => { try { S.live[t] = await quote(t); ok++ } catch {} }));
  if (ok) { S.liveOK = true; S.liveFail = 0; paintLive() } else { S.liveOK = false; S.liveFail++; S.liveFailAt = Date.now() }
  setChip();
}
function setChip() {
  const c = $('#livechip'), open = marketOpen();
  if (window.SAI?.chip) { const [k, txt] = window.SAI.chip(); c.className = 'chip ' + k; $('span', c).textContent = txt; return }
  c.className = 'chip ' + (S.liveOK ? 'live' : 'snap');
  $('span', c).textContent = S.liveOK ? (open ? 'Live' : 'Live · closed') : (open ? 'Snapshot' : 'Market closed');
}
function paintLive() {
  $$('[data-px]').forEach(el => {
    const t = el.dataset.px, p = price(t); if (p == null) return;
    const txt = usd(p); if (el.textContent !== txt) { const up = +el.dataset.last < p; el.textContent = txt; if (el.dataset.last) { el.classList.remove('flash-up', 'flash-down'); void el.offsetWidth; el.classList.add(up ? 'flash-up' : 'flash-down') } el.dataset.last = p }
  });
  $$('[data-chg]').forEach(el => { const c = chg(el.dataset.chg); el.textContent = pct(c); el.className = (el.dataset.cls || '') + ' ' + cls(c) });
  if (S.detailT && S.chart?.series) liveBar(S.detailT);
}

/* ---------- small visuals ---------- */
function spark(t, w = 84, h = 34, n = 40, fill = true) {
  const b = bars(t).slice(-n).map(x => x[4]); if (b.length < 2) return '';
  const lp = price(t); if (S.live[t]) b[b.length - 1] = lp;
  const mn = Math.min(...b), mx = Math.max(...b), up = b.at(-1) >= b[0], col = up ? css('--up') : css('--down');
  const pts = b.map((v, i) => [i / (b.length - 1) * w, h - 3 - (v - mn) / (mx - mn || 1) * (h - 6)]);
  const d = 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L'), id = 'sg' + t + w + Math.random().toString(36).slice(2, 6);
  const len = Math.ceil(pts.reduce((a, p, i) => i ? a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0, 0)) + 4;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" width="${w}" height="${h}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>${fill ? `<path class="fl" d="${d}L${w} ${h}L0 ${h}Z" fill="url(#${id})"/>` : ''}<path class="ln" style="--len:${len}" d="${d}" stroke="${col}" vector-effect="non-scaling-stroke"/></svg>`;
}
function ring(v, label, sub) {
  const R = 46, C = 2 * Math.PI * R;
  return `<div class="ring" style="--c:${C}"><svg viewBox="0 0 112 112"><circle class="bg" cx="56" cy="56" r="${R}"/><circle class="fg" cx="56" cy="56" r="${R}" data-v="${v ?? 0}"/></svg><div class="c"><b>${v == null ? '—' : Math.round(v) + '%'}</b><small>${label}</small></div></div>`;
}
function animateRings(root) { requestAnimationFrame(() => requestAnimationFrame(() => $$('.ring .fg', root).forEach(c => { const C = +c.parentNode.parentNode.style.getPropertyValue('--c'); c.style.strokeDashoffset = C * (1 - Math.min(100, +c.dataset.v) / 100) }))) }
const PAL = ['#efe1b4', '#c9a85c', '#8a6f2e', '#4fd18b', '#8eb4e8', '#c9a0e0'];
function parseReasons(rs) {
  return (rs || []).map((r, i) => { const m = r.match(/^(.*?)\s\(([+-]?\d*\.?\d+)\)/); const label = m ? m[1] : r; const v = m ? +m[2] : 0;
    return { v, color: PAL[i % PAL.length], title: label.replace(/\s[+-]?\d.*$/, '').replace(/^./, c => c.toUpperCase()), detail: label, extra: (r.split('e.g.')[1] || '').trim().replace(/^"|"$/g, '') } });
}
function mixHTML(p) {
  const parts = parseReasons(p.reasons), tot = parts.reduce((a, x) => a + Math.max(x.v, 0), 0) || 1;
  return `<div class="mixbar">${parts.map((x, i) => `<i style="width:${Math.max(x.v, 0) / tot * 100}%;background:${x.color};animation-delay:${i * 120}ms"></i>`).join('')}</div>` +
    parts.map(x => `<div class="mrow"><span class="sw" style="background:${x.color}"></span><div class="tx">${esc(x.title)}<small>${esc(x.detail)}${x.extra ? '<br>“' + esc(x.extra.slice(0, 110)) + '”' : ''}</small></div><b>${x.v > 0 ? '+' : ''}${x.v.toFixed(2)}</b></div>`).join('');
}
const star = t => `<button class="star ${watchSet().has(t) ? 'on' : ''}" data-star="${t}" aria-label="Watch ${t}">${watchSet().has(t) ? '★' : '☆'}</button>`;
const earnBadge = o => o?.earnings ? `<span class="badge w">Earn ${o.earnings.date.slice(5)}</span>` : '';
function item(t, i, sub) {
  const p = pickOf(t), has = bars(t).length;
  return `<div class="card item press rise" style="--i:${i}" data-open="${t}"><div class="l"><div class="t">${t}${p ? `<span class="score">${p.score.toFixed(2)}</span>` : ''}${earnBadge(p || openOf(t))}</div><div class="s">${esc(sub || '')}</div></div><div class="sp">${has ? spark(t) : ''}</div><div class="r"><b data-px="${t}">${usd(price(t))}</b><span data-chg="${t}" class="${cls(chg(t))}">${pct(chg(t))}</span></div>${star(t)}</div>`;
}

/* ---------- views ---------- */
function stale() {
  const since = S.snap.picks[0]?.streak?.since, d = since ? (Date.now() - new Date(since)) / 864e5 : ageDays();
  return d > 1 ? `<div class="stale rise">⚠ Stale picks: the Stock AI scanner last produced these picks ${Math.floor(d)} days ago (${when(since || S.snap.exported_at)}). Prices below are live/delayed; picks and scores are NOT current until the scanner runs again.</div>` : '' }
function marketBanner() {
  const m = S.snap.market, on = m.above_50d;
  const a = m.index.slice(-90).map(x => x[1]), b = m.ma50.slice(-90).map(x => x[1]), mn = Math.min(...a, ...b), mx = Math.max(...a, ...b);
  const path = (arr, w, h) => 'M' + arr.map((v, i) => (i / (arr.length - 1) * w).toFixed(1) + ' ' + (h - 3 - (v - mn) / (mx - mn) * (h - 6)).toFixed(1)).join('L');
  return `<div class="card banner ${on ? 'on' : 'off'} rise press" style="--i:0" data-act="mkt"><div class="ic">${on ? '▲' : '▼'}</div><div style="flex:1"><b>${on ? 'Market trend: supportive' : 'Market trend: cautious'}</b><small>${m.label} is ${Math.abs(m.gap_pct).toFixed(1)}% ${on ? 'above' : 'below'} its 50-day average (${pct(m.ret_20d_pct, 1)} over 20 days). ${on ? 'The regime filter allows new entries.' : 'The regime filter favours waiting.'}</small></div>
  <svg width="64" height="40" viewBox="0 0 64 40"><path d="${path(b, 64, 40)}" fill="none" stroke="${css('--dim')}" stroke-width="1.5" stroke-dasharray="3 3"/><path d="${path(a, 64, 40)}" fill="none" stroke="${on ? css('--up') : css('--down')}" stroke-width="2"/></svg></div>`;
}
function homeView() {
  const P = S.snap.picks.filter(rrOK), FL = S.snap.picks.filter(p => !rrOK(p)), M = S.snap.metrics, top = P[0];
  let h = stale() + marketBanner();
  if (top) h += `<div class="card gold hero press rise" style="--i:1" data-open="${top.ticker}"><div class="row"><span class="eyebrow">Top pick today</span><span class="score">${top.score.toFixed(2)}</span></div>
    <div class="row" style="align-items:flex-end;margin-top:10px"><div><div class="tk">${top.ticker}</div><div class="px"><span data-px="${top.ticker}">${usd(price(top.ticker))}</span> <span data-chg="${top.ticker}" class="${cls(chg(top.ticker))}" style="font-size:14px">${pct(chg(top.ticker))}</span></div><div class="sub">${top.max_hold_days}-day max hold ${top.earnings ? '· earnings ' + top.earnings.date : ''}</div></div><div style="width:46%">${spark(top.ticker, 150, 64, 60)}</div></div>
    <div class="lv"><div><small>Stop</small><b class="down">${usd(top.stop)}</b></div><div><small>Target</small><b class="up">${usd(top.target)}</b></div><div><small>R : R</small><b>${((top.target - top.price) / (top.price - top.stop)).toFixed(2)}</b></div></div></div>`;
  h += `<div class="card rise" style="--i:2"><div class="ringwrap">${ring(M.win_rate, 'paper wins')}<div class="stats"><div><small>Closed</small><b>${M.trades_closed}</b></div><div><small>Open</small><b>${M.trades_open}</b></div><div><small>Return</small><b class="${cls(M.total_return_pct)}">${pct(M.total_return_pct, 1)}</b></div><div><small>Backtest</small><b class="gold-t">${M.backtest_win_rate ?? '—'}%</b></div></div></div>
    <div class="note">Paper results are a tiny sample (${M.trades_closed} closed). Backtest: ${esc(M.backtest_note || '')}.</div></div>`;
  if (P.length > (top ? 1 : 0)) h += `<h2>Top picks <small>score = momentum + volume + news</small></h2>` + P.slice(top ? 1 : 0).map((p, i) => item(p.ticker, i + 3, `${p.reasons?.[0]?.split(' (')[0] || ''}`)).join('');
  if (FL.length) h += `<h2>Flagged <small>fail the 2 : 1 reward-to-risk rule · not tradable</small></h2>` + FL.map((p, i) => item(p.ticker, i + 4, `⚑ R:R ${rrOf(p).toFixed(2)} (<2)`)).join('');
  if (!top) h += `<div class="stale rise">No Stock AI pick currently passes the 2 : 1 reward-to-risk rule, so there is no top pick today.</div>`;
  if (S.snap.open_trades.length) h += `<h2>Open paper trades</h2>` + S.snap.open_trades.map((t, i) => item(t.ticker, i + 5, `Entry ${usd(t.entry)} · stop ${usd(t.stop)} · target ${usd(t.target)}`)).join('');
  return h + `<div class="disc">Paper trading only. This is not financial advice.</div>`;
}
function watchView() {
  const w = [...watchSet()].filter(t => bars(t).length), rest = allTickers().filter(t => !watchSet().has(t));
  let h = `<h2>Watchlist <small>${w.length} names · tap ★ to edit</small></h2>` + (w.map((t, i) => item(t, i, pickOf(t) ? 'Stock AI pick' : openOf(t) ? 'Open paper trade' : '')).join('') || '<div class="note">Nothing here yet — add a name below.</div>');
  if (rest.length) h += `<h2>Add</h2><div class="card rise" style="--i:3;display:flex;flex-wrap:wrap;gap:8px">${rest.map(t => `<button class="chip press" data-star="${t}">＋ ${t}</button>`).join('')}</div>`;
  return h;
}
function portView() {
  const M = S.snap.metrics, C = S.snap.closed_trades, O = S.snap.open_trades;
  return `<h2>Equity curve <small>start = 100</small></h2><div class="card rise" style="--i:0"><div class="seg"><button class="on" data-eq="paper">Paper trades</button><button data-eq="bt">Backtest</button></div><div class="chartbox sm"><div class="tip" id="eqtip"></div><div class="mag" id="eqmag"></div><div class="measure" id="eqmeasure"></div><div id="eqchart" style="position:absolute;inset:0"></div></div><div class="hintbar"><span>Drag — pan</span><span>Pinch — zoom</span><span>Double-tap — reset</span><span>Two fingers — measure %</span></div><div class="note" id="eqnote"></div></div>
  <div class="card rise" style="--i:1"><div class="ringwrap">${ring(M.win_rate, 'paper wins')}<div class="stats"><div><small>Avg win</small><b class="up">${pct(M.avg_win_pct, 1)}</b></div><div><small>Avg loss</small><b class="down">${M.avg_loss_pct == null ? '—' : pct(M.avg_loss_pct, 1)}</b></div><div><small>Max DD</small><b>${M.max_drawdown_pct ?? 0}%</b></div><div><small>Formula</small><b>${esc(M.formula_version)}</b></div></div></div></div>
  <h2>Open <small>${O.length}</small></h2>${O.map((t, i) => `<div class="card item press rise" style="--i:${i + 2}" data-open="${t.ticker}"><div class="l"><div class="t">${t.ticker}</div><div class="s">Entry ${usd(t.entry)}</div></div><div class="r"><b data-px="${t.ticker}">${usd(price(t.ticker))}</b><span class="${cls(price(t.ticker) / t.entry - 1)}">${pct((price(t.ticker) / t.entry - 1) * 100)} vs entry</span></div></div>`).join('') || '<div class="note">No open trades.</div>'}
  <h2>Closed <small>${C.length}</small></h2><div class="card rise" style="--i:4"><table class="tbl">${C.map(t => `<tr><td><b class="serif" style="font-size:16px">${t.ticker}</b><br><span class="mut" style="font-size:11.5px">${esc(t.exit_reason)} · ${t.closed_at.slice(0, 10)}</span></td><td>${usd(t.entry)} → ${usd(t.exit)}<br><b class="${cls(t.ret_pct)}">${pct(t.ret_pct)}</b></td></tr>`).join('') || '<tr><td>No closed trades yet.</td></tr>'}</table></div><div class="disc">Paper trading only. This is not financial advice.</div>`;
}
function aboutView() {
  const s = S.snap;
  return `<div class="card gold rise" style="text-align:center;padding:28px 20px"><svg width="86" height="86" style="filter:drop-shadow(0 0 18px rgba(201,168,92,.45))"><use href="#crest"/></svg><div class="eyebrow" style="margin-top:8px">venture world guarded by</div><h1 style="font-size:34px;margin-top:6px">Stock&nbsp;AI</h1><div class="note">A guarded, rules-first stock scanner. It watches momentum, volume and news, sizes risk with a stop and target, and proves itself on paper before anything else.</div></div>
  <div class="card rise" style="--i:1"><table class="tbl"><tr><td class="mut">Picks exported</td><td>${when(s.exported_at)}</td></tr><tr><td class="mut">App data built</td><td>${when(s.built_at)}</td></tr><tr><td class="mut">Prices</td><td>${S.liveOK ? 'Live (client-side)' : 'Bundled snapshot'}</td></tr><tr><td class="mut">Formula</td><td>${esc(s.metrics.formula_version)}</td></tr></table></div>
  <div class="card rise" style="--i:2"><div class="row"><span>Pull down anywhere to refresh</span><button class="chip press" data-act="refresh">Refresh now</button></div></div>
  <div class="card rise" style="--i:3"><div class="note" style="margin:0"><b class="gold-t">Install:</b> Safari → Share → Add to Home Screen. Works offline with the last saved data.<br><b class="gold-t">Theme:</b> every colour and font lives in <code>theme.css</code>.<br><b class="gold-t">Charts:</b> TradingView Lightweight Charts™ (Apache-2.0), bundled locally.</div></div>
  <div class="disc">Paper trading only. This is not financial advice.</div>`;
}

/* ---------- charts ---------- */
function mkChart(el, opts = {}) {
  return LightweightCharts.createChart(el, Object.assign({
    autoSize: true, layout: { background: { type: 'solid', color: 'transparent' }, textColor: css('--mut'), fontFamily: css('--font-ui').split(',')[0].replace(/"/g, '') || 'sans-serif', fontSize: 11, attributionLogo: true },
    grid: { vertLines: { color: css('--chart-grid') }, horzLines: { color: css('--chart-grid') } },
    rightPriceScale: { borderVisible: false, scaleMargins: { top: .1, bottom: .22 } },
    timeScale: { borderVisible: false, rightOffset: 4, fixLeftEdge: true, shiftVisibleRangeOnNewBar: true, ticksVisible: false },
    crosshair: { mode: 0, vertLine: { color: css('--chart-cross'), width: 1, style: 2, labelBackgroundColor: css('--gold-lo') }, horzLine: { color: css('--chart-cross'), width: 1, style: 2, labelBackgroundColor: css('--gold-lo') } },
    kineticScroll: { touch: true, mouse: true },
    trackingMode: { exitMode: 1 },
    handleScroll: { pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false, mouseWheel: true },
    handleScale: { pinch: true, mouseWheel: true, axisPressedMouseMove: true, axisDoubleClickReset: true }
  }, opts));
}
const TF = { '1W': 5, '1M': 21, '3M': 63, '1Y': 252, 'All': 0 };
function setRange(ch, n, tf, animate = true) {
  const ts = ch.timeScale();
  if (!tf) { ts.fitContent(); return }
  const range = { from: Math.max(-2, n - tf - 1), to: n + 3 };
  if (animate && typeof ts.setVisibleLogicalRange === 'function') {
    // Lightweight Charts interpolates logical-range changes when applied after a frame.
    requestAnimationFrame(() => ts.setVisibleLogicalRange(range));
  } else ts.setVisibleLogicalRange(range);
}
function bindChartGestures(wrap, ch, series, getBarAt) {
  const tip = $('.tip', wrap) || $('#pxtip');
  const mag = $('.mag', wrap);
  const measure = $('.measure', wrap);
  const host = ch.chartElement();
  let lastPrm = null, holdT = null, holding = false, pins = [];
  const haptic = (ms = 12) => { try { window.Capacitor?.Plugins?.Haptics?.impact({ style: 'MEDIUM' }) } catch {} try { navigator.vibrate?.(ms) } catch {} };
  const barFromPoint = x => {
    try {
      const t = ch.timeScale().coordinateToTime(x);
      if (t == null) return null;
      const iso = typeof t === 'number' ? null : t;
      return getBarAt(t, iso);
    } catch { return null }
  };
  ch.subscribeCrosshairMove(prm => {
    lastPrm = prm;
    const d = prm.seriesData?.get(series);
    if (!prm.time || !d) { tip?.classList.remove('on'); if (!holding) mag?.classList.remove('on'); return }
    const c = d.close ?? d.value;
    const prev = getBarAt(prm.time)?.prev;
    const when = typeof prm.time === 'number' ? new Date(prm.time * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' }) : prm.time;
    const html = `<b>${esc(when)}</b> · ${usd(c)} ${prev ? `<span class="${cls(c - prev)}">${pct((c / prev - 1) * 100)}</span>` : ''}${d.open != null ? `<br><span class="mut">O ${d.open} H ${d.high} L ${d.low}</span>` : ''}`;
    if (tip) { tip.innerHTML = html; tip.classList.add('on') }
    if (holding && mag) {
      mag.innerHTML = `<small>${esc(when)}</small><b>${usd(c)}</b><small>${prev ? pct((c / prev - 1) * 100) + ' vs prior close' : ''}${d.open != null ? ' · O ' + d.open + '  H ' + d.high + '  L ' + d.low : ''}</small>`;
      const r = host.getBoundingClientRect();
      let left = (prm.point?.x ?? r.width / 2) - 74, top = (prm.point?.y ?? 40) - 86;
      left = Math.max(6, Math.min(r.width - 154, left)); top = Math.max(6, top);
      mag.style.left = left + 'px'; mag.style.top = top + 'px'; mag.classList.add('on');
    }
  });
  const onDown = ev => {
    const n = ev.touches ? ev.touches.length : 1;
    if (n === 1) {
      const x = ev.touches ? ev.touches[0].clientX : ev.clientX;
      holdT = setTimeout(() => { holding = true; haptic(18); ch.setCrosshairPosition?.(); /* keep last readout magnified */ if (lastPrm) ch.subscribeCrosshairMove; mag?.classList.add('on') }, 380);
    } else { clearTimeout(holdT); holding = false; mag?.classList.remove('on') }
    if (n === 2 && ev.touches) {
      ev.preventDefault();
      pins = [...ev.touches].map(p => {
        const x = p.clientX - host.getBoundingClientRect().left;
        const b = barFromPoint(x); return { x, b };
      });
      if (pins[0]?.b && pins[1]?.b) showMeasure();
    }
  };
  const showMeasure = () => {
    if (!measure || pins.length < 2 || !pins[0].b || !pins[1].b) return;
    const [a, b] = pins[0].x < pins[1].x ? pins : [pins[1], pins[0]];
    const pa = a.b.close, pb = b.b.close, chg = (pb / pa - 1) * 100;
    const left = Math.min(a.x, b.x), width = Math.abs(b.x - a.x);
    measure.style.left = left + 'px'; measure.style.width = width + 'px'; measure.style.top = '28px'; measure.style.height = '70%';
    measure.innerHTML = `<b class="${cls(chg)}">${pct(chg)} · ${usd(pa)} → ${usd(pb)}</b>`;
    measure.classList.add('on');
  };
  const onMove = ev => {
    if (ev.touches && ev.touches.length === 2) {
      ev.preventDefault();
      pins = [...ev.touches].map(p => {
        const x = p.clientX - host.getBoundingClientRect().left;
        const b = barFromPoint(x); return { x, b };
      });
      showMeasure();
    }
  };
  const onUp = ev => {
    clearTimeout(holdT);
    if (!ev.touches || ev.touches.length === 0) { holding = false; mag?.classList.remove('on'); measure?.classList.remove('on'); pins = [] }
  };
  let lastTap = 0;
  const onClick = ev => {
    const now = Date.now();
    if (now - lastTap < 280) { // double-tap / double-click resets zoom to the active timeframe
      const n = S.chart?.nBars, tf = S.chart?.tf; if (n) setRange(ch, n, TF[tf] ?? 63, true);
      haptic(10); toast('Chart reset');
    }
    lastTap = now;
  };
  host.addEventListener('touchstart', onDown, { passive: false });
  host.addEventListener('mousedown', onDown);
  host.addEventListener('touchmove', onMove, { passive: false });
  host.addEventListener('touchend', onUp);
  host.addEventListener('touchcancel', onUp);
  host.addEventListener('mouseup', onUp);
  host.addEventListener('click', onClick);
  return () => {
    host.removeEventListener('touchstart', onDown);
    host.removeEventListener('mousedown', onDown);
    host.removeEventListener('touchmove', onMove);
    host.removeEventListener('touchend', onUp);
    host.removeEventListener('touchcancel', onUp);
    host.removeEventListener('mouseup', onUp);
    host.removeEventListener('click', onClick);
  };
}
function drawPrice(t, mode, tf, reuseRange = false) {
  const el = $('#pxchart'); const prevRange = reuseRange && S.chart?.chart ? S.chart.chart.timeScale().getVisibleLogicalRange() : null;
  if (S.chart) { S.chart.unbind?.(); S.chart.chart.remove(); S.chart = null }
  const wrap = el.parentElement; const ch = mkChart(el), B = bars(t);
  const series = mode === 'candle'
    ? ch.addCandlestickSeries({ upColor: css('--up'), downColor: css('--down'), borderVisible: false, wickUpColor: css('--up'), wickDownColor: css('--down'), lastValueVisible: true, priceLineVisible: true, priceLineColor: css('--chart-line'), priceLineWidth: 1, priceLineStyle: 2 })
    : ch.addAreaSeries({ lineColor: css('--chart-line'), topColor: css('--chart-area-top'), bottomColor: css('--chart-area-bottom'), lineWidth: 2, crosshairMarkerRadius: 5, lastValueVisible: true, priceLineVisible: true, priceLineColor: css('--chart-line'), priceLineWidth: 1, priceLineStyle: 2 });
  series.setData(B.map(b => mode === 'candle' ? { time: b[0], open: b[1], high: b[2], low: b[3], close: b[4] } : { time: b[0], value: b[4] }));
  const vol = ch.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: '', color: 'rgba(184,201,239,.22)', lastValueVisible: false, priceLineVisible: false });
  ch.priceScale('').applyOptions({ scaleMargins: { top: .86, bottom: 0 } });
  vol.setData(B.map(b => ({ time: b[0], value: b[5], color: b[4] >= b[1] ? 'rgba(79,209,139,.25)' : 'rgba(239,106,94,.25)' })));
  const p = pickOf(t), o = openOf(t), lv = p || o;
  if (lv) { [[lv.target, css('--up'), 'Target'], [lv.stop, css('--down'), 'Stop']].forEach(([v, c, title]) => series.createPriceLine({ price: v, color: c, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title }));
    if (o) series.createPriceLine({ price: o.entry, color: css('--gold'), lineWidth: 1, lineStyle: 0, axisLabelVisible: true, title: 'Entry' }) }
  const idx = {}; B.forEach((b, i) => { idx[b[0]] = i });
  const getBarAt = (time) => { const i = idx[time]; if (i == null) return null; const b = B[i]; return { close: b[4], prev: B[i - 1]?.[4], time: b[0], i } };
  if (prevRange) ch.timeScale().setVisibleLogicalRange(prevRange);
  else setRange(ch, B.length, TF[tf], true);
  const unbind = bindChartGestures(wrap, ch, series, getBarAt);
  S.chart = { chart: ch, series, t, mode, tf, nBars: B.length, unbind, B };
}
function liveBar(t) {
  const c = S.chart; if (!c || c.t !== t || !S.live[t]) return; const b = lastBar(t), p = S.live[t].price;
  try {
    if (c.mode === 'candle') c.series.update({ time: b[0], open: b[1], high: Math.max(b[2], p), low: Math.min(b[3], p), close: p });
    else c.series.update({ time: b[0], value: p });
    // Keep the last-price line labelled and softly restyle so it reads as a live mark.
    c.series.applyOptions({ priceLineVisible: true, lastValueVisible: true, priceLineColor: css('--gold-hi') });
  } catch {}
}
let eqChart;
let eqUnbind = null;
function drawEquity(which) {
  const el = $('#eqchart'); if (!el) return; if (eqUnbind) { eqUnbind(); eqUnbind = null } if (eqUnbind) { eqUnbind(); eqUnbind = null } if (eqChart) { eqChart.remove(); eqChart = null }
  const data = which === 'bt' ? S.snap.backtest_equity : S.snap.paper_equity;
  const ch = eqChart = mkChart(el, { timeScale: { borderVisible: false, timeVisible: which !== 'bt', fixLeftEdge: true, rightOffset: 2 }, rightPriceScale: { borderVisible: false, scaleMargins: { top: .15, bottom: .1 } } });
  const s = ch.addAreaSeries({ lineColor: css('--chart-line'), topColor: css('--chart-area-top'), bottomColor: css('--chart-area-bottom'), lineWidth: 2, lastValueVisible: true, priceLineVisible: true, priceLineColor: css('--chart-line'), priceLineStyle: 2 });
  s.setData(data.map(d => ({ time: d[0], value: d[1] }))); s.createPriceLine({ price: 100, color: css('--dim'), lineStyle: 2, lineWidth: 1, axisLabelVisible: false, title: 'Start' });
  requestAnimationFrame(() => ch.timeScale().fitContent());
  const byT = Object.fromEntries(data.map((d,i) => [d[0], { close: d[1], prev: i ? data[i-1][1] : 100, time: d[0], i }]));
  // bindChartGestures looks up S.chart for double-tap reset; briefly alias so reset fits the equity curve
  const prev = S.chart; S.chart = { nBars: data.length, tf: 'All' };
  eqUnbind = bindChartGestures(el.parentElement, ch, s, time => byT[time] || byT[Number(time)]);
  S.chart = prev;
  $('#eqnote').textContent = which === 'bt' ? S.snap.backtest_equity_note + '. Past results do not predict future returns.' : `${S.snap.paper_equity.length > 1 ? S.snap.paper_equity.length - 1 : 0} closed paper trades, compounded from 100 — a very small sample.`;
}

/* ---------- detail ---------- */
function openDetail(t) {
  S.detailT = t; const d = $('#detail'), p = pickOf(t), o = openOf(t), lv = p || o;
  const c = chg(t);
  d.innerHTML = `<button class="back" data-act="close">‹ Back</button>
  <div class="row rise"><div><div class="serif" style="font-size:40px;font-weight:600;line-height:1">${t}</div><div class="mut" style="font-size:12.5px;margin-top:4px">${p ? 'Stock AI pick · score ' + p.score.toFixed(2) : o ? 'Open paper trade' : 'Watchlist'} ${earnBadge(p || o)}</div></div>${star(t)}</div>
  <div class="rise" style="--i:1;margin:12px 0 4px"><span class="lastbadge"><i class="dot pulse"></i><b data-px="${t}" style="font:600 30px var(--font-ui)">${usd(price(t))}</b></span> <span data-chg="${t}" class="${cls(c)}" style="font-size:16px;font-weight:600;margin-left:6px">${pct(c)}</span><div class="mut" style="font-size:11.5px" id="dsrc">${S.live[t] ? 'Live quote' : 'Last close ' + lastBar(t)?.[0]}</div></div>
  <div class="card rise" style="--i:2;padding:10px 10px 8px"><div class="seg"><button data-mode="area" class="on">Line</button><button data-mode="candle">Candles</button></div><div class="chartbox"><div class="tip" id="pxtip"></div><div class="mag" id="pxmag"></div><div class="measure" id="pxmeasure"></div><div id="pxchart" style="position:absolute;inset:0"></div></div><div class="tf">${Object.keys(TF).map(k => `<button data-tf="${k}" class="${k === '3M' ? 'on' : ''}">${k}</button>`).join('')}</div><div class="hintbar"><span>Drag — pan</span><span>Pinch — zoom</span><span>Double-tap — reset</span><span>Hold — magnify</span><span>Two fingers — measure %</span></div></div>
  ${lv ? `<div class="lv rise" style="--i:3"><div><small>Stop</small><b class="down">${usd(lv.stop)}</b></div><div><small>Target</small><b class="up">${usd(lv.target)}</b></div><div><small>${o ? 'Entry' : 'R : R'}</small><b>${o ? usd(o.entry) : ((lv.target - lv.price) / (lv.price - lv.stop)).toFixed(2)}</b></div></div>` : ''}
  ${p ? `<h2>Score breakdown <small>${p.score.toFixed(3)} total</small></h2><div class="card rise" style="--i:4">${mixHTML(p)}${p.streak ? `<div class="note" style="margin:8px 0 0">Top pick for ${p.streak.scans} scan${p.streak.scans > 1 ? 's' : ''}${p.streak.capped ? '+' : ''}${p.earnings ? ' · earnings ' + p.earnings.date + (p.earnings.time ? ' (' + p.earnings.time + ')' : '') : ''}</div>` : ''}</div>` : ''}
  <div class="disc">Paper trading only. This is not financial advice.</div>`;
  d.classList.add('open'); d.setAttribute('aria-hidden', 'false'); d.scrollTop = 0; tap();
  let mode = 'area', tf = '3M'; requestAnimationFrame(() => { drawPrice(t, mode, tf); liveBar(t) });
  d.onclick = e => { const m = e.target.closest('[data-mode]'), f = e.target.closest('[data-tf]'); if (m) { mode = m.dataset.mode; $$('[data-mode]', d).forEach(b => b.classList.toggle('on', b === m)); drawPrice(t, mode, tf, true); liveBar(t) } if (f) { tf = f.dataset.tf; $$('[data-tf]', d).forEach(b => b.classList.toggle('on', b === f)); if (S.chart) { S.chart.tf = tf; setRange(S.chart.chart, S.chart.nBars, TF[tf], true) } } };
  pollLive();
}
function closeDetail() { window.SAI?.closed(); const d = $('#detail'); d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); S.detailT = null; setTimeout(() => { if (!S.detailT && S.chart) { S.chart.unbind?.(); S.chart.chart.remove(); S.chart = null } }, 500) }

/* ---------- shell ---------- */
function render(anim = true) {
  const v = $('#view'); if (eqUnbind) { eqUnbind(); eqUnbind = null } if (eqChart) { eqChart.remove(); eqChart = null }
  v.innerHTML = { home: homeView, map: () => SAI.mapView(), watch: () => SAI.watchView(), port: () => SAI.portView(portView), prof: () => SAI.profView(aboutView) }[S.tab]();
  animateRings(v); if (S.tab === 'port') drawEquity('paper'); window.SAI?.after(S.tab);
  $$('.rise', v).forEach(e => { if (!anim) { e.style.opacity = 1; e.style.transform = 'none' } });
  setChip(); paintLive();
}
function skeleton() { $('#view').innerHTML = [90, 190, 130, 78, 78, 78].map(h => `<div class="sk" style="height:${h}px;margin-bottom:14px;border-radius:20px"></div>`).join('') }
async function refresh(manual) {
  const ptr = $('#ptr'); ptr.classList.add('spin'); ptr.style.opacity = 1; ptr.style.transform = 'translateY(0)';
  const [fresh] = await Promise.all([loadSnap(), pollLive(), new Promise(r => setTimeout(r, 700))]);
  ptr.classList.remove('spin'); ptr.style.opacity = 0; ptr.style.transform = 'translateY(-20px)';
  if (fresh || manual) { const keep = $('#view').scrollTop; render(false); $('#view').scrollTop = keep }
  toast(S.liveOK ? 'Live prices updated' : fresh ? 'New snapshot loaded' : 'Up to date'); tap();
}
document.addEventListener('click', e => {
  const st = e.target.closest('[data-star]'); if (st) { e.stopPropagation(); const t = st.dataset.star, w = watchSet(); w.has(t) ? w.delete(t) : w.add(t); saveWatch(); tap(); if (S.detailT) { $$('#detail .star').forEach(b => { b.classList.toggle('on', w.has(t)); b.textContent = w.has(t) ? '★' : '☆' }) } else render(false); return }
  const o = e.target.closest('[data-open]'); if (o) return window.SAI ? SAI.open(o.dataset.open) : openDetail(o.dataset.open);
  const tb = e.target.closest('#tabs button'); if (tb) { S.tab = tb.dataset.tab; $$('#tabs button').forEach(b => b.classList.toggle('on', b === tb)); $('#view').scrollTop = 0; tap(); return render() }
  const eq = e.target.closest('[data-eq]'); if (eq) { $$('[data-eq]').forEach(b => b.classList.toggle('on', b === eq)); drawEquity(eq.dataset.eq); return tap() }
  const a = e.target.closest('[data-act]'); if (!a) return;
  if (a.dataset.act === 'close') closeDetail(); else if (a.dataset.act === 'refresh') refresh(true); else if (a.dataset.act === 'mkt') toast(`${S.snap.market.label}: ${S.snap.market.above_50d ? 'above' : 'below'} 50-day`);
  tap();
});
$('#livechip').onclick = () => { toast(window.SAI ? SAI.chipInfo() : 'Live feed'); tap() };
// pull to refresh
(() => { const v = $('#view'), p = $('#ptr'); let y0 = null, dy = 0;
  v.addEventListener('touchstart', e => { y0 = v.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0 }, { passive: true });
  v.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); if (dy > 0 && v.scrollTop <= 0) { const k = Math.min(dy / 2.2, 70); p.style.opacity = Math.min(1, k / 50); p.style.transform = `translateY(${k - 20}px) rotate(${k * 5}deg)`; p.style.transition = 'none' } }, { passive: true });
  v.addEventListener('touchend', () => { p.style.transition = ''; if (y0 != null && dy > 150) refresh(true); else { p.style.opacity = 0; p.style.transform = 'translateY(-20px)' } y0 = null }); })();
let sx = null; $('#detail').addEventListener('touchstart', e => { sx = e.touches[0].clientX < 24 ? e.touches[0].clientX : null }, { passive: true });
$('#detail').addEventListener('touchend', e => { if (sx != null && e.changedTouches[0].clientX - sx > 80) closeDetail(); sx = null });

/* ---------- boot ---------- */
(async () => {
  skeleton(); setChip();
  try { await loadSnap(true) } catch (e) { $('#view').innerHTML = '<div class="card">Could not load data. Open the app once while online.</div>'; return }
  await new Promise(r => setTimeout(r, 450)); window.SAIapp = { S, render, openDetail, closeDetail, price, chg, pickOf, openOf, watchSet, saveWatch, tap, toast, usd, pct, cls, esc, spark, item, when, marketOpen, paintLive, pollLive, setChip }; await SAI.init(); render();
  if ('serviceWorker' in navigator && !/StockAIAndroid/.test(navigator.userAgent)) navigator.serviceWorker.register('sw.js').catch(() => {});
  pollLive();
  setInterval(() => { if (!document.hidden) pollLive() }, 15000);
  setInterval(async () => { if (document.hidden) return; if (await loadSnap(true) && !S.detailT) render(false) }, 120000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollLive() });
})();
})();
