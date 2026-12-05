/* Stock AI — on-device accounts, PAPER trading, portfolio, privacy, membership demo.
   REAL: PBKDF2-hashed passwords, per-user paper portfolios, export/clear, privacy cover — all stored in THIS browser's localStorage only.
   SIMULATED: email delivery (codes are shown on screen), every trade (paper), membership payments (UI only; card fields are never read, stored or sent). */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const COMPLIANCE = { realMoneyTrading: false, publishing: false }; // flip only after legal/compliance sign-off — UI stays disabled until then
const A = () => window.SAIapp, F = () => SAI.fmt;
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }, del: k => { try { localStorage.removeItem(k) } catch {} } };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const users = () => LS.get('sai.users', {}), saveUsers = u => LS.set('sai.users', u);
const me = () => { const e = LS.get('sai.session', null); return e && users()[e] ? { email: e, ...users()[e] } : null };
const prefs = () => ({ hide: false, cover: true, ...LS.get('sai.prefs', {}) });
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function hash(pw, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']); return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150000 }, k, 256)) }
const code6 = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
let pend = null, authMode = 'in', msg = '';

/* ---------- sheet helper ---------- */
function sheet(html, cls = '') { closeSheet(); const d = document.createElement('div'); d.id = 'sheet'; d.className = cls; d.innerHTML = `<div class="sh-bg" data-sheet-x></div><div class="sh-box"><button class="sh-x" data-sheet-x aria-label="Close">×</button>${html}</div>`; $('#app').appendChild(d); requestAnimationFrame(() => d.classList.add('on')); return d }
function closeSheet() { $('#sheet')?.remove() }
const toast = m => A().toast(m);
const mascot = (w = 96) => `<svg class="mascot" width="${w}" height="${w}"><use href="#mascot"/></svg>`;

/* ---------- paper portfolio ---------- */
const pfKey = () => 'sai.pf.' + me()?.id;
const pf = () => LS.get(pfKey(), { cash: 10000, dep: 10000, pos: {}, orders: [] });
function pfValue(p) { let v = 0; for (const [s, x] of Object.entries(p.pos)) v += x.q * (SAI.price(s) ?? x.c); return v }
function trade(sym, side, amt) {
  const p = pf(), px = SAI.price(sym), a = +amt; if (!px) return 'No price available yet.'; if (!(a > 0)) return 'Enter an amount.';
  const q = a / px, x = p.pos[sym] || { q: 0, c: 0 };
  if (side === 'buy') { if (a > p.cash + 1e-9) return 'Not enough paper cash.'; p.cash -= a; p.pos[sym] = { q: x.q + q, c: (x.q * x.c + a) / (x.q + q) } }
  else { if (q > x.q + 1e-9) return 'You do not hold that much.'; p.cash += a; x.q -= q; if (x.q < 1e-9) delete p.pos[sym]; else p.pos[sym] = x }
  p.orders.unshift({ t: Date.now(), sym, side, q, p: px, amt: a }); p.orders = p.orders.slice(0, 50); LS.set(pfKey(), p); return null;
}
function tradeCard(sym) {
  const u = me(), p = u && pf(), x = p?.pos[sym], a = SAI.asset(sym);
  return `<div class="card rise" style="--i:3"><div class="row"><b class="serif" style="font-size:17px">Trade</b><span class="paperbadge">◆ Paper trading · simulated</span></div>
  <div class="note" style="margin:6px 0 10px">${u ? (x ? `You hold <b>${x.q.toPrecision(5)} ${sym}</b> ≈ <b class="sens" id="held">${F().usd(x.q * a.p)}</b> (avg ${F().usd(x.c)}).` : 'No position yet.') + ` Paper cash <b class="sens">${F().usd(p.cash)}</b>.` : 'Sign in (free, on this device) to start paper trading.'} No broker, no real orders.</div>
  <div class="row" style="gap:10px"><button class="btn gold" data-trade="buy">Buy</button><button class="btn ghost" data-trade="sell" ${x ? '' : 'disabled'}>Sell</button></div></div>`;
}
function tradeSheet(sym, side) {
  const u = me(); if (!u) { closeSheet(); A().S.tab = 'prof'; A().closeDetail(); $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === 'prof')); A().render(); return toast('Sign in to paper trade') }
  const a = SAI.asset(sym), p = pf(), x = p.pos[sym], max = side === 'buy' ? p.cash : (x ? x.q * a.p : 0), closed = a.kind === 'stock';
  const d = sheet(`<div class="paperbadge" style="margin-bottom:8px">◆ Paper trading · simulated — no real money, no broker</div><h3 class="serif">${side === 'buy' ? 'Buy' : 'Sell'} ${sym}</h3>
   <div class="note">Fills instantly at the last price shown (${F().usd(a.p)}).${closed ? ' US stock quotes are delayed or last close — fills at that price.' : ''}</div>
   <label class="lab">Amount (USD)</label><input class="in" id="tamt" inputmode="decimal" placeholder="0.00" autocomplete="off"><div class="tf" style="margin:8px 0">${[25, 50, 100].map(k => `<button data-tpct="${k}">${k === 100 ? 'Max' : k + '%'}</button>`).join('')}</div>
   <div class="note" id="tprev">Available: ${F().usd(max)}</div><div class="err" id="terr"></div><button class="btn gold" id="tgo">Confirm paper ${side}</button>`);
  const inp = $('#tamt', d), upd = () => { const v = +inp.value; $('#tprev', d).textContent = v > 0 ? `≈ ${(v / a.p).toPrecision(5)} ${sym} · available ${F().usd(max)}` : 'Available: ' + F().usd(max) };
  inp.oninput = upd; d.onclick = e => { const k = e.target.closest('[data-tpct]'); if (k) { inp.value = (max * k.dataset.tpct / 100).toFixed(2); upd() } if (e.target.closest('[data-sheet-x]')) closeSheet() };
  $('#tgo', d).onclick = () => { const er = trade(sym, side, inp.value); if (er) return $('#terr', d).textContent = er; closeSheet(); toast(`Paper ${side} filled: ${sym}`); A().tap(); SAI.refreshTrade() };
}
SAI.refreshTrade = () => { const t = $('#atrade'); if (t && SAI.M.cur) t.innerHTML = tradeCard(SAI.M.cur) };
SAI.tradeCard = tradeCard;

