// EightMax 5.37 package S3 (m66-design 4 items 1, 2, 3, 5): heads-up DCFR storage, memory model, reduced precision and
// resumable checkpoints in mwcli (SOLVER-API-1.0.md section 3B; MW-PROTOCOL.md "5.37 heads-up").
//   capabilities.huSolver: layouts, sums8 (default off), rssModel, checkpoint
//   5.36 bytes: --hu-estimate / --hu-solve without a 5.37 option print no 5.37 field
//   layout=compact = layout=full = no option, bit for bit (solution file, exploitability, every check) on a turn tree in
//   float32, a turn tree in 16-bit, a raked turn tree, a flop tree with suit isomorphism and an all-in flop tree at two
//   threads with det=1; compact stores fewer slots (float32: regrets and sums; 16-bit: sums only) and estimates less
//   the same against the 5.36 release program validation/5.36/linux-bin/mwcli (Linux x86-64 only; elsewhere skipped)
//   usage and refusals of the new options; sums8 is refused unless enabled (it failed its validation)
//   checkpoint=/resume=: resumed = uninterrupted bit for bit (solution, exploitability, the checks after the resume point),
//   after a normal end, after the process was killed and when the solve stops by its target (S3 review); only with
//   checkEvery > 0 and det=1; a damaged, foreign, wrong-core or other-run (build, det, checkEvery) checkpoint is refused
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const { cli } = require('./native_build.js');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const C = cli(), skip = !C.cli && C.why;
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em537hu-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const run = (args, cwd, env) => cp.spawnSync(C.cli, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 600000, env: env || process.env });
function ok(args, cwd, env) { const r = run(args, cwd, env); assert.equal(r.status, 0, args.join(' ') + ': ' + (r.stderr || '') + (r.stdout || '').slice(-2000)); assert.equal(r.stdout.trim().split('\n').length, 1); return r.stdout; }
function refused(args, cwd, code, re, env) { const r = run(args, cwd, env); assert.equal(r.status, code, args.join(' ') + ': ' + r.stderr); assert.equal(r.stdout, ''); if (re) assert.match(r.stderr, re); return r; }

// cfgs (cfg.c format), the generator of tests/v536_hu.test.js; "sym" ranges depend only on the ranks and suitedness
function rng(seed) { let x = seed >>> 0; return () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function weights(board, share, seed) {
  const r = rng(seed), dead = new Set(board), w = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) w.push(dead.has(a) || dead.has(b) || r() > share ? 0 : Math.round((0.1 + 0.9 * r()) * 1000) / 1000);
  return w;
}
function sym(share, seed) {
  const r = rng(seed), cls = new Map(), w = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) {
    const k = (a >> 2) * 100 + (b >> 2) * 2 + ((a & 3) === (b & 3) ? 1 : 0);
    if (!cls.has(k)) cls.set(k, r() > share ? 0 : Math.round((0.1 + 0.9 * r()) * 1000) / 1000);
    w.push(cls.get(k));
  }
  return w;
}
const SR = (f, t, r, fr = '', tr = '', rr = '') => ({ bet: [[f, f], [t, t], [r, r]], raise: [[fr, fr], [tr, tr], [rr, rr]] });
const T4 = [47, 25, 14, 0], F3 = [47, 25, 14];
const CFG = {
  turn32: { board: T4, pot: 5.7, stack: 22.7, ranges: [weights(T4, 0.12, 31), weights(T4, 0.12, 32)], sizes: SR('', '66,a', '75,a', '', 'a', 'a'), maxBets: 2, gpu: 0 },
  turn16: { board: T4, pot: 5.7, stack: 22.7, ranges: [weights(T4, 0.2, 33), weights(T4, 0.2, 34)], sizes: SR('', '50,100', '66', '', '3x', 'a'), maxBets: 2, compress: 1, gpu: 0 },
  turnRake: { board: T4, pot: 6, stack: 20, ranges: [weights(T4, 0.15, 35), weights(T4, 0.15, 36)], sizes: SR('', '66', '75,a', '', 'a', 'a'), maxBets: 2, rake: { rate: 0.05, cap: 3 }, gpu: 0 },
  flopIso: { board: [44, 45, 14], pot: 5.7, stack: 12, ranges: [sym(0.1, 49), sym(0.1, 50)], sizes: SR('66', 'a', 'a'), maxBets: 1, compress: 1, gpu: 0 },
  flopAllin: { board: F3, pot: 6, stack: 6, ranges: [weights(F3, 0.08, 45), weights(F3, 0.08, 46)], sizes: SR('a', '', ''), maxBets: 1, gpu: 0 },
};
const write = (d) => { for (const k in CFG) fs.writeFileSync(path.join(d, k + '.json'), JSON.stringify(CFG[k])); };
// target=0: every solve runs to maxIter (the default target 0.5 can end a small tree early)
const solve = (d, cfg, out, opts = [], env) => JSON.parse(ok(['--hu-solve', cfg, out, ...(opts.some((x) => x.startsWith('target=')) ? [] : ['target=0']), ...opts], d, env));
const fileSha = (d, f) => sha(fs.readFileSync(path.join(d, f)));
const NEW537 = ['storage', 'predictedPeakRssMiB', 'layout', 'sums8', 'precisionLabel', 'checkpoint', 'resumedFrom'];
const checksOf = (s) => s.checks.map((c) => [c.it, c.ex, c.chips]);

