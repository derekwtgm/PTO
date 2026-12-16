// EightMax 5.36 package S2: the heads-up DCFR solver of the desktop host as mwcli verbs (SOLVER-API-1.0.md 3.6; design
// m65 addendum A 7.1): --hu-estimate, --hu-solve, --hu-node, --hu-check64, capabilities.huSolver.
//   usage (exit 2), refusals (exit 1: bad cfg, memMiB below the estimate before anything is allocated, a bad node path),
//   unreadable solutions (exit 3), a failed save (exit 4, no file)
//   a river spot solved to a target: the action sets, every strategy row sums to 1 per combo (host 4 decimals and
//   precision=full), precision=full is the host's JSON with more digits, check64 agrees with the solve's own figure
//   a raked river spot (EM8SOL3, the host's note, check64 not zero-sum) and an ICM-table river spot (S2-R5)
//   memMiB for --hu-node / --hu-check64: the load estimate (16-bit strategy, not the solve's tables) (S2-R2)
//   threads= is clamped to the logical processor count (S2-R6)
//   determinism: two runs give the same bytes; threads 1/2/4 with det=1 the same solution and node bytes as threads 1
//   (each run's threads checked); det=0 at 1 thread = det=1; the host schedule ending at maxIter: the same solution bytes
//   at threads 1 and 2 (S2-R1); the host schedule (hu_run536.h) is the code server.c runs. Linux: core sse is the gen
//   source with the same flags (build.sh), so gen = sse is a build check, not a determinism measurement (S2-R4)
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), native = path.join(src, 'native');
const { cli } = require('./native_build.js');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const C = cli(), skip = !C.cli && C.why;
// a temp dir removed when the test ends, passed or failed (S2-R7)
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em536hu-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const run = (args, cwd) => cp.spawnSync(C.cli, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 600000 });
function ok(args, cwd) { const r = run(args, cwd); assert.equal(r.status, 0, (r.stderr || '') + (r.stdout || '').slice(-2000)); assert.equal(r.stdout.trim().split('\n').length, 1); return r.stdout; }
function refused(args, cwd, code, re) { const r = run(args, cwd); assert.equal(r.status, code, args.join(' ') + ': ' + r.stderr); assert.equal(r.stdout, ''); if (re) assert.match(r.stderr, re); return r; }

// cfgs (cfg.c format): weighted ranges drawn from a fixed generator; card = rank*4 + suit
function rng(seed) { let x = seed >>> 0; return () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function weights(board, share, seed) {
  const r = rng(seed), dead = new Set(board), w = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) w.push(dead.has(a) || dead.has(b) || r() > share ? 0 : Math.round((0.1 + 0.9 * r()) * 1000) / 1000);
  return w;
}
const RIVER = { board: [47, 25, 14, 0, 3], pot: 10, stack: 30, ranges: [weights([47, 25, 14, 0, 3], 0.35, 21), weights([47, 25, 14, 0, 3], 0.3, 22)],
  sizes: { bet: [['', ''], ['', ''], ['50,100', '50,100']], raise: [['', ''], ['', ''], ['2.5x,a', '2.5x,a']] }, maxBets: 3, gpu: 0 };
const TURN = { board: [47, 25, 14, 0], pot: 5.7, stack: 22.7, ranges: [weights([47, 25, 14, 0], 0.12, 31), weights([47, 25, 14, 0], 0.12, 32)],
  sizes: { bet: [['', ''], ['66,a', '66,a'], ['75,a', '75,a']], raise: [['', ''], ['a', 'a'], ['a', 'a']] }, maxBets: 2, gpu: 0 };