function portView(base) {
  const u = me(); let h = '';
  if (!u) h += `<div class="card gold facet rise" style="text-align:center">${mascot(88)}<h3 class="serif">Paper portfolio</h3><div class="note">Sign in to practise with $10,000 of simulated cash. Holdings are saved per user on this device.</div><button class="btn gold" data-goprof>Sign in / Sign up</button></div>`;
  else h += `<div id="pfbox">${pfHTML()}</div>`;
  return h + `<h2>Stock AI strategy <small>paper results from the scanner</small></h2>` + base();
}
function pfHTML() {
  const p = pf(), v = pfValue(p), tot = p.cash + v, pl = tot - p.dep, F_ = F();
  const rows = Object.entries(p.pos).map(([s, x]) => { const a = SAI.asset(s), val = x.q * (a?.p ?? x.c), g = (a?.p / x.c - 1) * 100; return `<div class="card item press" data-open="${s}"><div class="l"><div class="t">${s}</div><div class="s">${x.q.toPrecision(4)} @ ${F_.usd(x.c)}</div></div><div class="r"><b class="sens">${F_.usd(val)}</b><span class="${F_.cls(g)}">${F_.pct(g)}</span></div></div>` }).join('');
  const ord = p.orders.slice(0, 8).map(o => `<tr><td><b class="${o.side === 'buy' ? 'up' : 'down'}">${o.side.toUpperCase()}</b> ${o.sym}<br><span class="mut" style="font-size:11.5px">${new Date(o.t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></td><td>${F_.usd(o.amt)}<br><span class="mut" style="font-size:11.5px">@ ${F_.usd(o.p)}</span></td></tr>`).join('');
  return `<div class="card gold facet rise"><div class="row"><span class="eyebrow">Paper portfolio</span><span class="paperbadge">◆ Simulated</span></div><div class="sens" style="font:600 34px var(--font-display);margin:6px 0">${F_.usd(tot)}</div>
   <div class="${F_.cls(pl)}" style="font-weight:600"><span class="sens">${pl >= 0 ? '+' : '−'}$${Math.abs(pl).toFixed(2)}</span> <small>vs $${p.dep.toLocaleString()} start</small></div>
   <div class="lv"><div><small>Cash</small><b class="sens">${F_.usd(p.cash)}</b></div><div><small>Invested</small><b class="sens">${F_.usd(v)}</b></div><div><small>Assets</small><b>${Object.keys(p.pos).length}</b></div></div></div>
   <h2>Holdings</h2>${rows || '<div class="note">No holdings yet — open any tile on Markets and tap Buy.</div>'}
   ${ord ? `<h2>Recent paper orders</h2><div class="card"><table class="tbl">${ord}</table></div>` : ''}`;
}
SAI.portTick = () => { const b = $('#pfbox'); if (b && me() && !document.hidden) { const y = b.innerHTML, n = pfHTML(); if (y !== n) b.innerHTML = n } };