test('5.37 hu: capabilities.huSolver lists the layouts, sums8 (off), the memory model and the checkpoint format', { skip }, () => {
  const c = JSON.parse(ok(['--capabilities']));
  assert.deepEqual(c.huSolver.layouts, ['full', 'compact']);
  assert.equal(c.huSolver.sums8.default, false); assert.equal(typeof c.huSolver.sums8.enabled, 'boolean'); assert.equal(typeof c.huSolver.sums8.validated, 'boolean');
  assert.equal(c.huSolver.sums8.enabled, c.huSolver.sums8.validated);   // shipped enabled only when it passed its validation
  assert.equal(c.huSolver.rssModel, '5.37'); assert.deepEqual(c.huSolver.checkpoint, { format: 'EM8SOL4', resume: 'bit-identical', requires: ['checkEvery>0', 'det=1', 'same build', 'same core', 'same cfg bytes', 'same layout and sums8'] });
  assert.deepEqual(Object.keys(c).slice(-2), ['limits', 'huSolver']);
  assert.match(run(['--hu-solve']).stderr, /layout=full\|compact\] \[sums8=0\|1\]; --hu-solve also \[checkpoint=FILE\] \[checkpointEvery=K\] \[resume=FILE\]/);
});

test('5.37 hu: without a 5.37 option the output has no 5.37 field (5.36 bytes)', { skip, timeout: 300000 }, (t) => {
  const d = tmp(t); write(d);
  const e = JSON.parse(ok(['--hu-estimate', 'turn32.json'], d)), s = solve(d, 'turn32.json', 'a.husol', ['maxIter=5']);
  for (const k of NEW537) { assert.equal(k in e, false, k); assert.equal(k in s, false, k); }
  const e2 = JSON.parse(ok(['--hu-estimate', 'turn32.json', 'layout=full'], d));
  assert.equal(e2.stats.memMB, e.stats.memMB); assert.equal(e2.storage.layout, 'full'); assert.ok(e2.predictedPeakRssMiB > e2.stats.memMB);
  assert.deepEqual(Object.keys(e2).filter((k) => !(k in e)), ['storage', 'predictedPeakRssMiB']);
});