function files(dir) {
  fs.writeFileSync(path.join(dir, 'river.cfg.json'), JSON.stringify(RIVER)); fs.writeFileSync(path.join(dir, 'turn.cfg.json'), JSON.stringify(TURN));
  for (const [n, p] of [['root', []], ['p1', [1]], ['p0', [0]], ['bad', [9]], ['p00', [0, 0]]]) fs.writeFileSync(path.join(dir, n + '.json'), JSON.stringify({ path: p }));
}
const solve = (dir, cfg, out, opts = []) => JSON.parse(ok(['--hu-solve', cfg, out, ...opts], dir));
const node = (dir, sol, rq, opts = []) => ok(['--hu-node', sol, rq, ...opts], dir);
const fileSha = (dir, f) => sha(fs.readFileSync(path.join(dir, f)));
// every combo's strategy over the actions sums to 1 (strategy is action-major: nA x combos of the acting player)
function rowsSumToOne(j, tol) {
  const nA = j.actions.length, n = j.strategy.length / nA;
  assert.ok(Number.isInteger(n) && n === j.reach[j.player].length, 'strategy size = actions x combos');
  let worst = 0;
  for (let h = 0; h < n; h++) { let s = 0; for (let a = 0; a < nA; a++) { const v = j.strategy[a * n + h]; assert.ok(v >= 0 && v <= 1); s += v; } worst = Math.max(worst, Math.abs(s - 1)); }
  assert.ok(worst <= tol, 'worst |row sum - 1| ' + worst + ' > ' + tol); return worst;
}

test('5.36 hu: capabilities.huSolver and the verb list', { skip }, () => {
  const c = JSON.parse(ok(['--capabilities']));
  assert.deepEqual(c.huSolver.verbs, ['--hu-estimate', '--hu-solve', '--hu-node', '--hu-check64']);
  for (const v of c.huSolver.verbs) assert.ok(c.verbs.includes(v), v);
  assert.equal(c.huSolver.maxIter, 49000); assert.equal(c.huSolver.rangeWeights, true); assert.equal(c.huSolver.rake, true); assert.equal(c.huSolver.icm, 'tables');
  assert.deepEqual(c.huSolver.cores, process.platform === 'win32' ? ['avx2', 'sse', 'gen'] : ['gen', 'sse', 'avx2']);   // 5.37: the Windows programs also link gen (EIGHTMAX_HU_CORE=gen)
  assert.ok(c.huSolver.cores.includes(c.huSolver.autoCore)); if (process.platform !== 'win32') assert.equal(c.huSolver.autoCore, 'gen');
  assert.deepEqual(c.huSolver.nodePrecision, ['host', 'full']); assert.equal(c.huSolver.gpu, false);
  assert.deepEqual(Object.keys(c).slice(-2), ['limits', 'huSolver']);   // a member appended after the 5.36 S document
  const u = run([]); assert.match(u.stderr, /--hu-estimate\|--hu-solve\|--hu-node\|--hu-check64/);
});

