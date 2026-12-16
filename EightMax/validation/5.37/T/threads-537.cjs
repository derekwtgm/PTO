'use strict';
// EightMax 5.37 package T (m66-design 8.1 item 1): thread configurations.
// Per thread count and workload: wall time, the rate (deals/s, iterations/s, samples/s), peak RSS and the result hash;
// the speed-up against 1 thread; whether the result bits are identical across thread counts. The engine claims
// determinism for every workload here (inputs/plan-537.json "determinism"), so a difference is a FAIL, never hidden.
// Workloads (inputs/plan-537.json): mccfr-deal (8-max preflop MCCFR, deal streams, batchDeals 16; thread choice
// "auto" = the engine's measured choice, the product behaviour, and "fixed" = EIGHTMAX_THREAD_CHOICE=fixed, every
// update on all threads), mccfr-shared (the Workbench shape: one traversal thread whatever is asked), hu-dcfr (heads-up
// flop DCFR, checkEvery 10, det=1, core auto), ev-sampled (--ev method sampled on a state trained once).
// Each run is labelled from the EFFECTIVE engine thread count (engine.threads in the program's output), not from the
// requested count: "oversubscribed" only if the engine really ran more threads than the machine's logical processors
// (MCCFR training does: it takes the count as given); "clamped to N" where the engine used fewer threads than asked
// (--hu-solve threads= and --ev "threads" are clamped to the logical processors, so on a 4-CPU machine a request of 8
// runs 4 threads and is NOT oversubscribed; mccfr-shared always runs 1 traversal thread). A workload whose runs all
// used the same effective count (mccfr-shared) is a single-thread control: its identical hashes test that the thread
// argument does not change the result, not multi-thread determinism (threadingTested false).
// Speed-ups and rates are measurements, not gates.
// usage: node threads-537.cjs --mwcli MWCLI --out OUT.json --work DIR [--scale local|ci|pc] [--threads 1,2,4,8]
//          [--workloads mccfr-deal,mccfr-shared,hu-dcfr,ev-sampled] [--repeats N] [--timeout-s 1800] [--label TEXT]
// Exit status: 0 every determinism verdict PASS; 1 a FAIL; 2 usage or setup error.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const L = require('./lib-537.cjs');
const argv = process.argv.slice(2);
const ROOT = path.resolve(__dirname, '../../..');
const PLAN = JSON.parse(fs.readFileSync(path.join(__dirname, 'inputs/plan-537.json'), 'utf8'));
const M = L.arg(argv, 'mwcli') && path.resolve(L.arg(argv, 'mwcli')), OUT = L.arg(argv, 'out') && path.resolve(L.arg(argv, 'out'));
const WORK = path.resolve(L.arg(argv, 'work', fs.mkdtempSync(path.join(os.tmpdir(), 'threads537-'))));
if (!M || !OUT) { console.error('usage: node threads-537.cjs --mwcli MWCLI --out OUT.json --work DIR [--scale local|ci|pc] [--threads ...]'); process.exit(2); }
const SCALE = L.arg(argv, 'scale', 'local');
if (!PLAN.threads[SCALE]) { console.error('unknown scale ' + SCALE); process.exit(2); }
const THREADS = (L.arg(argv, 'threads') || PLAN.threads[SCALE].join(',')).split(',').map(Number);
const WORKLOADS = (L.arg(argv, 'workloads') || Object.keys(PLAN.workloads).join(',')).split(',');
const REPEATS = Number(L.arg(argv, 'repeats', PLAN.repeats[SCALE]));
const TIMEOUT = Number(L.arg(argv, 'timeout-s', 1800)) * 1000;
const LOGICAL = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
fs.mkdirSync(WORK, { recursive: true });
const abs = (rel) => path.join(ROOT, rel);
const say = (s) => process.stdout.write(s + '\n');