test('5.37 hu: layout=compact gives the bits of layout=full and of no option; it stores fewer slots', { skip, timeout: 600000 }, (t) => {
  const d = tmp(t); write(d);
  for (const [cfg, opts, f32] of [['turn32.json', [], true], ['turn16.json', [], false], ['turnRake.json', [], true], ['flopIso.json', [], false], ['flopAllin.json', ['threads=2'], true]]) {
    const base = ['maxIter=25', 'checkEvery=5', ...opts];
    const a = solve(d, cfg, 'a.husol', base), b = solve(d, cfg, 'b.husol', [...base, 'layout=full']), c = solve(d, cfg, 'c.husol', [...base, 'layout=compact']);
    assert.equal(fileSha(d, 'a.husol'), fileSha(d, 'b.husol'), cfg); assert.equal(fileSha(d, 'a.husol'), fileSha(d, 'c.husol'), cfg);
    assert.equal(a.exploitabilityPct, c.exploitabilityPct); assert.deepEqual(checksOf(a), checksOf(c)); assert.deepEqual(checksOf(a), checksOf(b));
    assert.equal(b.layout, 'full'); assert.equal(c.layout, 'compact'); assert.equal(c.sums8, false);
    const S = c.storage; assert.equal(S.layout, 'compact'); assert.equal(S.fullSlots, b.storage.fullSlots); assert.equal(b.storage.sumSlots, b.storage.fullSlots);
    assert.ok(S.sumSlots < S.fullSlots, cfg);
    assert.equal(S.regretSlots, f32 ? S.sumSlots : S.fullSlots, cfg);   // 16-bit regrets stay in the full layout (their per-node scale)
    assert.equal(S.regretBits, f32 ? 32 : 16); assert.ok(S.dataMiB <= b.storage.dataMiB); assert.equal(S.fullLayoutDataMiB, b.storage.dataMiB);
    // the whole estimate adds the hand maps and 12 bytes a node: on small trees (flopIso, flopAllin here) compact estimates MORE
    // than full (RELEASE-5.37.md S3); the estimate must say so, i.e. follow its own terms
    const dMiB = (S.mapBytes + 12 * c.stats.nodes) / 1048576 - (b.storage.dataMiB - S.dataMiB);
    assert.ok(Math.abs((c.stats.memMB - b.stats.memMB) - dMiB) <= 0.25, cfg + ' ' + c.stats.memMB + ' ' + b.stats.memMB + ' ' + dMiB);
    for (const rq of reqs(d)) assert.equal(ok(['--hu-node', 'c.husol', rq, 'precision=full'], d), ok(['--hu-node', 'a.husol', rq, 'precision=full'], d), cfg + ' ' + rq);
  }
});
// node requests: the root, a check and the node after it (two decisions), and a bet and the call (to the next street's chance node)
function reqs(d) {
  const out = [];
  for (const [n, p] of [['root', []], ['p0', [0]], ['p00', [0, 0]], ['p1', [1]]]) { fs.writeFileSync(path.join(d, n + '.json'), JSON.stringify({ path: p })); out.push(n + '.json'); }
  return out;
}

