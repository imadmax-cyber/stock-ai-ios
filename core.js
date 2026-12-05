/* Pure logic shared by the app and the unit tests (node test/unit.test.js). No DOM, no storage. */
(function (root) {
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function hash(pw, salt, iterations = 150000) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']); return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, k, 256)) }
  async function newCred(pw) { const s = crypto.getRandomValues(new Uint8Array(16)); return { salt: b64(s), hash: await hash(pw, s) } }
  async function checkCred(pw, u) { return !!u && typeof pw === 'string' && await hash(pw, unb64(u.salt)) === u.hash }
  const validEmail = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e || ''), validPw = p => typeof p === 'string' && p.length >= 8, validPin = p => /^\d{4,6}$/.test(p || '');
  const code6 = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  const newPf = () => ({ cash: 10000, dep: 10000, pos: {}, orders: [] });
  /* returns {pf, err}; never mutates the input */
  function trade(pf0, sym, side, amt, px, now = Date.now()) {
    const a = +amt; if (!(px > 0)) return { pf: pf0, err: 'No price available yet.' }; if (!(a > 0) || !isFinite(a)) return { pf: pf0, err: 'Enter an amount.' };
    const pf = JSON.parse(JSON.stringify(pf0)), q = a / px, x = pf.pos[sym] || { q: 0, c: 0 };
    if (side === 'buy') { if (a > pf.cash + 1e-9) return { pf: pf0, err: 'Not enough paper cash.' }; pf.cash = +(pf.cash - a).toFixed(8); pf.pos[sym] = { q: x.q + q, c: (x.q * x.c + a) / (x.q + q) } }
    else if (side === 'sell') { if (q > x.q * (1 + 1e-9)) return { pf: pf0, err: 'You do not hold that much.' }; pf.cash = +(pf.cash + a).toFixed(8); x.q -= q; if (x.q < 1e-9 || x.q * px < 0.005) delete pf.pos[sym]; else pf.pos[sym] = x }
    else return { pf: pf0, err: 'Bad side.' };
    pf.orders.unshift({ t: now, sym, side, q, p: px, amt: a }); pf.orders = pf.orders.slice(0, 50); return { pf, err: null };
  }
  const value = (pf, priceOf) => Object.entries(pf.pos).reduce((v, [s, x]) => v + x.q * (priceOf(s) ?? x.c), 0);
  const rr = p => { const e = p.entry ?? p.price; return (p.target - e) / (e - p.stop) };
  const alertHit = (al, px) => px != null && (al.op === '>' ? px >= al.px : px <= al.px);
  function moveItem(arr, i, d) { const j = i + d; if (j < 0 || j >= arr.length) return arr.slice(); const a = arr.slice();[a[i], a[j]] = [a[j], a[i]]; return a }
  function search(list, q) { q = (q || '').trim().toLowerCase(); if (!q) return []; return list.filter(a => a.sym.toLowerCase().startsWith(q) || a.name.toLowerCase().includes(q)).sort((a, b) => (b.sym.toLowerCase() === q) - (a.sym.toLowerCase() === q) || (b.sym.toLowerCase().startsWith(q)) - (a.sym.toLowerCase().startsWith(q))).slice(0, 20) }
  root.SAI_CORE = { b64, unb64, hash, newCred, checkCred, validEmail, validPw, validPin, code6, newPf, trade, value, rr, alertHit, moveItem, search };
  if (typeof module !== 'undefined') module.exports = root.SAI_CORE;
})(typeof window !== 'undefined' ? window : globalThis);