/* ---------- auth ---------- */
const field = (id, label, type = 'text', ac = 'off') => `<label class="lab" for="${id}">${label}</label><input class="in" id="${id}" type="${type}" autocomplete="${ac}" autocapitalize="none" spellcheck="false">`;
const demoBanner = c => `<div class="demo">DEMO email — nothing was sent. Your code is <b>${c}</b>. Accounts live only on this device.</div>`;
function authView() {
  const m = msg; msg = '';
  if (pend) return `<div class="card gold facet rise">${mascot(80)}<h3 class="serif" style="text-align:center">${pend.purpose === 'reset' ? 'Reset password' : 'Verify your email'}</h3>${demoBanner(pend.code)}
   ${field('acode', '6-digit code', 'text', 'one-time-code')}${pend.purpose === 'reset' ? field('anew', 'New password (8+ characters)', 'password', 'new-password') : ''}<div class="err">${m}</div>
   <button class="btn gold" data-auth="finish">${pend.purpose === 'reset' ? 'Set new password' : 'Verify'}</button><button class="btn link" data-auth="resend">Send a new code</button><button class="btn link" data-auth="cancel">Cancel</button></div>`;
  return `<div class="card gold facet rise" style="text-align:center">${mascot(96)}<div class="eyebrow" style="margin-top:6px">venture world guarded by</div><h1 style="font-size:34px;margin:4px 0 2px">Stock&nbsp;AI</h1><div class="note">Free on-device account. Demo: no server, no email service.</div></div>
  <div class="card rise" style="--i:1"><div class="seg"><button data-authmode="in" class="${authMode === 'in' ? 'on' : ''}">Sign in</button><button data-authmode="up" class="${authMode === 'up' ? 'on' : ''}">Sign up</button></div>
  ${authMode === 'up' ? field('aname', 'Name', 'text', 'name') : ''}${field('aemail', 'Email', 'email', 'email')}${field('apw', authMode === 'up' ? 'Password (8+ characters)' : 'Password', 'password', authMode === 'up' ? 'new-password' : 'current-password')}<div class="err">${m}</div>
  <button class="btn gold" data-auth="${authMode === 'up' ? 'signup' : 'signin'}">${authMode === 'up' ? 'Create account' : 'Sign in'}</button>${authMode === 'in' ? '<button class="btn link" data-auth="forgot">Forgot password?</button>' : ''}</div>`;
}
async function authAct(a) {
  const val = id => ($('#' + id)?.value || '').trim(), U = users(), e = val('aemail').toLowerCase(), rerender = () => A().render(false);
  if (a === 'cancel') { pend = null; return rerender() }
  if (a === 'signup') {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { msg = 'Enter a valid email.'; return rerender() } if ($('#apw').value.length < 8) { msg = 'Password must be 8+ characters.'; return rerender() } if (U[e]) { msg = 'That email already has an account on this device.'; return rerender() }
    const salt = crypto.getRandomValues(new Uint8Array(16)); U[e] = { id: b64(crypto.getRandomValues(new Uint8Array(9))).replace(/[^a-z0-9]/gi, 'x'), name: val('aname') || e.split('@')[0], salt: b64(salt), hash: await hash($('#apw').value, salt), verified: false, created: Date.now() }; saveUsers(U);
    pend = { email: e, code: code6(), purpose: 'verify' }; return rerender();
  }
  if (a === 'signin') {
    const u = U[e]; if (!u || await hash($('#apw').value, unb64(u.salt)) !== u.hash) { msg = 'Wrong email or password.'; return rerender() }
    if (!u.verified) { pend = { email: e, code: code6(), purpose: 'verify' }; return rerender() } LS.set('sai.session', e); toast('Signed in'); return rerender();
  }
  if (a === 'forgot') { if (!U[e]) { msg = 'Enter your account email above first.'; return rerender() } pend = { email: e, code: code6(), purpose: 'reset' }; return rerender() }
  if (a === 'resend') { pend.code = code6(); return rerender() }
  if (a === 'finish') {
    if (val('acode') !== pend.code) { msg = 'Wrong code.'; return rerender() } const u = U[pend.email];
    if (pend.purpose === 'reset') { const n = $('#anew').value; if (n.length < 8) { msg = 'New password must be 8+ characters.'; return rerender() } const s = crypto.getRandomValues(new Uint8Array(16)); u.salt = b64(s); u.hash = await hash(n, s); saveUsers(U); toast('Password updated — sign in'); pend = null; authMode = 'in'; return rerender() }
    u.verified = true; saveUsers(U); LS.set('sai.session', pend.email); pend = null; toast('Email verified — welcome'); return rerender();
  }
}

