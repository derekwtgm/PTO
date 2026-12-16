'use strict';
// EightMax 5.37 package T (m66-design 8.1 item 2): deterministic checkpoints in one tool with a JSON verdict.
// (a) MCCFR (state format EMMW4): train N deals uninterrupted; train N/2, save, resume the saved state for N/2 more
//     (mwcli spec N/2 THREADS out.state MEM in.state); the resumed state must equal the uninterrupted state byte for
//     byte. Specs: the 8-max preflop fixture with deal streams (several threads train) and its shared-stream variant
//     (the Workbench shape). Thread pairs (save, resume): 1/1, 2/2, 1/2, 2/1 (more with --threads).
// (b) heads-up DCFR (checkpoint format EM8SOL4, package S3): solve 2K iterations uninterrupted; solve K with
//     checkpoint=, resume= to 2K: same solution bytes, same iteration count and the same exploitability checks after
//     K. checkEvery 10, det=1, core auto. Trees flop-f32 and turn-16 (validation/5.37/S3/hu-cfgs-537.cjs). Same thread
//     pairs. Plus one KILLED run (flop-f32): a solve to 2K with checkpointEvery=10 is killed (SIGKILL; on Windows
//     TerminateProcess) after its first checkpoint, then resumed to 2K: the uninterrupted solution.
// No periodic checkpoint exists for mwcli MCCFR training (the state is written when the call ends), so (a) has no
// killed case; the desktop host's checkpoints are tested by the regression suite (checkpoint.test.js, v57*).
// usage: node checkpoint-537.cjs --mwcli MWCLI --out OUT.json --work DIR [--scale local|ci] [--threads 1,2]
// Exit status: 0 PASS; 1 FAIL; 2 usage error.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const L = require('./lib-537.cjs');
const argv = process.argv.slice(2);
const ROOT = path.resolve(__dirname, '../../..');
const M = L.arg(argv, 'mwcli') && path.resolve(L.arg(argv, 'mwcli')), OUT = L.arg(argv, 'out') && path.resolve(L.arg(argv, 'out'));
const WORK = path.resolve(L.arg(argv, 'work', fs.mkdtempSync(path.join(os.tmpdir(), 'ckpt537-'))));
if (!M || !OUT) { console.error('usage: node checkpoint-537.cjs --mwcli MWCLI --out OUT.json --work DIR [--scale local|ci] [--threads 1,2]'); process.exit(2); }
const SCALE = L.arg(argv, 'scale', 'local');
const SIZES = { local: { deal: 2000, shared: 40000, huK: 20 }, ci: { deal: 8000, shared: 200000, huK: 40 } }[SCALE];
if (!SIZES) { console.error('scale must be local or ci'); process.exit(2); }
const TS = (L.arg(argv, 'threads') || '1,2').split(',').map(Number);
const PAIRS = []; for (const a of TS) for (const b of TS) PAIRS.push([a, b]);
fs.mkdirSync(WORK, { recursive: true });
const env = { ...process.env, EIGHTMAX_GPU: 'off' };
const run = (args) => cp.spawnSync(M, args.map(String), { cwd: WORK, env, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 1800000 });
const say = (s) => process.stdout.write(s + '\n');
const magic = (p) => { const b = Buffer.alloc(8); const fd = fs.openSync(p, 'r'); fs.readSync(fd, b, 0, 8, 0); fs.closeSync(fd); return b.toString('latin1').replace(/[^\x20-\x7e]/g, '.'); };
const doc = { format: 'eightmax-537-checkpoints', version: 1, tool: 'validation/5.37/T/checkpoint-537.cjs', design: 'm66-design 8.1 item 2', scale: SCALE, threadPairs: PAIRS,
  program: L.program(M), machine: L.machine(M), mccfr: [], hu: [], huKilled: [], started: new Date().toISOString() };
