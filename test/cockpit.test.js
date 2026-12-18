// Run: node test/cockpit.test.js
// Loads the pure model script out of cockpit.html and checks the numbers the pitch relies on.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const htmlPath = path.join(__dirname, '..', 'cockpit.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const m = html.match(/<script id="model">([\s\S]*?)<\/script>/);
assert(m, 'model script block not found');
function load() { const ctx = { module: {} }; vm.createContext(ctx); vm.runInContext(m[1], ctx); return ctx.module.exports; }
const M = load();

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}

console.log('CeloVault Sign-off Cockpit: model tests');

test('lookup table matches the analysis exactly', () => {
  const expected = { 30: [64.8, 1015], 40: [64.9, 1063], 50: [65.1, 1103], 60: [65.3, 1156], 70: [65.4, 1214], 80: [65.6, 1265], 90: [65.8, 1312] };
  for (const k of Object.keys(expected)) {
    const r = M.lookup(+k);
    assert.strictEqual(r.inRange, true, k + '% should be in range');
    assert.strictEqual(r.onTime, expected[k][0], k + '% on-time');
    assert.strictEqual(r.lateAvoided, expected[k][1], k + '% late avoided');
  }
  assert.strictEqual(Object.keys(M.LOOKUP).length, 7, 'no extra lookup rows');
});

test('Tier A share is rounded to the nearest 10% before lookup', () => {
  assert.strictEqual(M.lookup(70).bucket, 70);
  assert.strictEqual(M.lookup(73.3).bucket, 70);
  assert.strictEqual(M.lookup(75).bucket, 80);
  assert.strictEqual(M.lookup(64.9).bucket, 60);
  assert.strictEqual(M.lookup(61.7).onTime, 65.3);
  assert.strictEqual(M.lookup(20).inRange, false);
  assert.strictEqual(M.lookup(96).inRange, false);
});

test('baseline on-time is 61.4% and 70% gives +4.0 pts', () => {
  assert.strictEqual(M.BASELINE_ON_TIME, 61.4);
  assert.strictEqual(M.lookup(70).uplift, 4.0);
});

test('Low / Base / High totals are exactly $149K / $313K / $525K', () => {
  const exp = { low: 149, base: 313, high: 525 };
  for (const k of Object.keys(exp)) {
    const sc = M.SCENARIOS[k];
    const v = M.value(sc.share, sc);
    assert.strictEqual(M.toK(v.total), exp[k], k + ' total was $' + M.toK(v.total) + 'K (' + v.total + ')');
  }
});

test('scenario inputs are as specified', () => {
  const S = M.SCENARIOS;
  assert.deepStrictEqual([S.low.share, S.low.rate, S.low.growth, S.low.attrition], [50, 50, 0.25, 0.05]);
  assert.deepStrictEqual([S.base.share, S.base.rate, S.base.growth, S.base.attrition], [70, 60, 0.5, 0.1]);
  assert.deepStrictEqual([S.high.share, S.high.rate, S.high.growth, S.high.attrition], [80, 70, 1.0, 0.15]);
  assert.strictEqual(M.ANALYST_HOURS, 2550);
  assert.strictEqual(M.CUSTOMER_VALUE, 1258);
});

test('value line items match the deck (base: $107K / $54K / 121 customers $152K)', () => {
  const v = M.value(70, M.SCENARIOS.base);
  assert.strictEqual(M.toK(v.analyst), 107);
  assert.strictEqual(M.toK(v.hires), 54);
  assert.strictEqual(v.kept, 121);
  assert.strictEqual(M.toK(v.keptValue), 152);
  assert.strictEqual(M.value(50, M.SCENARIOS.low).kept, 55);
  assert.strictEqual(M.value(80, M.SCENARIOS.high).kept, 190);
});

const cases = M.generate();

test('queue has 40-60 cases and is identical on every load (fixed seed)', () => {
  assert(cases.length >= 40 && cases.length <= 60, 'size ' + cases.length);
  const again = load().generate();
  assert.strictEqual(JSON.stringify(again), JSON.stringify(cases));
});

test('application IDs look like APP-YY-NNNNNN and are unique', () => {
  const ids = cases.map(c => c.id);
  ids.forEach(id => assert(/^APP-\d{2}-\d{6}$/.test(id), id));
  assert.strictEqual(new Set(ids).size, ids.length);
});

test('Tier A is 65-75% under the default rules (and ~70/18/12 overall)', () => {
  const s = M.summarize(cases, M.DEFAULT_RULES);
  assert(s.shareA >= 65 && s.shareA <= 75, 'Tier A ' + s.shareA.toFixed(1) + '%');
  const pB = s.B / s.total * 100, pC = s.C / s.total * 100;
  assert(pB >= 14 && pB <= 22, 'Tier B ' + pB.toFixed(1) + '%');
  assert(pC >= 9 && pC <= 15, 'Tier C ' + pC.toFixed(1) + '%');
});

test('signal rates are close to the analysis', () => {
  const n = cases.length, pct = f => cases.filter(f).length / n * 100;
  const near = (name, v, target, tol) => assert(Math.abs(v - target) <= tol, name + ' ' + v.toFixed(1) + '% vs ~' + target + '%');
  near('manual AML', pct(c => c.manualAml), 16.5, 2.5);
  near('document re-request', pct(c => c.docs > 0), 11.3, 2.5);
  near('fraud review', pct(c => c.fraud), 2.0, 1.5);
  near('PEP/EDD', pct(c => c.pep), 3.0, 1.5);
  near('AML open at opening', pct(c => c.amlOpen), 13.0, 2.5);
});

test('AML-open rule is ON by default, blocks cases, and never lets an AML-open case into Tier A', () => {
  assert.strictEqual(M.DEFAULT_RULES.blockAmlOpen, true);
  const s = M.summarize(cases, M.DEFAULT_RULES);
  assert(s.amlBlocked > 0, 'should block at least one otherwise-clearable case');
  cases.filter(c => c.amlOpen).forEach(c => assert.notStrictEqual(M.evaluate(c, M.DEFAULT_RULES).tier, 'A', c.id));
});

test('every rule moves the Tier A share when switched off, and deposit threshold moves it', () => {
  const base = M.summarize(cases, M.DEFAULT_RULES).A;
  ['blockAmlOpen', 'exclManualAml', 'exclFraud', 'exclMultiDocs', 'exclPep'].forEach(k => {
    const r = Object.assign({}, M.DEFAULT_RULES, { [k]: false });
    assert(M.summarize(cases, r).A > base, k + ' off should raise Tier A');
  });
  const low = M.summarize(cases, Object.assign({}, M.DEFAULT_RULES, { depositMax: 5000 }));
  assert(low.A < base, '$5,000 threshold should lower Tier A');
  assert.strictEqual(M.lookup(low.shareA).bucket, 60, '$5,000 should model at 60%');
});

test('file makes no network calls and loads no external resources', () => {
  assert(!/\b(src|href)\s*=\s*["']?(https?:)?\/\//i.test(html), 'external src/href found');
  assert(!/@import|url\(\s*["']?https?:/i.test(html), 'external CSS found');
  assert(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/.test(html), 'network API found');
  assert(/Prototype · synthetic data/.test(html), 'prototype label missing');
  assert(/Illustrative mock-up: scripted, no live AI/.test(html), 'Apollo label missing');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