function envWith(extra) { const e = { ...process.env, EIGHTMAX_GPU: 'off' }; for (const [k, v] of Object.entries(extra || {})) if (v == null) delete e[k]; else e[k] = v; return e; }
// effective threads = the count the engine reports it ran (engine.threads); null when the run printed nothing
function label(row) {
  const eff = row.engine && Number.isInteger(row.engine.threads) ? row.engine.threads : null;
  row.effectiveThreads = eff;
  row.oversubscribed = eff == null ? null : eff > LOGICAL;
  const req = row.threadsRequested, parts = [];
  if (eff != null && row.workload === 'mccfr-shared' && eff === 1 && req > 1) parts.push(`1 traversal thread (shared stream; ${req} asked)`);
  else if (eff != null && eff < req) parts.push(`clamped to ${eff} by the engine (${req} asked)`);
  if (eff != null && eff > LOGICAL) parts.push(`oversubscribed (${eff} engine threads on ${LOGICAL} logical processors)`);
  row.threadLabel = eff == null ? 'unknown (no engine output)' : parts.length ? parts.join(', ') : `${eff} engine threads`;
}
function runOne(workload, threads, choice, rep, ctx) {
  const w = PLAN.workloads[workload], tag = `${workload}-${choice}-t${threads}-r${rep}`;
  const row = { workload, choice, threads, threadsRequested: threads, repeat: rep, loadBefore: process.platform === 'win32' ? null : os.loadavg()[0] };
  let r, out;
  if (workload === 'mccfr-deal' || workload === 'mccfr-shared') {
    const state = path.join(WORK, tag + '.state');
    r = L.measure(M, [abs(w.spec), w.iterations[SCALE], threads, state, w.memMiB[SCALE]], { cwd: WORK, env: envWith({ EIGHTMAX_THREAD_CHOICE: choice === 'fixed' ? 'fixed' : null }), timeoutMs: TIMEOUT });
    out = L.lastJson(r.stdout);
    if (r.exit === 0 && out && fs.existsSync(state)) {
      Object.assign(row, { resultHash: L.sha256File(state), resultHashOf: 'state file SHA-256', stateBytes: fs.statSync(state).size,
        engine: { iterations: out.iterations, trainingDeals: out.trainingDeals, threads: out.threads, threadChoice: out.threadChoice, wallSeconds: out.wallSeconds, processPeakRssMiB: out.processPeakRssMiB, rows: out.rows, limitReached: out.limitReached },
        rate: { unit: 'deals/s', value: out.trainingDeals / out.wallSeconds, basis: 'trainingDeals / engine wallSeconds' } });
      if (out.limitReached) row.note = 'the memory limit stopped the training early: the work differs from the other thread counts';
    }
    fs.rmSync(state, { force: true });
  } else if (workload === 'hu-dcfr') {
    const sol = path.join(WORK, tag + '.husol');
    r = L.measure(M, ['--hu-solve', abs(w.cfg[SCALE]), sol, 'target=0', 'maxIter=' + w.maxIter[SCALE], 'checkEvery=' + w.checkEvery, 'det=1', 'threads=' + threads], { cwd: WORK, env: envWith(), timeoutMs: TIMEOUT });
    out = L.lastJson(r.stdout);
    if (r.exit === 0 && out && fs.existsSync(sol)) {
      const fileHash = L.sha256File(sol);
      Object.assign(row, { resultHash: fileHash, resultHashOf: 'solution file SHA-256', engineSolutionSha256Matches: out.solution && out.solution.sha256 === fileHash,
        checksHash: L.sha256Text(JSON.stringify((out.checks || []).map((c) => [c.it, c.ex, c.chips]))),
        engine: { iterations: out.iterations, core: out.core, threads: out.threads, threadsRequested: out.threadsRequested, det: out.det, exploitabilityPct: out.exploitabilityPct, seconds: out.seconds, secondsIterating: out.secondsIterating, processPeakRssMiB: out.processPeakRssMiB, memMB: out.memMB },
        rate: { unit: 'iterations/s', value: out.iterations / out.secondsIterating, basis: 'iterations / engine secondsIterating (exploitability checks excluded)' } });
    }
    fs.rmSync(sol, { force: true });
  } else if (workload === 'ev-sampled') {
    const req = path.join(WORK, tag + '.req.json');
    fs.writeFileSync(req, JSON.stringify({ ...w.request, samples: w.samples[SCALE], threads }));
    r = L.measure(M, ['--ev', abs(w.spec), ctx.evState, req], { cwd: WORK, env: envWith(), timeoutMs: TIMEOUT });
    out = L.lastJson(r.stdout);
    if (r.exit === 0 && out) {
      const c = JSON.parse(JSON.stringify(out)); for (const k of w.volatile) L.dropPath(c, k);
      Object.assign(row, { resultHash: L.sha256Text(JSON.stringify(c)), resultHashOf: 'SHA-256 of the response without ' + w.volatile.join(', '),
        evBits: (out.hands || []).map((h) => h.evBits), engine: { status: out.status, samplesRequested: out.samplesRequested, threads: out.threads, elapsedMs: out.elapsedMs, samples: (out.hands || []).map((h) => h.samples) },
        rate: { unit: 'samples/s', value: (out.hands && out.hands[0] ? out.hands[0].samples : 0) / (out.elapsedMs / 1000), basis: 'samples of the hand / engine elapsedMs' } });
      if (out.status !== 'completed') row.note = 'the EV did not complete (status ' + out.status + ')';
    }
    fs.rmSync(req, { force: true });
  }
  label(row);
  Object.assign(row, { exit: r.exit, timedOut: r.timedOut, wallSeconds: r.wallSeconds, peakRssMiB: r.peakRssMiB, peakRssMethod: r.peakRssMethod });
  if (r.exit !== 0) row.error = (r.stderr || r.wrapperError || '').trim().slice(0, 600);
  row.class = r.timedOut ? 'TIMED OUT' : r.exit === 0 && row.resultHash ? 'completed' : 'FAIL';
  say(`${tag}: ${row.class} wall ${r.wallSeconds.toFixed(2)} s, ${row.rate ? row.rate.value.toFixed(1) + ' ' + row.rate.unit : '-'}, peak ${r.peakRssMiB} MiB, ${row.resultHash ? row.resultHash.slice(0, 16) : '-'}`);
  return row;
}

