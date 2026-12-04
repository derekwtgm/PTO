'use strict';
/* 0.37.0 Milestone 5: the OFFLINE ICM calculator (src/icm.js) against mathematical reference cases, and its isolation from gameplay. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const I = require('../src/icm.js'), EM = require('../src/engine.js');
const ROOT = path.join(__dirname, '..'), close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, a + ' vs ' + b);

test('closed-form reference cases (worked by hand in docs/EightMax-0.37.0-Milestone-5-ICM-Validation.md)', () => {
  // three players 5000 / 3000 / 2000 paying 50 / 30 / 20: P(1st) = 0.5 / 0.3 / 0.2; e.g. P(A 2nd) = 0.3 x 5/7 + 0.2 x 5/8
  const e = I.equities([5000, 3000, 2000], [50, 30, 20]);
  const pA2 = 0.3 * 5 / 7 + 0.2 * 5 / 8, pB2 = 0.5 * 3 / 5 + 0.2 * 3 / 8, pC2 = 0.5 * 2 / 5 + 0.3 * 2 / 7;
  close(e[0], 0.5 * 50 + pA2 * 30 + (1 - 0.5 - pA2) * 20); close(e[1], 0.3 * 50 + pB2 * 30 + (1 - 0.3 - pB2) * 20); close(e[2], 0.2 * 50 + pC2 * 30 + (1 - 0.2 - pC2) * 20);
  close(e[0], 38.392857142857146, 1e-12); close(e[1], 32.75, 1e-12); close(e[2], 28.857142857142858, 1e-12);
  // heads-up: equity = prize2 + chip share x (prize1 - prize2)
  close(I.equities([3, 1], [100])[0], 75); close(I.equities([7000, 3000], [65, 35])[0], 35 + 0.7 * 30);
  // equal stacks: equal equities
  I.equities([2500, 2500, 2500, 2500], [50, 30, 20]).forEach((x) => close(x, 25));
  // all prizes equal: everybody gets that prize
  I.equities([5000, 1000, 1000], [100, 100, 100]).forEach((x) => close(x, 100));
  // winner takes all: equity = chip share x prize (ICM equals chip-proportional money)
  const s = [1200, 800, 500, 300, 200], w = I.equities(s, [1000]); w.forEach((x, i) => close(x, 1000 * s[i] / 3000));
});

test('every case of the exact rational reference (tools/icm-reference-0370m5.py) is reproduced within 1e-9 of the pool', () => {
  const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'icm', 'icm-reference-0370m5.json'), 'utf8'));
  assert.equal(R.format, 'eightmax-icm-reference'); assert.ok(R.cases.length >= 12);
  for (const c of R.cases) {
    const e = I.equities(c.stacks, c.prizes), pool = c.prizes.reduce((a, b) => a + b, 0);
    c.equities.forEach((q, i) => { const [n, d] = q.split('/').map(Number); assert.ok(Math.abs(e[i] - n / d) <= 1e-9 * Math.max(1, pool), c.name + ' player ' + i + ': ' + e[i] + ' vs ' + q); });
  }
});

test('properties on 400 random tables: DP equals the enumeration, equities sum to the paid money, more chips never mean less equity, place probabilities are a distribution', () => {
  const rng = new EM.RNG(20261204);
  for (let k = 0; k < 400; k++) {
    const n = 2 + Math.floor(rng.next() * 7), stacks = Array.from({ length: n }, () => (rng.next() < 0.1 ? 0 : 1 + Math.floor(rng.next() * 10000)));
    if (stacks.every((x) => x === 0)) stacks[0] = 100;
    const places = 1 + Math.floor(rng.next() * n), prizes = Array.from({ length: places }, () => Math.floor(rng.next() * 1000)).sort((a, b) => b - a);
    const e = I.equities(stacks, prizes), o = I.orderEquities(stacks, prizes), live = stacks.filter((x) => x > 0).length;
    e.forEach((x, i) => close(x, o[i], 1e-7));
    close(e.reduce((a, b) => a + b, 0), prizes.slice(0, live).reduce((a, b) => a + b, 0), 1e-6);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (stacks[i] > stacks[j]) assert.ok(e[i] >= e[j] - 1e-9, 'monotone');
    stacks.forEach((s, i) => { if (s === 0) assert.equal(e[i], 0); });
    const P = I.placeProbabilities(stacks); P.forEach((row, i) => { if (stacks[i] > 0) close(row.reduce((a, b) => a + b, 0), 1, 1e-9); }); for (let c = 0; c < live; c++) close(P.reduce((a, r) => a + r[c], 0), 1, 1e-9);
  }
});

test('report: chip EV and monetary equity are separate, labelled quantities; ICM is flagged analytical and not connected to gameplay', () => {
  const r = I.report([5000, 3000, 2000], [500, 300, 200], 100);
  assert.equal(r.model, 'Malmuth-Harville'); assert.equal(r.analyticalOnly, true); assert.equal(r.connectedToGameplay, false);
  assert.deepEqual(r.rows.map((x) => x.chipEV), [5000, 3000, 2000], 'chip EV is chips'); assert.deepEqual(r.rows.map((x) => x.bigBlinds), [50, 30, 20]);
  close(r.rows[0].proportional, 500); close(r.rows[0].icmEquity, 383.92857142857144, 1e-9); assert.ok(r.rows[0].icmMinusProportional < 0 && r.rows[2].icmMinusProportional > 0, 'ICM takes from the big stack, gives to the short');
  close(r.equitySum, 1000); assert.equal(r.moneyRemaining, 1000);
  const b = I.report([4000, 0, 3000], [60, 40, 20]); assert.equal(b.playersWithChips, 2); assert.equal(b.unpaidBeyondPlayers, 20, 'the 3rd prize is already decided (the eliminated player)');
  assert.deepEqual(I.remainingPrizes([500, 300, 200, 100], 3), [500, 300, 200]);
});

test('invalid input is refused with a code; up to 16 players', () => {
  assert.throws(() => I.equities([], [1]), { code: 'invalid-stacks' }); assert.throws(() => I.equities([0, 0], [1]), { code: 'invalid-stacks' });
  assert.throws(() => I.equities([1, -1], [1]), { code: 'invalid-stacks' }); assert.throws(() => I.equities([1, 2], [1, 5]), { code: 'invalid-prizes' });
  assert.throws(() => I.equities(Array(17).fill(1), [1]), { code: 'invalid-stacks' }); assert.throws(() => I.orderEquities(Array(9).fill(1), [1]), { code: 'too-many-players' });
  const e = I.equities(Array.from({ length: 16 }, (_, i) => 100 + i), [50, 30, 20]); close(e.reduce((a, b) => a + b, 0), 100, 1e-6);
});

test('ICM stays OFFLINE: no gameplay, simulator, capture, input, decision or engine module refers to it; it does no I/O', () => {
  const src = (f) => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
  const allowed = new Set(['icm.js', 'tournament-ui.js']);
  for (const f of fs.readdirSync(path.join(ROOT, 'src')).filter((x) => x.endsWith('.js') && !allowed.has(x))) {
    const c = src(f); assert.doesNotMatch(c, /require\(['"]\.\/icm\.js['"]\)|WorkbenchICM/, f + ' must not use the ICM calculator');
  }
  // the Milestone 5 test runner is the one tool allowed to name it: its startup check verifies that the module is present and reports
  // itself as analysis only (it runs no gameplay)
  const toolsAllowed = new Set(['m5-0370-tests.cjs']);
  for (const f of fs.readdirSync(path.join(ROOT, 'tools')).filter((x) => /\.(cjs|js)$/.test(x) && !toolsAllowed.has(x))) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'tools', f), 'utf8'), /src[\\/']+icm\.js|WorkbenchICM/, 'tools/' + f);
  const c = src('icm.js'); assert.doesNotMatch(c, /require\(|fetch\(|XMLHttpRequest|WebSocket|child_process|localStorage/);
  assert.match(src('sim-tournament.js'), /ScriptedPolicy/); assert.doesNotMatch(src('sim-tournament.js').split('class ScriptedPolicy')[1].split('}\n  }')[0], /icm|equit/i, 'the scripted policy decides without ICM');
});
