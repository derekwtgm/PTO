'use strict';
// EightMax 5.21 regression tests: fix 3 (the Compact warning, the Fast preset; the fixtures keep their grouping) and
// fix 4 (the full-precision check of the heads-up solver's root values: JavaScript, WebAssembly, native; the agreement
// rule A1 of validation/5.21/plan.json). Fix 1 has its own file (v521_import.test.js); fix 2 changes no code.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process'), net = require('node:net');
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js';
const E = require('../tools/loadlib');
const build = require('./native_build');
const src = path.resolve(__dirname, '..');
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em521-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const fixture = id => JSON.parse(fs.readFileSync(path.join(src, 'studies', id + '.emfix.json'), 'utf8').replace(/^﻿/, ''));
const hostExe = () => process.env.EM_TEST_HOST || build.host().exe;

// ---- fix 3 ----
test('5.21 fix 3: the 11 full-size fixtures that used Compact still use it (their spot and their spec)', () => {
  const compact = fs.readdirSync(path.join(src, 'studies')).filter(f => f.endsWith('.emfix.json')).map(f => f.slice(0, -11)).filter(id => fixture(id).variants[0].nativeSpec.groupKeys?.abstraction === 'compact');
  assert.deepEqual(compact.sort(), ['btn25-open', 'btn25-open-6max', 'fgs4-bubble-bb-call', 'flop3-kings', 'flop3-queens-6max', 'flop6-jack', 'icm6-bb-call', 'icm8-bb-call', 'pko6-bb-call', 'sat5-bubble-bb-call', 'satfield-bb-call'].sort());
  for (const id of compact) for (const v of fixture(id).variants) { assert.equal(v.spot.abstraction, 'compact', id); assert.equal(v.nativeSpec.abstraction, 'compact', id); }
  const page = fs.readFileSync(path.join(src, 'web/lib_river_ui.js'), 'utf8');
  assert.match(page, /fast:\[1,48,'detailed',1000\]/, 'the Fast preset uses Detailed');
  assert.match(page, /id="rv-compact-warning"/, 'the form has the Compact warning');
});
test('5.21 fix 3: the interface in Chromium (tools/compact_ui521.js): the warning, the Fast preset, a Compact fixture opens with Compact', { timeout: 1800000 }, t => {
  try { require.resolve('playwright'); } catch (e) { t.skip('Playwright is not installed'); return; }
  const dir = tmp(t), b = cp.spawnSync(process.execPath, [path.join(src, 'tools/build.js'), dir], { encoding: 'utf8' });
  assert.equal(b.status, 0, b.stderr);
  const r = cp.spawnSync(process.execPath, [path.join(src, 'tools/compact_ui521.js'), path.join(dir, 'EightMax-Offline.html'), path.join(dir, 'ui.json')], { encoding: 'utf8', timeout: 1500000 });
  assert.equal(r.status, 0, r.stdout.slice(-3000) + r.stderr.slice(-2000));
});

// ---- fix 4 ----
const R = '23456789TJQKA', S = 'cdhs', card = (s) => 4 * R.indexOf(s[0]) + S.indexOf(s[1]);
function handId(t) { let a = card(t.slice(0, 2)), b = card(t.slice(2, 4)); if (a > b) [a, b] = [b, a]; return a * (103 - a) / 2 + b - a - 1; }
const weights = (hs) => { const w = Array(1326).fill(0); for (const h of hs) w[handId(h)] = 1; return w; };
// the closed-form river spot of tools/test_native_host.js (pot 10, stack 10, one 100% bet, QQ against AA and KT)
const river = () => ({ board: ['2c', '4d', '7h', '9s', 'Jc'].map(card), pot: 10, stack: 10, ranges: [weights(['QhQd']), weights(['AsAd', 'KsTh'])],
  sizes: { bet: [['', ''], ['', ''], ['', '100']], raise: [['', ''], ['', ''], ['', '']] }, compress: 0, iso: 0, gpu: 0, forceAllin: 0, maxBets: 1 });
// a turn spot with a chance node and suit isomorphism
const turn = () => ({ board: ['Ks', '7d', '2c', '5h'].map(card), pot: 8, stack: 30, ranges: [weights(['AhAc', 'KhKc', 'QhQd', 'JhTh', '8h8c', '7h6h']), weights(['AdKd', 'KdQd', 'TdTc', '9h8h', '6c6s', '5s4s'])],
  sizes: { bet: [['', ''], ['50', '50'], ['75', '75']], raise: [['', ''], ['a', 'a'], ['a', 'a']] }, compress: 0, iso: 1, gpu: 0, forceAllin: 0.2, maxBets: 2 });