const doc = { format: 'eightmax-537-threads', version: 1, tool: 'validation/5.37/T/threads-537.cjs', design: 'm66-design 8.1 item 1', label: L.arg(argv, 'label', null),
  scale: SCALE, threads: THREADS, repeats: REPEATS, program: L.program(M), machine: L.machine(M), logicalProcessors: LOGICAL,
  peakRssNote: 'peakRssMiB: measured outside the program (method per row: python-rusage = ru_maxrss of the child on Linux, at least the wrapper\'s RSS at the fork: rusage-floor.txt measured 9.6 MiB for a child of an 8.6 MiB parent; powershell-poll = PeakWorkingSet64 polled every 50 ms on Windows, a lower bound). engine.processPeakRssMiB: the program\'s own figure (training and --hu-solve only).',
  started: new Date().toISOString(), rows: [], workloads: {} };
const ctx = {};
try {
  if (WORKLOADS.includes('ev-sampled')) {
    const w = PLAN.workloads['ev-sampled']; ctx.evState = path.join(WORK, 'ev-train.state');
    const t = L.measure(M, [abs(w.spec), w.train.deals, w.train.threads, ctx.evState, w.train.memMiB], { cwd: WORK, env: envWith(), timeoutMs: TIMEOUT });
    if (t.exit !== 0) throw new Error('training the EV state failed: ' + t.stderr.slice(0, 400));
    doc.evState = { sha256: L.sha256File(ctx.evState), deals: w.train.deals, threads: w.train.threads };
  }
  for (const wl of WORKLOADS) {
    const w = PLAN.workloads[wl]; if (!w) throw new Error('unknown workload ' + wl);
    for (const choice of w.choices || ['-']) for (let rep = 1; rep <= REPEATS; rep++) for (const t of THREADS) doc.rows.push(runOne(wl, t, choice, rep, ctx));
  }
} catch (e) { doc.setupError = String(e && e.message || e); }
if (ctx.evState) fs.rmSync(ctx.evState, { force: true });
// per workload and thread choice: determinism verdict and speed-ups (median wall time over the repeats)
for (const wl of WORKLOADS) for (const choice of (PLAN.workloads[wl] || {}).choices || ['-']) {
  const rows = doc.rows.filter((r) => r.workload === wl && r.choice === choice), key = wl + (choice === '-' ? '' : ':' + choice);
  if (!rows.length) { doc.workloads[key] = { verdict: 'NOT RUN', reason: doc.setupError || 'no runs' }; continue; }
  const hashes = [...new Set(rows.filter((r) => r.resultHash).map((r) => r.resultHash))];
  const failed = rows.filter((r) => r.class !== 'completed');
  const per = {};
  for (const t of THREADS) {
    const rs = rows.filter((r) => r.threads === t && r.class === 'completed');
    per[t] = { runs: rs.length, medianWallSeconds: L.median(rs.map((r) => r.wallSeconds)), medianRate: L.median(rs.map((r) => r.rate && r.rate.value)), rateUnit: rs[0] && rs[0].rate ? rs[0].rate.unit : null,
      maxPeakRssMiB: rs.length ? Math.max(...rs.map((r) => r.peakRssMiB || 0)) : null, maxEnginePeakRssMiB: rs.some((r) => r.engine && r.engine.processPeakRssMiB != null) ? Math.max(...rs.map((r) => (r.engine && r.engine.processPeakRssMiB) || 0)) : null,
      engineThreads: [...new Set(rs.map((r) => r.effectiveThreads))], oversubscribed: rs.length ? rs.some((r) => r.oversubscribed) : null,
      threadLabels: [...new Set(rs.map((r) => r.threadLabel))], hashes: [...new Set(rs.map((r) => r.resultHash))] };
  }
  const base = per[1] && per[1].medianWallSeconds;
  for (const t of THREADS) per[t].speedupVs1 = base && per[t].medianWallSeconds ? base / per[t].medianWallSeconds : null;
  const effSet = [...new Set(rows.filter((r) => r.effectiveThreads != null).map((r) => r.effectiveThreads))].sort((a, b) => a - b);
  const threadingTested = effSet.length > 1;
  const verdict = failed.some((r) => r.class === 'TIMED OUT') ? 'TIMED OUT' : failed.length ? 'FAIL' : hashes.length === 1 ? 'PASS' : 'FAIL';
  doc.workloads[key] = { verdict, identicalAcrossThreadCounts: hashes.length === 1 && !failed.length, effectiveThreadCounts: effSet, threadingTested,
    kind: threadingTested ? 'multi-thread determinism' : 'single-thread control (one effective thread count: the thread argument does not change the result; no threading tested)',
    distinctResultHashes: hashes.length, resultHash: hashes.length === 1 ? hashes[0] : null,
    failedRuns: failed.length, perThreads: per, what: PLAN.workloads[wl].what, determinism: PLAN.workloads[wl].determinism,
    ...(wl === 'mccfr-shared' ? { note: 'the engine reports threads 1 for every run: the shared stream trains on one traversal thread; the speed-up is not a thread speed-up' } : {}),
    ...(wl === 'hu-dcfr' || wl === 'ev-sampled' ? { clampNote: 'the engine clamps this workload\'s threads to the logical processors: a request above them repeats the clamped count and is not oversubscribed' } : {}) };
}
const verdicts = Object.values(doc.workloads).map((w) => w.verdict);
doc.verdict = doc.setupError ? 'FAIL' : verdicts.every((v) => v === 'PASS') ? 'PASS' : verdicts.includes('TIMED OUT') && !verdicts.includes('FAIL') ? 'TIMED OUT' : 'FAIL';
doc.verdictRule = 'PASS only if every workload completed at every thread count and gave one result hash; speed-ups and rates are reported, not judged; a single-thread control (threadingTested false) tests no threading';
doc.finished = new Date().toISOString();
fs.writeFileSync(OUT, L.hidePaths(JSON.stringify(doc, null, 1), [[WORK, '<work>'], [ROOT, '<em537>/src'], [os.tmpdir(), '<tmp>'], [os.homedir(), '<home>']]) + '\n');
say(JSON.stringify({ verdict: doc.verdict, workloads: Object.fromEntries(Object.entries(doc.workloads).map(([k, v]) => [k, v.verdict])) }));
process.exit(doc.verdict === 'PASS' ? 0 : 1);