const OLD536 = path.join(__dirname, '../../validation/5.36/linux-bin/mwcli');
const oldSkip = skip || (process.platform !== 'linux' || process.arch !== 'x64' ? 'the 5.36 release program in validation/5.36/linux-bin is a Linux x86-64 program' : !fs.existsSync(OLD536) && 'validation/5.36/linux-bin/mwcli is missing');
test('5.37 hu: layout=compact and no option give the 5.36 release program\'s bits (gen and avx2 cores, 1 and 2 threads)', { skip: oldSkip, timeout: 900000 }, (t) => {
  assert.equal(cp.spawnSync(OLD536, ['--build-id'], { encoding: 'utf8' }).stdout.trim(), 'EightMaxBuild=7f8469d8a33cab7f');
  const d = tmp(t); write(d);
  const avx2 = JSON.parse(ok(['--capabilities'])).huSolver.cores.includes('avx2') && !run(['--hu-estimate', 'turn32.json', 'core=avx2'], d).status;
  for (const cfg of ['turn32.json', 'turn16.json', 'flopIso.json', 'flopAllin.json']) for (const core of avx2 ? ['gen', 'avx2'] : ['gen']) for (const th of ['1', '2']) {
    const opts = ['target=0', 'maxIter=20', 'checkEvery=5', 'core=' + core, 'threads=' + th];
    const r = cp.spawnSync(OLD536, ['--hu-solve', cfg, 'o.husol', ...opts], { cwd: d, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
    const o = JSON.parse(r.stdout);
    const n = solve(d, cfg, 'n.husol', opts), c = solve(d, cfg, 'c.husol', [...opts, 'layout=compact']);
    assert.equal(fileSha(d, 'n.husol'), fileSha(d, 'o.husol'), cfg + ' ' + opts); assert.equal(fileSha(d, 'c.husol'), fileSha(d, 'o.husol'), cfg + ' ' + opts);
    assert.deepEqual(checksOf(n), checksOf(o)); assert.deepEqual(checksOf(c), checksOf(o));
    for (const rq of reqs(d)) {
      const on = cp.spawnSync(OLD536, ['--hu-node', 'o.husol', rq, 'precision=full'], { cwd: d, encoding: 'utf8' });
      assert.equal(on.status, 0, on.stderr); assert.equal(ok(['--hu-node', 'c.husol', rq, 'precision=full'], d), on.stdout, cfg + ' ' + rq);
    }
    const oc = cp.spawnSync(OLD536, ['--hu-check64', 'o.husol', 'core=gen'], { cwd: d, encoding: 'utf8' }); assert.equal(oc.status, 0, oc.stderr);
    const nc = JSON.parse(ok(['--hu-check64', 'c.husol', 'core=gen'], d)), ocj = JSON.parse(oc.stdout);
    for (const k of Object.keys(ocj)) if (!/Seconds|build|Rss/.test(k)) assert.deepEqual(nc[k], ocj[k], 'check64 ' + k);
  }
});

test('5.37 hu: usage and refusals of layout=, sums8=, checkpoint=, checkpointEvery=, resume=', { skip, timeout: 300000 }, (t) => {
  const d = tmp(t); write(d);
  for (const a of [['layout=bad'], ['sums8=2'], ['checkpointEvery=10'], ['checkpoint='], ['resume='], ['checkpointEvery=0', 'checkpoint=x']]) refused(['--hu-solve', 'turn32.json', 'o.husol', ...a], d, 2);
  // S3 review: checkpoint= and resume= only on a fixed check schedule (checkEvery > 0) with det=1 (the host schedule moves with the clock)
  const fixedOnly = /checkpoint= and resume= need checkEvery=K \(K > 0\) and det=1/;
  for (const a of [['checkpoint=x'], ['resume=x.ck'], ['checkpoint=x', 'checkEvery=0'], ['checkpoint=x', 'checkEvery=5', 'det=0'], ['resume=x.ck', 'checkEvery=5', 'det=0']]) refused(['--hu-solve', 'turn32.json', 'o.husol', ...a], d, 2, fixedOnly);
  refused(['--hu-estimate', 'turn32.json', 'checkpoint=x'], d, 2, /not used by this verb/);
  refused(['--hu-node', 'x.husol', 'root.json', 'layout=compact'], d, 2, /not used by this verb/);
  refused(['--hu-check64', 'x.husol', 'resume=x.ck'], d, 2, /not used by this verb/);
  const caps = JSON.parse(ok(['--capabilities'])).huSolver.sums8, on = { ...process.env, EIGHTMAX_HU_SUMS8_EXPERIMENTAL: '1' };
  if (!caps.enabled) {
    refused(['--hu-solve', 'turn16.json', 'o.husol', 'sums8=1'], d, 1, /sums8=1 is disabled in this build: it failed its numerical validation/);
    refused(['--hu-estimate', 'turn16.json', 'sums8=1'], d, 1, /disabled/);
  }
  // the experimental switch (re-validation only): 8-bit sums need 16-bit regrets (refused with compress: 0); the result is labelled
  fs.writeFileSync(path.join(d, 'f32.json'), JSON.stringify({ ...CFG.turn32, compress: 0 }));
  refused(['--hu-solve', 'f32.json', 'o.husol', 'sums8=1'], d, 1, /8-bit strategy sums need 16-bit regrets/, on);
  const s = solve(d, 'turn16.json', 's8.husol', ['maxIter=10', 'sums8=1'], on);
  assert.equal(s.sums8, true); assert.equal(s.storage.sumBits, 8); assert.match(s.precisionLabel, /reduced precision: 8-bit strategy sums/);
  assert.ok(s.storage.sumSlots === s.storage.fullSlots && s.stats.memMB < JSON.parse(ok(['--hu-estimate', 'turn16.json'], d)).stats.memMB);
  assert.equal(JSON.parse(ok(['--hu-check64', 's8.husol'], d)).iterations, 10);
  // resume errors: missing file (3), not a checkpoint (3), another cfg (3), another core (3), maxIter not above it (2)
  refused(['--hu-solve', 'turn32.json', 'o.husol', 'resume=missing.ck', 'checkEvery=5'], d, 3, /resume: Cannot open/);
  fs.writeFileSync(path.join(d, 'junk.ck'), 'junk junk junk');
  refused(['--hu-solve', 'turn32.json', 'o.husol', 'resume=junk.ck', 'checkEvery=5'], d, 3, /Not an EightMax checkpoint/);
  solve(d, 'turn32.json', 'o.husol', ['maxIter=10', 'checkEvery=5', 'checkpoint=t.ck']);
  refused(['--hu-solve', 'turn16.json', 'o.husol', 'resume=t.ck', 'checkEvery=5'], d, 3, /another cfg/);
  refused(['--hu-solve', 'turn32.json', 'o.husol', 'resume=t.ck', 'checkEvery=5', 'maxIter=10'], d, 2, /maxIter \(10\) must be above it/);
  refused(['--hu-solve', 'turn32.json', 'o.husol', 'resume=t.ck', 'checkEvery=5', 'layout=compact', 'maxIter=20'], d, 3, /does not match this tree and storage/);
  if (JSON.parse(ok(['--capabilities'])).huSolver.cores.includes('sse')) refused(['--hu-solve', 'turn32.json', 'o.husol', 'resume=t.ck', 'checkEvery=5', 'core=sse', 'maxIter=20'], d, 3, /made by core/);
  // S3 review: the checkpoint records the build, det and checkEvery; another checkEvery is refused (another build likewise)
  const build = ok(['--build-id']).trim().replace(/^EightMaxBuild=/, '');
  const tb = fs.readFileSync(path.join(d, 't.ck')), tL = tb.readUInt32LE(8), tK = tb.readUInt32LE(12 + tL), tM = tb.readUInt32LE(16 + tL + tK);
  assert.equal(tb.subarray(20 + tL + tK, 20 + tL + tK + tM).toString('latin1'), 'build=' + build + ';det=1;checkEvery=5');
  refused(['--hu-solve', 'turn32.json', 'o.husol', 'resume=t.ck', 'checkEvery=10', 'maxIter=20'], d, 3, /written by the run 'build=[0-9a-f]+;det=1;checkEvery=5'; this run is 'build=[0-9a-f]+;det=1;checkEvery=10'/);
  const b = fs.readFileSync(path.join(d, 't.ck'));
  fs.writeFileSync(path.join(d, 'cut.ck'), b.subarray(0, b.length - 9)); refused(['--hu-solve', 'turn32.json', 'o.husol', 'resume=cut.ck', 'checkEvery=5', 'maxIter=20'], d, 3, /damaged|truncated/);
  const f = Buffer.from(b); f[f.length - 200] ^= 1; fs.writeFileSync(path.join(d, 'flip.ck'), f);
  refused(['--hu-solve', 'turn32.json', 'o.husol', 'resume=flip.ck', 'checkEvery=5', 'maxIter=20'], d, 3, /checksum/);
  // an unwritable checkpoint: the solution is saved and printed, then exit 4
  const w = run(['--hu-solve', 'turn32.json', 'w.husol', 'maxIter=5', 'checkEvery=5', 'checkpoint=' + path.join('no', 'dir', 'x.ck')], d);
  assert.equal(w.status, 4); assert.match(w.stderr, /cannot write the checkpoint .*The solution was saved/); assert.ok(fs.existsSync(path.join(d, 'w.husol')));
  assert.ok(JSON.parse(w.stdout).checkpoint.error);
});

test('5.37 hu: a solve resumed from its checkpoint gives the uninterrupted solve bit for bit', { skip, timeout: 600000 }, (t) => {
  const d = tmp(t); write(d);
  for (const [cfg, extra] of [['turn32.json', ['layout=compact']], ['turn16.json', []], ['turnRake.json', ['layout=compact']], ['flopAllin.json', ['threads=2']]]) {
    const base = ['checkEvery=5', ...extra];
    const a = solve(d, cfg, 'a.husol', ['maxIter=40', ...base]);
    const p = solve(d, cfg, 'p.husol', ['maxIter=15', ...base, 'checkpoint=c.ck', 'checkpointEvery=10']);
    assert.equal(p.checkpoint.written, 2); assert.equal(p.checkpoint.lastIteration, 15); assert.equal(p.checkpoint.sha256, fileSha(d, 'c.ck'));
    assert.equal(fs.readFileSync(path.join(d, 'c.ck')).subarray(0, 8).toString('latin1'), 'EM8SOL4\0');
    const b = solve(d, cfg, 'b.husol', ['maxIter=40', ...base, 'resume=c.ck']);
    assert.deepEqual(b.resumedFrom, { iterations: 15, sha256: p.checkpoint.sha256 });
    assert.equal(fileSha(d, 'b.husol'), fileSha(d, 'a.husol'), cfg); assert.equal(b.exploitabilityPct, a.exploitabilityPct); assert.equal(b.iterations, 40);
    assert.deepEqual(checksOf(b), checksOf(a).filter((c) => c[0] > 15), cfg);
    // a checkpoint at the end extends the solve
    const e = solve(d, cfg, 'e.husol', ['maxIter=40', ...base, 'checkpoint=e.ck']); assert.equal(e.checkpoint.lastIteration, 40);
    const x = solve(d, cfg, 'x.husol', ['maxIter=50', ...base, 'resume=e.ck']), y = solve(d, cfg, 'y.husol', ['maxIter=50', ...base]);
    assert.equal(fileSha(d, 'x.husol'), fileSha(d, 'y.husol'), cfg);
  }
});

test('5.37 hu: a solve killed after a checkpoint and resumed gives the uninterrupted solve bit for bit', { skip, timeout: 600000 }, async (t) => {
  const d = tmp(t); write(d);
  const opts = ['target=0', 'maxIter=400', 'checkEvery=5', 'layout=compact'];
  const a = solve(d, 'flopAllin.json', 'a.husol', opts);
  const ch = cp.spawn(C.cli, ['--hu-solve', 'flopAllin.json', 'k.husol', ...opts, 'checkpoint=k.ck', 'checkpointEvery=20'], { cwd: d, stdio: 'ignore' });
  const done = new Promise((res) => ch.on('exit', (code, sig) => res({ code, sig })));
  for (let i = 0; i < 3000 && !fs.existsSync(path.join(d, 'k.ck')); i++) await new Promise((r) => setTimeout(r, 5));
  ch.kill('SIGKILL'); const ex = await done;
  assert.ok(fs.existsSync(path.join(d, 'k.ck')), 'a checkpoint was written before the kill');
  const at = fs.readFileSync(path.join(d, 'k.ck')); const L = at.readUInt32LE(8), K = at.readUInt32LE(12 + L), M = at.readUInt32LE(16 + L + K), it = at.readInt32LE(12 + L + 4 + K + 4 + M + 4 + 24 + 4);
  assert.equal(ex.sig, 'SIGKILL', 'the solve was killed before its end (' + JSON.stringify(ex) + ')'); assert.ok(it > 0 && it < 400);
  const b = solve(d, 'flopAllin.json', 'b.husol', [...opts, 'resume=k.ck']);
  assert.equal(b.resumedFrom.iterations, it); assert.equal(it % 20, 0);   // the first check at or after each multiple of checkpointEvery (checkEvery 5)
  assert.equal(fileSha(d, 'b.husol'), fileSha(d, 'a.husol')); assert.equal(b.exploitabilityPct, a.exploitabilityPct);
  assert.deepEqual(checksOf(b), checksOf(a).filter((c) => c[0] > it));
});

// S3 review (MAJOR-1): a resumed solve with a target stops where the uninterrupted solve stops, with its bits
test('5.37 hu: a resumed solve with target > 0 stops at the uninterrupted solve\'s iteration with its bits', { skip, timeout: 600000 }, (t) => {
  const d = tmp(t); write(d);
  for (const [cfg, extra] of [['turn16.json', []], ['turn32.json', ['layout=compact', 'threads=2']]]) {
    const base = ['checkEvery=5', ...extra];
    const probe = solve(d, cfg, 'p.husol', ['maxIter=80', ...base]);
    const at = checksOf(probe).find((c) => c[0] === 45); assert.ok(at, cfg + ': a check at 45');
    const target = String(at[1]);   // %.17g: the exact double, so the uninterrupted solve stops at the first check <= it
    const stop = checksOf(probe).find((c) => c[0] >= 10 && c[1] <= at[1])[0]; assert.ok(stop > 20, cfg + ': stops after the checkpoint (' + stop + ')');
    const a = solve(d, cfg, 'a.husol', ['target=' + target, 'maxIter=80', ...base]);
    assert.equal(a.iterations, stop); assert.equal(a.targetReached, true);
    solve(d, cfg, 'c.husol', ['target=' + target, 'maxIter=20', ...base, 'checkpoint=c.ck']);
    const b = solve(d, cfg, 'b.husol', ['target=' + target, 'maxIter=80', ...base, 'resume=c.ck']);
    assert.equal(b.resumedFrom.iterations, 20); assert.equal(b.iterations, a.iterations, cfg); assert.equal(b.targetReached, true);
    assert.equal(fileSha(d, 'b.husol'), fileSha(d, 'a.husol'), cfg); assert.equal(b.exploitabilityPct, a.exploitabilityPct);
    assert.deepEqual(checksOf(b), checksOf(a).filter((c) => c[0] > 20), cfg);
  }
});