/* ---------- profile ---------- */
const gcv = () => `<div class="card facet rise" style="text-align:center"><img src="icons/gcv-logo.png" alt="Guardian Crest Ventures" width="220" style="max-width:70%;height:auto"><div class="note">Stock AI is part of the Guardian Crest Ventures family — <i>Wealth, guarded by intelligence.</i></div></div>`;
function profView(about) {
  const u = me(); if (!u) return authView() + gcv() + `<div class="card rise" style="--i:2">${privacyRows(false)}</div>`;
  const pr = prefs();
  return `<div class="card gold facet rise" style="text-align:center">${mascot(92)}<h3 class="serif" style="font-size:24px;margin:4px 0">${esc(u.name)}</h3><div class="mut">${esc(u.email)}</div><div style="margin-top:8px"><span class="badge">${u.verified ? '✓ Email verified (demo)' : 'Unverified'}</span> <span class="badge">Explorer</span></div><div class="note">Member since ${new Date(u.created).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })} · on-device account</div></div>
  <div class="card rise" style="--i:1"><div class="row"><div><b class="serif" style="font-size:17px">◆ Membership</b><div class="note" style="margin:2px 0 0">Guardian Crest tiers — demo, UI only</div></div><button class="btn gold sm" data-sheet="member">View</button></div></div>
  <h2>Account</h2><div class="card rise" style="--i:2"><button class="btn ghost" data-sheet="chpw">Change password</button><button class="btn ghost" data-act2="signout">Sign out</button><button class="btn danger" data-sheet="delacct">Delete account &amp; all local data…</button></div>
  <h2>Privacy</h2><div class="card rise" style="--i:3">${privacyRows(true)}</div>
  <h2>Real-money &amp; publishing</h2><div class="card rise" style="--i:4"><div class="row"><span>Real-money trading</span><button class="btn ghost sm" disabled>Pending compliance</button></div><div class="row" style="margin-top:8px"><span>Store publishing</span><button class="btn ghost sm" disabled>Pending compliance</button></div><div class="note">Disabled by flag (<code>COMPLIANCE</code> in account.js). The app is paper-only until legal review.</div></div>
  <h2>About</h2>${gcv()}${about()}`;
}
const tog = (k, label, on) => `<div class="row tg"><span>${label}</span><button class="sw ${on ? 'on' : ''}" data-pref="${k}" role="switch" aria-checked="${on}"><i></i></button></div>`;
function privacyRows(inn) {
  const p = prefs();
  return tog('hide', 'Hide balances (blur amounts)', p.hide) + tog('cover', 'Privacy screen (cover app in app switcher)', p.cover) +
    `<div class="note">No analytics, no ads, no tracking cookies of our own. The TradingView chart widget loads from tradingview.com when you open an asset.</div><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn ghost sm" data-act2="export">Export my data</button><button class="btn ghost sm" data-sheet="policy">Privacy policy</button><button class="btn danger sm" data-sheet="clearall">Clear all data</button></div>`;
}
function applyPrefs() { const p = prefs(); document.body.classList.toggle('hidebal', p.hide) }
function exportData() {
  const u = me(), out = { exported: new Date().toISOString(), note: 'Demo on-device data. Password hash omitted.', account: u && { email: u.email, name: u.name, verified: u.verified, created: u.created }, paperPortfolio: u ? pf() : null, watchlist: LS.get('sai.watch', null), prefs: prefs() };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })); a.download = 'stock-ai-my-data.json'; document.body.appendChild(a); a.click(); a.remove(); toast('Exported to your downloads');
}
const wipe = (all, email) => { if (email) { const U = users(), u = U[email]; if (u) { LS.del('sai.pf.' + u.id); delete U[email]; saveUsers(U) } LS.del('sai.session') } if (all) Object.keys(localStorage).filter(k => k.startsWith('sai.')).forEach(k => LS.del(k)); location.reload() };
const POLICY = `<h3 class="serif">Privacy policy</h3><div class="pol"><p><b>What this app stores.</b> Only on this device: your demo account (email, name, salted PBKDF2 password hash), your simulated paper portfolio, your watchlist and your privacy settings. Nothing is sent to us — there is no server.</p><p><b>What it fetches.</b> Public market data: Coinbase Exchange (crypto), a delayed stock-quote file from GitHub, and the TradingView chart widget. Those services see your IP address like any website would; TradingView may set its own cookies inside its chart.</p><p><b>No tracking.</b> No analytics, advertising IDs or fingerprinting. Membership/card form is a demo: card fields are never read, stored or sent.</p><p><b>Your controls.</b> Export your data, sign out, delete your account, or clear all data from Profile → Privacy. Deleting removes everything listed above.</p><p><b>Not financial advice.</b> Paper trading only. Prices may be delayed. Past or simulated results do not predict future returns.</p><p class="mut">Guardian Crest Ventures · demo build, not legal advice.</p></div>`;
function memberSheet() {
  const T = [['Explorer', 'Free', 'Markets map, paper trading, watchlist'], ['Guardian', '$29 / mo', 'Alerts, deeper Stock AI scores'], ['Sovereign ◆ Diamond', '$99 / mo', 'Priority research, concierge review']];
  const d = sheet(`<div class="demobig">DEMO — no real charges</div><h3 class="serif">◆ Membership tiers</h3><div class="note">Mockup only. Nothing is purchased, sent, stored or logged.</div>
  <div class="tiers">${T.map((t, i) => `<button class="tier ${i === 2 ? 'dia' : ''} ${i === 0 ? 'on' : ''}" data-tier="${i}"><b>${t[0]}</b><span>${t[1]}</span><small>${t[2]}</small></button>`).join('')}</div>
  <form id="cardform" autocomplete="off" novalidate><label class="lab">Card number</label><input class="in" inputmode="numeric" autocomplete="off" placeholder="0000 0000 0000 0000" maxlength="19"><label class="lab">Name on card</label><input class="in" autocomplete="off">
  <div class="row" style="gap:10px"><div style="flex:1"><label class="lab">Expiry</label><input class="in" autocomplete="off" placeholder="MM/YY" maxlength="5"></div><div style="flex:1"><label class="lab">CVC</label><input class="in" autocomplete="off" inputmode="numeric" maxlength="4" type="password"></div></div>
  <button class="btn gold" type="submit">Start membership (demo)</button></form><div class="demo" id="mdone" style="display:none"></div>`, 'tall');
  const f = $('#cardform', d); d.addEventListener('click', e => { const t = e.target.closest('[data-tier]'); if (t) $$('.tier', d).forEach(b => b.classList.toggle('on', b === t)) });
  f.addEventListener('submit', e => { e.preventDefault(); const tier = $('.tier.on b', d).textContent; f.reset(); $$('input', f).forEach(i => { i.value = '' }); const m = $('#mdone', d); m.style.display = 'block'; m.innerHTML = `Demo confirmation: “${esc(tier)}” selected. <b>Nothing was charged and no card data was read, saved or sent.</b>` });
}
function pwSheet() {
  const d = sheet(`<h3 class="serif">Change password</h3>${field('cp0', 'Current password', 'password', 'current-password')}${field('cp1', 'New password (8+ characters)', 'password', 'new-password')}<div class="err" id="cperr"></div><button class="btn gold" id="cpgo">Update password</button>`);
  $('#cpgo', d).onclick = async () => { const U = users(), u = me(), n = $('#cp1', d).value; if (await hash($('#cp0', d).value, unb64(u.salt)) !== u.hash) return $('#cperr', d).textContent = 'Current password is wrong.'; if (n.length < 8) return $('#cperr', d).textContent = '8+ characters please.'; const s = crypto.getRandomValues(new Uint8Array(16)); U[u.email].salt = b64(s); U[u.email].hash = await hash(n, s); saveUsers(U); closeSheet(); toast('Password changed') };
}
function delSheet() {
  const d = sheet(`<h3 class="serif">Delete account</h3><div class="note">Removes your account, paper portfolio and sign-in from this device. This cannot be undone.</div>${field('dpw', 'Confirm password', 'password', 'current-password')}<div class="err" id="dperr"></div><button class="btn danger" id="dgo">Delete everything</button>`);
  $('#dgo', d).onclick = async () => { const u = me(); if (await hash($('#dpw', d).value, unb64(u.salt)) !== u.hash) return $('#dperr', d).textContent = 'Password is wrong.'; wipe(false, u.email) };
}
function clearSheet() { const d = sheet(`<h3 class="serif">Clear all data</h3><div class="note">Deletes every account, portfolio, watchlist and setting stored by Stock AI on this device, then reloads.</div><button class="btn danger" id="cgo">Clear everything</button>`); $('#cgo', d).onclick = () => wipe(true) }