function train(spec, deals, threads, out, inState) {
  const r = run([spec, deals, threads, out, 2048, ...(inState ? [inState] : [])]);
  if (r.status !== 0) throw new Error('training failed: ' + r.stderr.slice(0, 400));
  const j = L.lastJson(r.stdout); return { sha256: L.sha256File(out), magic: magic(out), iterations: j.iterations, trainingDeals: j.trainingDeals, threads: j.threads, limitReached: j.limitReached };
}
// (a) MCCFR
const specs = { 'mccfr-deal': ['source/tests/fixtures/es-preflop8.json', SIZES.deal], 'mccfr-shared': ['validation/5.37/T/inputs/preflop8-shared.spec.json', SIZES.shared] };
for (const [name, [rel, N]] of Object.entries(specs)) {
  const spec = path.join(ROOT, rel);
  try {
    const ref = {}; for (const t of TS) { ref[t] = train(spec, N, t, path.join(WORK, 'u.state')); }
    for (const [a, b] of PAIRS) {
      const half = train(spec, N / 2, a, path.join(WORK, 'c.state'));
      const res = train(spec, N / 2, b, path.join(WORK, 'r.state'), path.join(WORK, 'c.state'));
      const row = { spec: name, iterations: N, saveAt: N / 2, saveThreads: a, resumeThreads: b, checkpointMagic: half.magic, checkpointSha256: half.sha256,
        resumed: { sha256: res.sha256, iterations: res.iterations, trainingDeals: res.trainingDeals }, uninterrupted: { sha256: ref[b].sha256, iterations: ref[b].iterations, trainingDeals: ref[b].trainingDeals, threads: ref[b].threads },
        uninterruptedSameForEveryThreadCount: new Set(Object.values(ref).map((x) => x.sha256)).size === 1, limitReached: half.limitReached || res.limitReached || ref[b].limitReached };
      row.identical = row.resumed.sha256 === row.uninterrupted.sha256 && row.resumed.iterations === row.uninterrupted.iterations && !row.limitReached;
      doc.mccfr.push(row); say(`${name} save ${a} resume ${b}: ${row.identical ? 'identical' : 'DIFFERENT'} ${row.resumed.sha256.slice(0, 16)}`);
    }
  } catch (e) { doc.mccfr.push({ spec: name, error: String(e.message || e), identical: false }); say(name + ' ERROR ' + e.message); }
  for (const f of ['u.state', 'c.state', 'r.state']) fs.rmSync(path.join(WORK, f), { force: true });
}
// (b) heads-up DCFR
const { CFGS } = require('../S3/hu-cfgs-537.cjs');
const K = SIZES.huK, base = ['target=0', 'checkEvery=10', 'det=1'];
const solve = (args) => { const r = run(['--hu-solve', ...args]); if (r.status !== 0) throw new Error(args.join(' ') + ': ' + r.stderr.slice(0, 400)); return JSON.parse(r.stdout); };
const checksAfter = (s, k) => s.checks.filter((c) => c.it > k).map((c) => [c.it, c.ex, c.chips]);
for (const tree of ['flop-f32', 'turn-16']) {
  const cfg = path.join(WORK, tree + '.json'); fs.writeFileSync(cfg, JSON.stringify(CFGS[tree]));
  try {
    const ref = {}; for (const t of TS) ref[t] = solve([cfg, 'u.husol', ...base, 'maxIter=' + 2 * K, 'threads=' + t]);
    for (const [a, b] of PAIRS) {
      const c = solve([cfg, 'c.husol', ...base, 'maxIter=' + K, 'threads=' + a, 'checkpoint=c.ck']);
      const ckMagic = magic(path.join(WORK, 'c.ck')), ckSha = L.sha256File(path.join(WORK, 'c.ck'));
      const r = solve([cfg, 'r.husol', ...base, 'maxIter=' + 2 * K, 'threads=' + b, 'resume=c.ck']);
      const u = ref[b];
      const row = { tree, iterations: 2 * K, checkpointAt: c.iterations, saveThreads: a, resumeThreads: b, core: r.core, checkpointMagic: ckMagic, checkpointSha256: ckSha,
        resumedFrom: r.resumedFrom, resumed: { sha256: r.solution.sha256, iterations: r.iterations }, uninterrupted: { sha256: u.solution.sha256, iterations: u.iterations, core: u.core },
        uninterruptedSameForEveryThreadCount: new Set(Object.values(ref).map((x) => x.solution.sha256)).size === 1,
        sameChecksAfterResumePoint: JSON.stringify(checksAfter(r, K)) === JSON.stringify(checksAfter(u, K)) };
      row.identical = row.resumed.sha256 === row.uninterrupted.sha256 && r.iterations === u.iterations && row.sameChecksAfterResumePoint && r.core === u.core;
      doc.hu.push(row); say(`hu ${tree} save ${a} resume ${b}: ${row.identical ? 'identical' : 'DIFFERENT'} ${row.resumed.sha256.slice(0, 16)}`);
    }
    if (tree === 'flop-f32') {   // killed run (the flop tree: about 0.07 s an iteration here, so the kill comes before the end)
      // checkpointEvery=10; killed as soon as the first checkpoint file exists (written through a temporary file and a
      // rename, so an existing file is complete). Proof that the kill came first: no solution file, and a resume point
      // below the last iteration. A solve that ended before the kill proves nothing and the case FAILS.
      const t = TS[TS.length - 1], ck = path.join(WORK, 'k.ck'), ks = path.join(WORK, 'k.husol');
      for (const f of [ck, ks]) fs.rmSync(f, { force: true });
      const p = cp.spawn(M, ['--hu-solve', cfg, 'k.husol', ...base, 'maxIter=' + 2 * K, 'threads=' + t, 'checkpoint=k.ck', 'checkpointEvery=10'], { cwd: WORK, env, stdio: 'ignore' });
      const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms), t0 = Date.now();
      while (!fs.existsSync(ck) && Date.now() - t0 < 600000) sleep(10);
      const killSentAfterMs = Date.now() - t0; let signalled = false;
      try { signalled = p.kill('SIGKILL'); } catch { signalled = false; }
      sleep(300);
      const solutionWritten = fs.existsSync(ks), ckBytes = fs.existsSync(ck) ? fs.statSync(ck).size : 0;
      const r = solve([cfg, 'r.husol', ...base, 'maxIter=' + 2 * K, 'threads=' + t, 'resume=k.ck']);
      const u = ref[t];
      const row = { tree, threads: t, iterations: 2 * K, killSentAfterMs, signalled, solutionFileWrittenBeforeTheKill: solutionWritten, checkpointBytes: ckBytes, resumedFrom: r.resumedFrom,
        resumed: { sha256: r.solution.sha256, iterations: r.iterations }, uninterrupted: { sha256: u.solution.sha256, iterations: u.iterations } };
      row.killedBeforeTheEnd = signalled && !solutionWritten && !!(r.resumedFrom && r.resumedFrom.iterations < 2 * K);
      row.identical = row.killedBeforeTheEnd && row.resumed.sha256 === row.uninterrupted.sha256 && r.iterations === u.iterations;
      doc.huKilled.push(row); say(`hu ${tree} killed after ${killSentAfterMs} ms, resumed from ${r.resumedFrom && r.resumedFrom.iterations}: ${row.identical ? 'identical' : 'NOT PROVED'}`);
    }
  } catch (e) { doc.hu.push({ tree, error: String(e.message || e), identical: false }); say('hu ' + tree + ' ERROR ' + e.message); }
  for (const f of fs.readdirSync(WORK)) if (/\.(husol|ck|ck\.tmp)$/.test(f)) fs.rmSync(path.join(WORK, f), { force: true });
}
const all = [...doc.mccfr, ...doc.hu, ...doc.huKilled];
doc.summary = { mccfrCases: doc.mccfr.length, mccfrIdentical: doc.mccfr.filter((r) => r.identical).length, huCases: doc.hu.length, huIdentical: doc.hu.filter((r) => r.identical).length,
  huKilledCases: doc.huKilled.length, huKilledIdentical: doc.huKilled.filter((r) => r.identical).length };
doc.verdict = all.length && all.every((r) => r.identical) ? 'PASS' : 'FAIL';
doc.verdictRule = 'PASS only if every case resumed to the uninterrupted bytes (MCCFR state SHA-256; heads-up solution SHA-256, iteration count and checks after the resume point)';
doc.finished = new Date().toISOString();
fs.writeFileSync(OUT, L.hidePaths(JSON.stringify(doc, null, 1), [[WORK, '<work>'], [ROOT, '<em537>/src'], [os.tmpdir(), '<tmp>'], [os.homedir(), '<home>']]) + '\n');
say(JSON.stringify({ verdict: doc.verdict, ...doc.summary }));
process.exit(doc.verdict === 'PASS' ? 0 : 1);
