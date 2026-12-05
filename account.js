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
const C = window.SAI_CORE;
const sess = () => { const v = LS.get('sai.session', null); return typeof v === 'string' ? { e: v, v: 0 } : v };
const me = () => { const s_ = sess(), u = s_ && users()[s_.e]; return u && (u.sv || 0) === s_.v ? { email: s_.e, ...u } : null };
const startSession = e => LS.set('sai.session', { e, v: users()[e]?.sv || 0 });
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
const pf = () => LS.get(pfKey(), C.newPf());
const pfValue = p => C.value(p, SAI.price);
function trade(sym, side, amt) { const r = C.trade(pf(), sym, side, amt, SAI.price(sym)); if (!r.err) LS.set(pfKey(), r.pf); return r.err }
function tradeCard(sym) {
  const u = me(), p = u && pf(), x = p?.pos[sym], a = SAI.asset(sym);
  return `<div class="card rise" style="--i:3"><div class="row"><b class="serif" style="font-size:17px">Trade</b><span class="paperbadge">◆ Paper trading · simulated</span></div>
  <div class="note" style="margin:6px 0 10px">${u ? (x ? `You hold <b>${x.q.toPrecision(5)} ${sym}</b> ≈ <b class="sens" id="held">${F().usd(x.q * a.p)}</b> (avg ${F().usd(x.c)}).` : 'No position yet.') + ` Paper cash <b class="sens">${F().usd(p.cash)}</b>.` : 'Sign in (free, on this device) to start paper trading.'} No broker, no real orders.</div>
  <div class="row" style="gap:10px"><button class="btn gold" data-trade="buy">Buy</button><button class="btn ghost" data-trade="sell" ${x ? '' : 'disabled'}>Sell</button></div></div>`;
}
function tradeSheet(sym, side) {
  const u = me(); if (!u) { closeSheet(); A().S.tab = 'prof'; A().closeDetail(); $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === 'prof')); A().render(); return toast('Sign in to paper trade') }
  const a = SAI.asset(sym), p = pf(), x = p.pos[sym], max = side === 'buy' ? p.cash : (x ? x.q * a.p : 0), closed = a.kind === 'stock';
  const d = sheet(`<div class="paperbadge" style="margin:0 34px 8px 0;display:inline-block;white-space:normal">◆ Paper trading · simulated — no real money, no broker</div><h3 class="serif">${side === 'buy' ? 'Buy' : 'Sell'} ${sym}</h3>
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
    if (!C.validEmail(e)) { msg = 'Enter a valid email.'; return rerender() } if ($('#apw').value.length < 8) { msg = 'Password must be 8+ characters.'; return rerender() } if (U[e]) { msg = 'That email already has an account on this device.'; return rerender() }
    const salt = crypto.getRandomValues(new Uint8Array(16)); U[e] = { id: b64(crypto.getRandomValues(new Uint8Array(9))).replace(/[^a-z0-9]/gi, 'x'), name: val('aname') || e.split('@')[0], salt: b64(salt), hash: await hash($('#apw').value, salt), verified: false, created: Date.now() }; saveUsers(U);
    pend = { email: e, code: code6(), purpose: 'verify' }; return rerender();
  }
  if (a === 'signin') {
    const u = U[e]; if (!u || await hash($('#apw').value, unb64(u.salt)) !== u.hash) { msg = 'Wrong email or password.'; return rerender() }
    if (!u.verified) { pend = { email: e, code: code6(), purpose: 'verify' }; return rerender() } startSession(e); toast('Signed in'); return rerender();
  }
  if (a === 'forgot') { if (!U[e]) { msg = 'Enter your account email above first.'; return rerender() } pend = { email: e, code: code6(), purpose: 'reset' }; return rerender() }
  if (a === 'resend') { pend.code = code6(); return rerender() }
  if (a === 'finish') {
    if (val('acode') !== pend.code) { msg = 'Wrong code.'; return rerender() } const u = U[pend.email];
    if (pend.purpose === 'reset') { const n = $('#anew').value; if (n.length < 8) { msg = 'New password must be 8+ characters.'; return rerender() } const s = crypto.getRandomValues(new Uint8Array(16)); u.salt = b64(s); u.hash = await hash(n, s); saveUsers(U); toast('Password updated — sign in'); pend = null; authMode = 'in'; return rerender() }
    u.verified = true; saveUsers(U); startSession(pend.email); pend = null; toast('Email verified — welcome'); return rerender();
  }
}

/* ---------- profile ---------- */
const gcv = () => `<div class="card facet rise" style="text-align:center"><img src="icons/gcv-logo.png" alt="Guardian Crest Ventures" width="220" style="max-width:70%;height:auto"><div class="note">Stock AI is part of the Guardian Crest Ventures family — <i>Wealth, guarded by intelligence.</i></div></div>`;
function profView(about) {
  const u = me(); if (!u) return authView() + gcv() + `<div class="card rise" style="--i:2">${privacyRows(false)}</div>`;
  const pr = prefs();
  return `<div class="card gold facet rise" style="text-align:center">${mascot(92)}<h3 class="serif" style="font-size:24px;margin:4px 0">${esc(u.name)}</h3><div class="mut">${esc(u.email)}</div><div style="margin-top:8px"><span class="badge">${u.verified ? '✓ Email verified (demo)' : 'Unverified'}</span> <span class="badge">Explorer</span></div><div class="note">Member since ${new Date(u.created).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })} · on-device account</div></div>
  <div class="card rise" style="--i:1"><div class="row"><div><b class="serif" style="font-size:17px">◆ Membership</b><div class="note" style="margin:2px 0 0">Guardian Crest tiers — demo, UI only</div></div><button class="btn gold sm" data-sheet="member">View</button></div></div>
  <h2>Account</h2><div class="card rise" style="--i:2"><button class="btn ghost" data-sheet="edit">Edit profile</button><button class="btn ghost" data-sheet="security">Security &amp; app lock</button><button class="btn ghost" data-act2="signout">Sign out</button><button class="btn danger" data-sheet="delacct">Delete account &amp; all local data…</button></div>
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
/* ---------- edit profile / security / app lock ---------- */
function editSheet() {
  const u = me(); let pc = null;
  const d = sheet(`<h3 class="serif">Edit profile</h3>${field('ename', 'Name', 'text', 'name')}${field('eemail', 'Email', 'email', 'email')}<div id="ecode"></div><div class="err" id="eerr"></div><button class="btn gold" id="ego">Save</button>`);
  $('#ename', d).value = u.name; $('#eemail', d).value = u.email;
  $('#ego', d).onclick = () => {
    const U = users(), n = $('#ename', d).value.trim(), e = $('#eemail', d).value.trim().toLowerCase(), err = $('#eerr', d);
    if (!n) return err.textContent = 'Name cannot be empty.'; if (!C.validEmail(e)) return err.textContent = 'Enter a valid email.';
    if (e !== u.email) {
      if (U[e]) return err.textContent = 'That email already has an account on this device.';
      if (!pc || pc.e !== e) { pc = { e, code: C.code6() }; $('#ecode', d).innerHTML = demoBanner(pc.code) + field('ecv', 'Code sent to the new email', 'text', 'one-time-code'); return err.textContent = 'Enter the code to confirm the new email.' }
      if ($('#ecv', d).value.trim() !== pc.code) return err.textContent = 'Wrong code.';
      U[e] = { ...U[u.email], name: n }; delete U[u.email]; saveUsers(U); startSession(e);
    } else { U[u.email].name = n; saveUsers(U) }
    closeSheet(); toast('Profile saved'); A().render(false);
  };
}
const lockCfg = () => LS.get('sai.lock', null);
function securitySheet() {
  const L = lockCfg();
  const d = sheet(`<h3 class="serif">Security</h3><button class="btn ghost" data-sheet="chpw">Change password</button><button class="btn ghost" id="sall">Sign out of all sessions</button><div class="note">Ends every session for this account (all tabs and the installed app on this device). Accounts are on-device only, so there are no other devices to sign out.</div>
  <h2>App lock</h2>${L ? `<div class="note">Passcode lock is <b>on</b>. The app locks on launch and after 60 s in the background.</div><button class="btn danger" id="loff">Turn off passcode</button>` : `${field('pin1', 'New passcode (4–6 digits)', 'password', 'off')}${field('pin2', 'Repeat passcode', 'password', 'off')}<div class="err" id="perr"></div><button class="btn gold" id="lon">Turn on passcode lock</button>`}
  <div class="note">Face ID: in the native iOS build this can use a biometric plugin (e.g. a Capacitor biometric-auth plugin + NSFaceIDUsageDescription, already in Info.plist). The web app uses this passcode.</div>`);
  $('#sall', d).onclick = () => { const U = users(), u = me(); U[u.email].sv = (U[u.email].sv || 0) + 1; saveUsers(U); closeSheet(); toast('Signed out of all sessions'); A().render(false) };
  if (L) $('#loff', d).onclick = () => { LS.del('sai.lock'); closeSheet(); toast('Passcode lock off') };
  else { $$('#pin1,#pin2', d).forEach(i => i.setAttribute('inputmode', 'numeric')); $('#lon', d).onclick = async () => { const a = $('#pin1', d).value, b = $('#pin2', d).value; if (!C.validPin(a)) return $('#perr', d).textContent = 'Use 4 to 6 digits.'; if (a !== b) return $('#perr', d).textContent = 'Passcodes do not match.'; const s_ = crypto.getRandomValues(new Uint8Array(16)); LS.set('sai.lock', { salt: C.b64(s_), hash: await C.hash(a, s_, 50000), len: a.length }); closeSheet(); toast('Passcode lock on') } }
}
let pinBuf = '', hiddenAt = 0;
function showLock() {
  const L = lockCfg(); if (!L || $('#lock')) return; pinBuf = '';
  const d = document.createElement('div'); d.id = 'lock'; d.innerHTML = `${mascot(90)}<div class="eyebrow" style="margin-top:6px">venture world guarded by</div><h1 style="font-size:30px;margin:4px 0 14px">Stock&nbsp;AI</h1><div class="pdots">${'<i></i>'.repeat(L.len)}</div><div class="err" id="lerr"></div>
   <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button data-pin="${k}">${k}</button>`).join('')}</div><button class="btn link" data-sheet="clearall" id="lforgot">Forgot passcode? Clear all data</button>`;
  $('#app').appendChild(d);
}
async function pinKey(k) {
  const L = lockCfg(), d = $('#lock'); if (!L || !d) return; pinBuf = k === '⌫' ? pinBuf.slice(0, -1) : (pinBuf + k).slice(0, L.len); A().tap();
  $$('.pdots i', d).forEach((i, n) => i.classList.toggle('on', n < pinBuf.length));
  if (pinBuf.length === L.len) { const ok = await C.hash(pinBuf, C.unb64(L.salt), 50000) === L.hash; if (ok) { d.remove(); toast('Unlocked') } else { pinBuf = ''; $('#lerr', d).textContent = 'Wrong passcode'; $$('.pdots i', d).forEach(i => i.classList.remove('on')); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake') } }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else if (hiddenAt && Date.now() - hiddenAt > 60000) showLock() });

/* ---------- offline + iOS install prompt ---------- */
function netBanner() { let b = $('#netb'); if (navigator.onLine) { b?.remove(); return } if (!b) { b = document.createElement('div'); b.id = 'netb'; b.textContent = 'Offline — showing last saved data. Live prices resume when you reconnect.'; $('#app').insertBefore(b, $('#view')) } }
addEventListener('online', netBanner); addEventListener('offline', netBanner);
function installPrompt() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!ios || standalone || window.Capacitor || LS.get('sai.noinstall', false)) return;
  const b = document.createElement('div'); b.id = 'installb'; b.innerHTML = `<svg width="34" height="34"><use href="#crest"/></svg><div><b>Install Stock AI</b><br>Tap <span class="gold-t">Share</span> → <span class="gold-t">Add to Home Screen</span> for full-screen, offline use.</div><button data-noinstall aria-label="Dismiss">×</button>`; $('#app').appendChild(b);
}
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
  const pk = t.closest('[data-pin]'); if (pk) return pinKey(pk.dataset.pin);
  if (t.closest('[data-noinstall]')) { LS.set('sai.noinstall', true); return $('#installb')?.remove() }
  let x;
  if ((x = t.closest('[data-trade]')) && !x.disabled) return tradeSheet(SAI.M.cur, x.dataset.trade);
  if (t.closest('[data-goprof]')) { A().S.tab = 'prof'; $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === 'prof')); return A().render() }
  if ((x = t.closest('[data-authmode]'))) { authMode = x.dataset.authmode; return A().render(false) }
  if ((x = t.closest('[data-auth]'))) return authAct(x.dataset.auth);
  if ((x = t.closest('[data-pref]'))) { const p = prefs(); p[x.dataset.pref] = !p[x.dataset.pref]; LS.set('sai.prefs', p); applyPrefs(); return A().render(false) }
  if ((x = t.closest('[data-sheet]'))) { const k = x.dataset.sheet; return k === 'edit' ? editSheet() : k === 'security' ? securitySheet() : k === 'member' ? memberSheet() : k === 'chpw' ? pwSheet() : k === 'delacct' ? delSheet() : k === 'clearall' ? clearSheet() : sheet(POLICY, 'tall') }
  if ((x = t.closest('[data-act2]'))) { const k = x.dataset.act2; if (k === 'signout') { LS.del('sai.session'); toast('Signed out'); A().render(false) } else if (k === 'export') exportData() }
}, true);
document.addEventListener('visibilitychange', () => { document.body.classList.toggle('covered', document.hidden && prefs().cover) });
window.addEventListener('pagehide', () => { if (prefs().cover) document.body.classList.add('covered') }); window.addEventListener('pageshow', () => document.body.classList.remove('covered'));

Object.assign(window.SAI, { portView, profView, afterTab() {} }); applyPrefs(); showLock(); netBanner(); setTimeout(installPrompt, 2500);
})();