document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('[data-sheet-x]')) return closeSheet();
  let x;
  if ((x = t.closest('[data-trade]')) && !x.disabled) return tradeSheet(SAI.M.cur, x.dataset.trade);
  if (t.closest('[data-goprof]')) { A().S.tab = 'prof'; $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === 'prof')); return A().render() }
  if ((x = t.closest('[data-authmode]'))) { authMode = x.dataset.authmode; return A().render(false) }
  if ((x = t.closest('[data-auth]'))) return authAct(x.dataset.auth);
  if ((x = t.closest('[data-pref]'))) { const p = prefs(); p[x.dataset.pref] = !p[x.dataset.pref]; LS.set('sai.prefs', p); applyPrefs(); return A().render(false) }
  if ((x = t.closest('[data-sheet]'))) { const k = x.dataset.sheet; return k === 'member' ? memberSheet() : k === 'chpw' ? pwSheet() : k === 'delacct' ? delSheet() : k === 'clearall' ? clearSheet() : sheet(POLICY, 'tall') }
  if ((x = t.closest('[data-act2]'))) { const k = x.dataset.act2; if (k === 'signout') { LS.del('sai.session'); toast('Signed out'); A().render(false) } else if (k === 'export') exportData() }
}, true);
document.addEventListener('visibilitychange', () => { document.body.classList.toggle('covered', document.hidden && prefs().cover) });
window.addEventListener('pagehide', () => { if (prefs().cover) document.body.classList.add('covered') }); window.addEventListener('pageshow', () => document.body.classList.remove('covered'));

Object.assign(window.SAI, { portView, profView, afterTab() {} }); applyPrefs();
})();
