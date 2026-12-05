const test = require('node:test'), assert = require('node:assert');
const C = require('../core.js');
test('email/password/pin validation', () => { assert.ok(C.validEmail('a@b.co')); assert.ok(!C.validEmail('a@b')); assert.ok(C.validPw('12345678')); assert.ok(!C.validPw('1234567')); assert.ok(C.validPin('1234')); assert.ok(!C.validPin('12a4')); assert.ok(!C.validPin('123')) });
test('credentials hash + verify, wrong password fails, salts differ', async () => { const a = await C.newCred('correct horse'), b = await C.newCred('correct horse'); assert.notStrictEqual(a.salt, b.salt); assert.notStrictEqual(a.hash, b.hash); assert.ok(await C.checkCred('correct horse', a)); assert.ok(!await C.checkCred('wrong horse', a)); assert.ok(!await C.checkCred('x', null)) });
test('code6 is 6 digits', () => { for (let i = 0; i < 50; i++) assert.match(C.code6(), /^\d{6}$/) });
test('buy then sell round-trip keeps cash consistent', () => {
  let { pf, err } = C.trade(C.newPf(), 'BTC', 'buy', 2500, 50000); assert.equal(err, null); assert.equal(pf.cash, 7500); assert.ok(Math.abs(pf.pos.BTC.q - 0.05) < 1e-12);
  ({ pf, err } = C.trade(pf, 'BTC', 'sell', 3000, 60000)); assert.equal(err, null); assert.equal(pf.cash, 10500); assert.equal(pf.pos.BTC, undefined); assert.equal(pf.orders.length, 2) });
test('average cost across two buys', () => { let r = C.trade(C.newPf(), 'AAPL', 'buy', 100, 100); r = C.trade(r.pf, 'AAPL', 'buy', 100, 200); assert.ok(Math.abs(r.pf.pos.AAPL.c - 133.3333333) < 1e-6) });
test('rejects overspend, oversell, bad amount, no price, bad side; input not mutated', () => {
  const p = C.newPf(), s = JSON.stringify(p);
  assert.equal(C.trade(p, 'X', 'buy', 10001, 1).err, 'Not enough paper cash.'); assert.equal(C.trade(p, 'X', 'sell', 1, 1).err, 'You do not hold that much.');
  assert.equal(C.trade(p, 'X', 'buy', -5, 1).err, 'Enter an amount.'); assert.equal(C.trade(p, 'X', 'buy', 'abc', 1).err, 'Enter an amount.'); assert.equal(C.trade(p, 'X', 'buy', 5, 0).err, 'No price available yet.'); assert.equal(C.trade(p, 'X', 'hold', 5, 1).err, 'Bad side.'); assert.equal(JSON.stringify(p), s) });
test('portfolio value uses live price, falls back to cost', () => { const r = C.trade(C.newPf(), 'ETH', 'buy', 1000, 1000); assert.equal(C.value(r.pf, () => 2000), 2000); assert.equal(C.value(r.pf, () => undefined), 1000) });
test('reward-to-risk: DPZ snapshot fails 2:1', () => { assert.ok(Math.abs(C.rr({ price: 349.86, stop: 319.93, target: 357.34 }) - 0.25) < 0.01); assert.equal(C.rr({ price: 100, stop: 95, target: 110 }), 2) });
test('alerts fire on crossing', () => { assert.ok(C.alertHit({ op: '>', px: 10 }, 10)); assert.ok(!C.alertHit({ op: '>', px: 10 }, 9.9)); assert.ok(C.alertHit({ op: '<', px: 10 }, 9)); assert.ok(!C.alertHit({ op: '<', px: 10 }, null)) });
test('watchlist reorder', () => { assert.deepEqual(C.moveItem(['a', 'b', 'c'], 0, 1), ['b', 'a', 'c']); assert.deepEqual(C.moveItem(['a', 'b'], 0, -1), ['a', 'b']) });
test('search ranks exact symbol first', () => { const L = [{ sym: 'BTC', name: 'Bitcoin' }, { sym: 'BCH', name: 'Bitcoin Cash' }, { sym: 'AAPL', name: 'Apple' }]; assert.equal(C.search(L, 'bitcoin').length, 2); assert.equal(C.search(L, 'bch')[0].sym, 'BCH'); assert.deepEqual(C.search(L, ''), []) });