test('5.36 hu: usage (2), refusals (1), unreadable solutions (3), failed save (4); nothing on stdout', { skip, timeout: 300000 }, (t) => {
  const d = tmp(t); files(d);
  for (const a of [['--hu-solve'], ['--hu-solve', 'river.cfg.json'], ['--hu-node', 'x.husol'], ['--hu-check64'], ['--hu-estimate'],
    ['--hu-solve', 'river.cfg.json', 'o.husol', 'maxIter=0'], ['--hu-solve', 'river.cfg.json', 'o.husol', 'maxIter=49001'], ['--hu-solve', 'river.cfg.json', 'o.husol', 'maxIter=2.5'],
    ['--hu-solve', 'river.cfg.json', 'o.husol', 'target=-1'], ['--hu-solve', 'river.cfg.json', 'o.husol', 'threads=0'], ['--hu-solve', 'river.cfg.json', 'o.husol', 'core=mmx'],
    ['--hu-solve', 'river.cfg.json', 'o.husol', 'det=2'], ['--hu-solve', 'river.cfg.json', 'o.husol', 'memMiB=0'], ['--hu-solve', 'river.cfg.json', 'o.husol', 'precision=full'],
    ['--hu-solve', 'river.cfg.json', 'o.husol', 'target=1', 'target=2'], ['--hu-solve', 'river.cfg.json', 'o.husol', 'junk'], ['--hu-node', 'x.husol', 'root.json', 'precision=most'],
    ['--hu-solve', 'missing.cfg.json', 'o.husol']]) refused(a, d, 2);
  fs.writeFileSync(path.join(d, 'bad.cfg.json'), JSON.stringify({ ...RIVER, board: [47, 25] }));
  refused(['--hu-solve', 'bad.cfg.json', 'o.husol'], d, 1, /error: cfg: Board needs 3-5 cards/);
  refused(['--hu-estimate', 'bad.cfg.json'], d, 1, /Board needs 3-5 cards/);
  // memMiB (finding T-1): refused before allocation when the estimate is above it; the estimate says so too
  const est = JSON.parse(ok(['--hu-estimate', 'turn.cfg.json', 'memMiB=1'], d));
  assert.equal(est.format, 'eightmax-hu-estimate'); assert.ok(['gen', 'sse', 'avx2'].includes(est.core)); assert.ok(est.stats.memMB > 1); assert.equal(est.fitsMemMiB, false);
  refused(['--hu-solve', 'turn.cfg.json', 'o.husol', 'memMiB=1'], d, 1, /error: memory: this solve needs an estimated [0-9.]+ MiB .*above memMiB=1; nothing was allocated/);
  refused(['--hu-solve', 'turn.cfg.json', 'o.husol', 'memoryMiB=1'], d, 1, /above memMiB=1/);   // the design's name
  assert.equal(fs.existsSync(path.join(d, 'o.husol')), false);
  // save failed: exit 4, no file, the message names the path
  refused(['--hu-solve', 'river.cfg.json', path.join(d, 'no', 'such', 'dir', 'o.husol'), 'maxIter=5'], d, 4, /cannot write the solution/);
  // unreadable solutions
  refused(['--hu-node', 'missing.husol', 'root.json'], d, 3, /cannot read the solution/);
  fs.writeFileSync(path.join(d, 'junk.husol'), 'not a solution at all');
  refused(['--hu-node', 'junk.husol', 'root.json'], d, 3, /Not an EightMax solution file/);
  refused(['--hu-check64', 'junk.husol'], d, 3);
  solve(d, 'river.cfg.json', 'r.husol', ['maxIter=20']);
  const buf = fs.readFileSync(path.join(d, 'r.husol')); fs.writeFileSync(path.join(d, 'cut.husol'), buf.subarray(0, buf.length - 100));
  refused(['--hu-node', 'cut.husol', 'root.json'], d, 3, /damaged|truncated/);
  refused(['--hu-node', 'r.husol', 'root.json', 'memMiB=0.001'], d, 2);
  refused(['--hu-node', 'r.husol', 'bad.json'], d, 1, /error 400: Bad action in path/);
  fs.writeFileSync(path.join(d, 'badpath.json'), JSON.stringify({ path: [1.5] }));
  refused(['--hu-node', 'r.husol', 'badpath.json'], d, 1, /path must be an array of at most 64 integer action indices/);
});