function core(cfg, mode) {
  const ec = E.postflopEngineCfg({ ...cfg, engine: mode === 'js' ? 'js' : undefined });
  if (mode !== 'js') { E._pfModule = new WebAssembly.Module(Buffer.from(mode === 'simd' ? E.PF_WASM_B64 : E.PF_WASM_SCALAR_B64, 'base64')); E._pfKind = mode === 'simd' ? 'wasm-simd' : 'wasm'; }
  return E.PostflopGame(ec);
}
test('5.21 fix 4: check64 of the JS core is its own exploitability bit for bit; WebAssembly within 1e-3 points; the interval contains the value of every core', () => {
  for (const spot of [river(), turn()]) {
    const ivs = [];
    for (const mode of ['js', 'simd', 'scalar']) {
      const g = core(spot, mode); g.iterate(40);
      const own = g.exploitability(), d = g.check64();
      if (mode === 'js') assert.equal(d.pct, own.pct, 'the JS core: the same evaluator, the same number');
      else assert.ok(Math.abs(d.pct - own.pct) <= 1e-3, mode + ': ' + d.pct + ' against ' + own.pct);
      assert.equal(d.iterations, 40); assert.ok(d.interval[0] <= d.interval[1] + 1e-12, 'a nonempty interval'); ivs.push(d.interval);
    }
    // rule A1: every pair of intervals intersects (they all contain the game value)
    for (const a of ivs) for (const b of ivs) assert.ok(Math.max(a[0], b[0]) <= Math.min(a[1], b[1]) + 1e-9 * 10, JSON.stringify(ivs));
  }
});
test('5.21 fix 4: the test options of the precision experiment are off unless set: without them the JS core gives the 5.20 bits', () => {
  const a = core(turn(), 'js'), b = E.PostflopGame({ ...E.postflopEngineCfg({ ...turn(), engine: 'js' }), testStorage64: false, testPerturbW0: false });
  a.iterate(25); b.iterate(25); assert.equal(a.exploitability().pct, b.exploitability().pct);
  const c = E.PostflopGame({ ...E.postflopEngineCfg({ ...turn(), engine: 'js' }), testStorage64: true }); c.iterate(25);
  assert.ok(Math.abs(c.exploitability().pct - a.exploitability().pct) < 1, 'storage in double: the same game, a nearby trajectory');
  const src520 = fs.readFileSync(path.join(src, 'web/lib_postflop.js'), 'utf8');
  for (const ui of ['web/app.js', 'web/lib_postflop.js']) assert.ok(!/testStorage64\s*:\s*true|testPerturbW0\s*:\s*true/.test(ui === 'web/app.js' ? fs.readFileSync(path.join(src, ui), 'utf8') : src520.replace(/cfg\.testStorage64 === true|cfg\.testPerturbW0 === true/g, '')), ui + ' never sets a test option');
});

async function withHost(fn) {
  const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'em521h-'));
  const child = cp.spawn(hostExe(), ['--no-browser', '--port=' + port], { env: { ...process.env, EIGHTMAX_GPU: 'off', EIGHTMAX_THREADS: '2', HOME: home, USERPROFILE: home }, stdio: 'ignore' });
  const api = async (route, body) => { const r = await fetch(`http://127.0.0.1:${port}/api/${route}`, body === undefined ? {} : { method: 'POST', headers: { 'X-EightMax': '1' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) }; };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  try {
    for (let i = 0; ; i++) { try { if ((await api('info')).status === 200) break; } catch (e) {} if (i === 300) throw Error('host startup failed'); await sleep(50); }
    const solve = async (cfg, maxIter) => { if (cfg) assert.equal((await api('build', cfg)).status, 200); assert.equal((await api('solve', { maxIter, target: 0, power: 0 })).status, 200); let st; do { await sleep(20); st = (await api('status')).body; } while (!(st.done && !st.running)); return st; };
    await fn(api, solve);
  } finally { child.kill('SIGTERM'); await sleep(100); fs.rmSync(home, { recursive: true, force: true }); }
}
test('5.21 fix 4: native /api/check64: the stored strategy in double, the float32 figure beside it; it changes nothing; A1 against the JS core', { skip: !hostExe() && 'native host unavailable', timeout: 600000 }, async () => {
  await withHost(async (api, solve) => {
    assert.equal((await api('check64', {})).status, 400, 'no solution: refused');
    for (const spot of [river(), turn()]) {
      const st = await solve(spot, 40);
      const save1 = (await api('save', { name: 'c521a' })).body.file, before = fs.readFileSync(save1);
      const c = await api('check64', {}); assert.equal(c.status, 200, JSON.stringify(c.body));
      const x = c.body;
      assert.equal(x.iterations, 40); assert.equal(x.zeroSum, true);
      assert.ok(Math.abs(x.float32.pct - st.ex) < 5.1e-5, 'the float32 figure is the one /api/status rounds to 4 decimals');
      assert.ok(Math.abs(x.double.pct - x.float32.pct) <= 1e-3, 'rule A2: ' + x.double.pct + ' against ' + x.float32.pct);
      assert.ok(Math.abs(x.differencePct - (x.float32.pct - x.double.pct)) < 1e-12);
      assert.ok(x.double.interval[0] <= x.double.interval[1] + 1e-12);
      assert.ok(Math.abs((x.double.br[0] + x.double.br[1]) / 2 / (spot.pot) * 100 - x.double.pct) < 1e-9 * 100, 'pct from the root values as /api/status computes it');
      // nothing changed: the same save bytes, the same exploitability afterwards
      const save2 = (await api('save', { name: 'c521b' })).body.file; assert.ok(before.equals(fs.readFileSync(save2)), 'check64 leaves the solution as it was');
      assert.equal((await api('check64', {})).body.double.pct, x.double.pct, 'deterministic');
      // A1 against the JS core trained the same number of iterations
      const g = core(spot, 'js'); g.iterate(40); const j = g.check64().interval, n = x.double.interval;
      assert.ok(Math.max(j[0], n[0]) <= Math.min(j[1], n[1]) + 1e-9 * spot.pot, 'rule A1: ' + JSON.stringify({ js: j, native: n }));
      await api('delete', { name: 'c521a' }); await api('delete', { name: 'c521b' });
    }
  });
});