test('5.36 hu: a river spot solved to a target; node JSON, rows sum to 1, precision=full, check64 agrees', { skip, timeout: 300000 }, (t) => {
  const d = tmp(t); files(d);
  const s = solve(d, 'river.cfg.json', 'r.husol', ['target=0.2', 'maxIter=2000']);
  assert.equal(s.format, 'eightmax-hu-solve'); assert.equal(s.targetReached, true); assert.ok(s.exploitabilityPct <= 0.2 && s.exploitabilityPct > 0);
  assert.ok(s.iterations >= 10 && s.iterations <= 2000); assert.equal(s.schedule, 'host'); assert.equal(s.det, 1); assert.equal(s.threads, 1);
  assert.equal(s.raked, false); assert.equal('note' in s, false); assert.equal(s.threadsRequested, 1);
  assert.equal(s.checks[s.checks.length - 1].it, s.iterations); assert.equal(s.checks[s.checks.length - 1].ex, s.exploitabilityPct);
  for (let i = 1; i < s.checks.length; i++) assert.ok(s.checks[i].it > s.checks[i - 1].it);
  assert.equal(s.solution.sha256, fileSha(d, 'r.husol')); assert.equal(s.solution.bytes, fs.statSync(path.join(d, 'r.husol')).size);
  assert.ok(Math.abs(s.exploitabilityChips / RIVER.pot * 100 - s.exploitabilityPct) < 1e-9);
  // the embedded cfg is the cfg file's bytes (VT->save)
  const b = fs.readFileSync(path.join(d, 'r.husol')); assert.equal(b.subarray(0, 7).toString(), 'EM8SOL2'); const L = b.readUInt32LE(8);
  assert.equal(b.subarray(12, 12 + L).toString(), fs.readFileSync(path.join(d, 'river.cfg.json'), 'utf8'));
  // root: OOP checks or bets 50 % / 100 %; facing the 50 % bet: fold, call, raise 2.5x, all-in
  const root = JSON.parse(node(d, 'r.husol', 'root.json'));
  assert.equal(root.type, 'player'); assert.equal(root.player, 0); assert.equal(root.street, 2); assert.deepEqual(root.board, RIVER.board);
  assert.deepEqual(root.actions.map(a => [a.kind, a.label, a.pctPot]), [[1, 'Check', null], [3, 'Bet 5', 50], [3, 'Bet 10', 100]]);
  const p1 = JSON.parse(node(d, 'r.husol', 'p1.json'));
  assert.equal(p1.player, 1); assert.equal(p1.toCall, 5);
  assert.deepEqual(p1.actions.map(a => [a.kind, a.label]), [[0, 'Fold'], [2, 'Call 5'], [4, 'Raise 12.5'], [5, 'All-in 30']]);
  const nc = RIVER.ranges.map(r => r.filter(w => w > 0).length);
  assert.deepEqual([root.reach[0].length, root.reach[1].length], nc);
  for (const j of [root, p1]) { rowsSumToOne(j, 5.01e-5 * j.actions.length); assert.equal(j.evActions.length, j.actions.length); assert.equal(j.ev.length, 2); assert.equal(j.equity.length, 2); }
  // precision=full: the same JSON (keys, actions, line, pot), numbers with more digits; rounding them to the host's digits gives the host's
  for (const rq of ['root.json', 'p1.json', 'p00.json']) {
    const h = JSON.parse(node(d, 'r.husol', rq)), f = JSON.parse(node(d, 'r.husol', rq, ['precision=full']));
    assert.deepEqual(Object.keys(f), Object.keys(h));
    for (const k of ['type', 'street', 'pot', 'c', 'stack', 'board', 'line', 'player', 'locked', 'icm', 'toCall', 'actions']) assert.deepEqual(f[k], h[k], k);
    const same = (x, y, dig) => { if (Array.isArray(x)) { assert.equal(x.length, y.length); x.forEach((v, i) => same(v, y[i], dig)); return; }
      if (x === null || y === null) { assert.equal(x, y); return; }
      // C's %.*f rounds an exact tie (16.0625 -> 16.062) to even, JS toFixed upwards: both roundings are accepted at a tie
      const t = y * Math.pow(10, dig), tie = Math.abs(Math.abs(t - Math.trunc(t)) - 0.5) < 1e-9;
      assert.ok(tie ? Math.abs(Math.abs(x - y) - 0.5 * Math.pow(10, -dig)) < 1e-9 : Number(y.toFixed(dig)) === x, x + ' vs ' + y); };
    if (h.type === 'player') { same(h.strategy, f.strategy, 4); same(h.evActions, f.evActions, 3); same(h.ev, f.ev, 3); rowsSumToOne(f, 1e-5); }
    same(h.reach, f.reach, 5); if (h.equity) same(h.equity, f.equity, 4); else assert.equal(f.equity, undefined);
    // every number of f.strategy is a float32 printed with %.9g
    if (h.type === 'player') for (const v of f.strategy) assert.equal(Number(Math.fround(v).toPrecision(9)), v);
  }
  // check64 of the saved strategy (16-bit average-strategy sums) against the solve's float32 figure of the in-memory strategy
  const c = JSON.parse(ok(['--hu-check64', 'r.husol'], d));
  assert.equal(c.iterations, s.iterations); assert.equal(c.zeroSum, true);
  // 5.37: check64 names the core it ran on, the automatic one as the solve: gen on Linux, avx2 or sse in the Windows programs (EM_DUAL)
  assert.equal(c.build, s.core); if (process.platform !== 'win32') assert.equal(s.core, 'gen');
  assert.ok(Math.abs(c.double.pct - c.float32.pct) < 1e-4, 'double vs float32 of the stored strategy');
  assert.ok(Math.abs(c.double.pct - s.exploitabilityPct) <= Math.max(2e-3, 0.05 * s.exploitabilityPct), 'check64 ' + c.double.pct + ' vs solve ' + s.exploitabilityPct);
});

test('5.36 hu: determinism: repeated runs, threads 1/2/4 with det=1, det=0 at 1 thread, core sse; the shared schedule', { skip, timeout: 900000 }, (t) => {
  const d = tmp(t); files(d);
  const logical = JSON.parse(ok(['--hardware'])).logicalProcessors;
  const opt = ['target=0.01', 'maxIter=40', 'checkEvery=10'];
  const ref = solve(d, 'turn.cfg.json', 't1.husol', [...opt, 'threads=1']);
  assert.equal(ref.iterations, 40); assert.equal(ref.schedule, 'every'); assert.deepEqual(ref.checks.map(c => c.it), [10, 20, 30, 40]);
  const refNode = [node(d, 't1.husol', 'root.json'), node(d, 't1.husol', 'p00.json')];
  // 'sse': on Linux the gen source with the same flags (a build check); on Windows core=sse is the host's SSE object
  // 5.37: in the Windows programs the automatic core is avx2 on an AVX2+FMA processor, numerically different from sse by
  // design (FMA contraction), so there the sse run is compared with an sse reference at 1 thread (threads 1 vs 2 on sse);
  // on Linux (automatic core gen) the reference stays the automatic one, as before
  const sseRef = ref.core === 'gen' || ref.core === 'sse' ? ref : solve(d, 'turn.cfg.json', 'tsse1.husol', [...opt, 'threads=1', 'core=sse']);
  const sseNode = sseRef === ref ? refNode : [node(d, 'tsse1.husol', 'root.json'), node(d, 'tsse1.husol', 'p00.json')];
  assert.equal(sseRef.core, ref.core === 'gen' ? 'gen' : 'sse'); assert.equal(sseRef.iterations, 40);
  for (const [name, more] of [['again', ['threads=1']], ['t2', ['threads=2']], ['t4', ['threads=4']], ['t2b', ['threads=2']], ['det0', ['threads=1', 'det=0']], ['sse', ['threads=2', 'core=sse']]]) {
    const s = solve(d, 'turn.cfg.json', name + '.husol', [...opt, ...more]);
    const R = name === 'sse' ? sseRef : ref, RN = name === 'sse' ? sseNode : refNode;
    const asked = Number(more.find(x => x.startsWith('threads=')).slice(8));
    assert.equal(s.threadsRequested, asked, name); assert.equal(s.threads, Math.min(asked, logical), name + ': the threads the pool ran');
    assert.equal(s.solution.sha256, R.solution.sha256, name); assert.equal(s.exploitabilityPct, R.exploitabilityPct, name);
    assert.deepEqual(s.checks.map(c => c.ex), R.checks.map(c => c.ex), name);
    assert.equal(node(d, name + '.husol', 'root.json', ['threads=2']), RN[0], name); assert.equal(node(d, name + '.husol', 'p00.json'), RN[1], name);
  }
  // the host schedule (checkEvery=0) ending at maxIter (target 0 is never reached): the same solution bytes at threads 1
  // and 2 with det=1; the check iterations come from measured times and are not compared (S2-R1)
  const h1 = solve(d, 'turn.cfg.json', 'h1.husol', ['target=0', 'maxIter=30', 'threads=1']), h2 = solve(d, 'turn.cfg.json', 'h2.husol', ['target=0', 'maxIter=30', 'threads=2']);
  for (const h of [h1, h2]) { assert.equal(h.schedule, 'host'); assert.equal(h.iterations, 30); assert.equal(h.targetReached, false); assert.equal(h.checks[h.checks.length - 1].it, 30); }
  assert.equal(h2.solution.sha256, h1.solution.sha256); assert.equal(h2.exploitabilityPct, h1.exploitabilityPct);
  // a river spot (no chance node) with the host schedule: the same bytes twice
  const r1 = solve(d, 'river.cfg.json', 'ra.husol', ['target=0.3']), r2 = solve(d, 'river.cfg.json', 'rb.husol', ['target=0.3', 'threads=2']);
  if (r1.iterations === r2.iterations) assert.equal(r1.solution.sha256, r2.solution.sha256);
  // the host's solve loop is the shared one (hu_run536.h): server.c has no schedule of its own
  const server = fs.readFileSync(path.join(native, 'server.c'), 'utf8');
  assert.match(server, /#include "hu_run536.h"/); assert.match(server, /em_hu_run_iterations\(VT, g, target, maxIter, &hooks/); assert.match(server, /VT = em_hu_host_core_env\(&why\);/);   // 5.37: through EIGHTMAX_HU_CORE, whose default (unset, empty, auto) is em_hu_host_core()
  { const h = fs.readFileSync(path.join(__dirname, '../native/hu_run536.h'), 'utf8'); assert.match(h, /if \(!v \|\| !\*v \|\| !strcmp\(v, "auto"\)\) return em_hu_host_core\(\);/); }
  assert.doesNotMatch(server, /static int next_check|cpu_has_avx2\(void\)/);
});

test('5.36 hu: a raked river spot (EM8SOL3, the host note, check64 general-sum) and an ICM-table river spot', { skip, timeout: 300000 }, (t) => {
  const d = tmp(t); files(d);
  const icm = { x0: 0, dx: 1, b0: RIVER.stack, u0: Array.from({ length: 71 }, (_, i) => Math.sqrt(i / 70)), u1: Array.from({ length: 71 }, (_, i) => 1 - Math.sqrt(i / 70)) };
  fs.writeFileSync(path.join(d, 'rake.cfg.json'), JSON.stringify({ ...RIVER, rake: { rate: 0.05, cap: 3 } }));
  fs.writeFileSync(path.join(d, 'icm.cfg.json'), JSON.stringify({ ...RIVER, icm }));
  fs.writeFileSync(path.join(d, 'both.cfg.json'), JSON.stringify({ ...RIVER, icm, rake: { rate: 0.05 } }));
  refused(['--hu-solve', 'both.cfg.json', 'o.husol', 'maxIter=5'], d, 1, /error: cfg: rake cannot be combined with a tournament payoff \(icm\)/);
  const check = (cfgFile, sol, magic, opts) => {
    const s = solve(d, cfgFile, sol, opts), b = fs.readFileSync(path.join(d, sol));
    assert.equal(b.subarray(0, 8).toString('latin1'), magic + '\0'); assert.equal(s.solution.sha256, sha(b));
    assert.equal(b.subarray(12, 12 + b.readUInt32LE(8)).toString(), fs.readFileSync(path.join(d, cfgFile), 'utf8'));
    const root = JSON.parse(node(d, sol, 'root.json')), p1 = JSON.parse(node(d, sol, 'p1.json'));
    for (const j of [root, p1]) { rowsSumToOne(j, 5.01e-5 * j.actions.length); assert.equal(j.evActions.length, j.actions.length); }
    rowsSumToOne(JSON.parse(node(d, sol, 'root.json', ['precision=full'])), 1e-5);
    const c = JSON.parse(ok(['--hu-check64', sol], d));
    assert.equal(c.iterations, s.iterations); assert.equal(c.zeroSum, false); assert.equal('interval' in c.double, false);
    assert.ok(Number.isFinite(c.double.pct) && Math.abs(c.double.pct - c.float32.pct) < 1e-3, JSON.stringify(c));
    return { s, root };
  };
  // raked: general-sum, the target is not reached in 50 iterations, the host's note (5.20); every check is a number
  const r = check('rake.cfg.json', 'rake.husol', 'EM8SOL3', ['target=0', 'maxIter=50', 'checkEvery=10']);
  assert.equal(r.s.raked, true); assert.equal(r.s.iterations, 50); assert.equal(r.s.targetReached, false);
  assert.equal(r.s.note, 'raked game: target not reached; no convergence guarantee'); assert.equal(r.root.icm, false);
  assert.deepEqual(r.s.checks.map(c => c.it), [10, 20, 30, 40, 50]); for (const c of r.s.checks) assert.ok(Number.isFinite(c.ex));
  // the rake is taken: the raked root values differ from the unraked solve's
  solve(d, 'river.cfg.json', 'plain.husol', ['target=0', 'maxIter=50', 'checkEvery=10']);
  const plain = JSON.parse(node(d, 'plain.husol', 'root.json'));
  assert.notDeepEqual(r.root.ev, plain.ev);
  // ICM tables: EM8SOL2, the node says icm, solved to a target with the utility exploitability
  const i = check('icm.cfg.json', 'icm.husol', 'EM8SOL2', ['target=0.5', 'maxIter=400']);
  assert.equal(i.s.raked, false); assert.equal('note' in i.s, false); assert.equal(i.root.icm, true);
  assert.equal(i.s.targetReached, true); assert.ok(i.s.exploitabilityPct <= 0.5 && i.s.iterations >= 10);
  assert.notDeepEqual(i.root.strategy, plain.strategy);
});

test('5.36 hu: memMiB of --hu-node / --hu-check64 is the load estimate; threads= is clamped to the processors', { skip, timeout: 300000 }, (t) => {
  const d = tmp(t); files(d);
  // the turn spot with uniform ranges (1128 combos each): a 6.5 MB solution, a load estimate of several MiB
  const dead = new Set(TURN.board), uni = []; for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) uni.push(dead.has(a) || dead.has(b) ? 0 : 1);
  fs.writeFileSync(path.join(d, 'turnu.cfg.json'), JSON.stringify({ ...TURN, ranges: [uni, uni] }));
  const est = JSON.parse(ok(['--hu-estimate', 'turnu.cfg.json'], d)), F = est.stats.floats, MiB = 1048576;
  assert.equal(est.stats.compressed, false); assert.equal(est.threads, 1); assert.deepEqual(est.stats.combos, [1128, 1128]);
  const s = solve(d, 'turnu.cfg.json', 't.husol', ['target=0', 'maxIter=20', 'checkEvery=10']);
  // what VT->load allocates: the solve's estimate without the float32 regrets and strategy (8 bytes per float), with the
  // 16-bit strategy (2 bytes), plus the iteration history (t + 2048 doubles); check64 adds its double buffers
  const want = est.stats.memMB - F * 8 / MiB + F * 2 / MiB + (s.iterations + 2048) * 8 / MiB;
  const fig = (r) => Number(/needs an estimated ([0-9.]+) MiB/.exec(r.stderr)[1]);
  const n = fig(refused(['--hu-node', 't.husol', 'root.json', 'memMiB=1'], d, 1,
    /^error: memory: loading this solution needs an estimated [0-9.]+ MiB \(16-bit strategy, tree and thread buffers\), above memMiB=1; the solution was not loaded\r?\n$/));   // 5.37: CRLF on Windows (text-mode stderr)
  assert.ok(Math.abs(n - want) < 0.1, n + ' vs ' + want);
  assert.ok(n < est.stats.memMB / 2 && n < F * 4 / MiB, 'below the compressed solve estimate of 5.36 S2 (' + F * 4 / MiB + ')');
  const c = fig(refused(['--hu-check64', 't.husol', 'memMiB=1'], d, 1,
    /^error: memory: loading and checking this solution needs an estimated [0-9.]+ MiB \(16-bit strategy, tree, thread buffers and check64's double buffers\), above memMiB=1; the solution was not loaded\r?\n$/));   // 5.37: CRLF on Windows (text-mode stderr)
  assert.ok(c > n, 'check64 needs more than a node query');
  // at the estimate (rounded up) both run and print what they print without memMiB
  assert.equal(node(d, 't.husol', 'root.json', ['memMiB=' + Math.ceil(n + 0.05)]), node(d, 't.husol', 'root.json'));
  assert.equal(ok(['--hu-check64', 't.husol', 'memMiB=' + Math.ceil(c + 0.05)], d), ok(['--hu-check64', 't.husol'], d));
  // threads=: clamped to --hardware logicalProcessors as the host clamps EIGHTMAX_THREADS (no 256-thread pool here)
  const logical = JSON.parse(ok(['--hardware'])).logicalProcessors;
  const big = JSON.parse(ok(['--hu-estimate', 'turnu.cfg.json', 'threads=256'], d));
  assert.equal(big.threadsRequested, 256); assert.equal(big.threads, Math.min(256, logical)); assert.equal(big.stats.threads, big.threads);
  const one = JSON.parse(ok(['--hu-estimate', 'turnu.cfg.json', 'threads=1'], d));
  assert.equal(one.threads, 1); assert.equal(one.threadsRequested, 1);
});
