#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package M2): HEADS-UP DCFR BUDGET MEASUREMENT on cells of the 6.4 PC sample (OFFLINE replay).
 *
 * For each cell (a heads-up postflop decision of the 134-cell sample, tools/solver-coverage-0370m64.cjs buildMatrix ids) the linked analysis
 * (analysis/linked-analyzer.cjs) runs with the 6.5 MCCFR budgets and a measuring DCFR setting: target --target (% of the pot, default 0.3, i.e.
 * below the 0.5 default target so both 1 % and 0.5 % are crossed), at most --max-iter iterations, an exploitability check every --check-every
 * iterations (schedule 'every': the check iterations do not depend on time). Every DCFR stage (flop, turn, river of the chain) gives, from the
 * --hu-solve output (its `checks` list) and --hu-estimate:
 *   seconds per iteration, the first checked iteration with exploitability <= 1 % and <= 0.5 % of the pot (and the seconds to it), the
 *   iterations / exploitability where the solve stopped, the engine's estimate (MiB), the measured peak RSS (MiB), nodes, combos, threads, core.
 * A stage the engine refuses (memory estimate above the memory argument) is recorded as that refusal; later stages of the chain are then NOT RUN.
 *
 *   node tools/hu-budgets-0370m65.cjs --out RUN.jsonl --ids a,b [--threads 1] [--hu-threads N] [--mem 2048] [--hu-mem N|hardware]
 *        [--target 0.3] [--max-iter 2000] [--check-every 5] [--preflop 500000] [--postflop 200000] [--timeout-s 7200 (at most 7200: the analysis limit)] [--dedicated]
 *   node tools/hu-budgets-0370m65.cjs --report-only --out RUN.jsonl [--report OUT.json] [--md OUT.md]
 *   node tools/hu-budgets-0370m65.cjs --thread-sweep OUT.json --cfgs A.cfg.json[,B.cfg.json] [--threads-list 1,2,4] [--repeat 2] [--iters 12] [--check-every 6] [--hu-mem N]
 *        DCFR thread scaling on fixed cfgs (--hu-solve maxIter=iters checkEvery=k): seconds per iteration and the solution SHA-256 per run
 *        (with checkEvery set the solution must be the same for every thread count). Runs are interleaved (1, 2, 4, 1, 2, 4, ...).
 *   --dedicated: the machine runs nothing else (CI runner): memory arguments above 3072 MiB are allowed (this shared development machine: at most 3072).
 * One JSONL line per cell (resume: a cell already in RUN.jsonl is skipped). Engine: the engine manager (EIGHTMAX_M65_MWCLI + _SHA256 on Linux).
 * This tool starts no process itself (the bridge starts mwcli). Exit 0 ok, 2 usage, 3 no engine. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const ROOT = path.join(__dirname, '..');
const TOOL = 'tools/hu-budgets-0370m65.cjs', FORMAT = 'eightmax-workbench-hu-budgets-m65';
const DEFAULT_IDS = Object.freeze(['B:t8:25bb:flop:3bet:facing-bet', 'B:t8:25bb:flop:single-raised:first', 'B:c8:100bb:flop:4bet:first', 'B:t8:25bb:flop:limped:facing-bet',
  'B:t6:25bb:turn:3bet:first', 'B:t8:25bb:turn:3bet:first', 'B:c8:100bb:turn:4bet:facing-bet', 'B:t6:25bb:river:3bet:facing-bet', 'B:t8:25bb:river:3bet:facing-bet', 'B:c8:100bb:river:3bet:facing-bet']);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const r4 = (x) => (fin(x) ? Math.round(x * 10000) / 10000 : null);
const usage = (m) => Object.assign(new Error(m), { usage: true });

/** The stage figures from one --hu-solve output (checks list) and its estimate. */
function stageFigures(tap) {
  const o = tap.output || {}, est = tap.estimate || {}, st = (o.stats || est.stats || {});
  const checks = Array.isArray(o.checks) ? o.checks : [];
  const first = (thr) => { const c = checks.find((x) => fin(x.ex) && x.ex <= thr); return c ? { iterations: c.it, seconds: r4(c.atSeconds), exploitabilityPct: r4(c.ex) } : null; };
  return { stage: tap.stage, street: tap.street, ok: tap.ok, code: tap.code || null, message: tap.ok ? null : String(tap.message || '').slice(0, 300), memMiB: tap.memMiB, memorySource: tap.memorySource || null, engineGuardMiB: tap.engineGuardMiB === undefined ? null : tap.engineGuardMiB, threads: tap.threads,
    estimateMiB: est.stats && fin(est.stats.memMB) ? est.stats.memMB : null, nodes: fin(st.nodes) ? st.nodes : null, combos: Array.isArray(st.combos) ? st.combos : null, boards: fin(st.boards) ? st.boards : null,
    iterations: fin(o.iterations) ? o.iterations : null, exploitabilityPct: fin(o.exploitabilityPct) ? r4(o.exploitabilityPct) : null, targetReached: o.targetReached === undefined ? null : o.targetReached,
    seconds: fin(o.seconds) ? o.seconds : null, secondsIterating: fin(o.secondsIterating) ? o.secondsIterating : null, secondsChecking: fin(o.secondsChecking) ? o.secondsChecking : null,
    secondsPerIteration: fin(o.secondsPerIteration) ? o.secondsPerIteration : null, peakRssMiB: fin(o.processPeakRssMiB) ? o.processPeakRssMiB : null,
    peakMinusEstimateMiB: fin(o.processPeakRssMiB) && est.stats && fin(est.stats.memMB) ? r4(o.processPeakRssMiB - est.stats.memMB) : null,
    core: o.core || null, schedule: o.schedule || null, checkEvery: fin(o.checkEvery) ? o.checkEvery : null, det: fin(o.det) ? o.det : null,
    to1Pct: first(1), to05Pct: first(0.5), checks: checks.map((c) => [c.it, r4(c.ex), r4(c.atSeconds)]), solveMs: tap.solveMs };
}

async function runCells(ids, o) {
  const RHT = require('./record-hands-0370m64.cjs'), C64 = require('./solver-coverage-0370m64.cjs'), HR = require('../src/hand-replay.js');
  const matrix = new Map(C64.buildMatrix().cells.map((c) => [c.id, c]));
  const done = new Set(readJsonl(o.out).map((x) => x.id)), log = o.log || (() => {});
  for (const id of ids) {
    if (done.has(id)) { log(id + ': already in the output (resume)'); continue; }
    const cell = matrix.get(id); if (!cell) { append(o.out, { id, ran: false, reason: 'no such cell in the 6.4 matrix' }); continue; }
    const rec = RHT.runScenario(cell.script), k = rec.summary.heroActionIndex, dp = HR.decisionPoint(rec.record, k);
    const taps = [], trains = [];
    const tap = (kind, v) => { if (kind === 'huSolve') taps.push(v); else if (kind === 'train' && v) trains.push(v); };
    const t0 = Date.now(), load0 = os.loadavg();
    const r = await o.analyzer.analyze(rec.record, k, { source: 'native', payoff: cell.payoff, qualityGate: 'record', budgetStepDown: false, tool: TOOL, onEngineOutputs: tap,
      budgets: { preflop: o.preflop, flop: o.postflop, turn: o.postflop, river: o.postflop },
      limits: { threads: o.threads, memMiB: o.memMiB, evSamples: 2000, evSeed: 7, timeoutMs: o.timeoutMs },
      hu: { maxIter: o.maxIter, targetPct: o.target, checkEvery: o.checkEvery, threads: o.huThreads === undefined ? 'auto' : o.huThreads, memMiB: o.huMem === undefined ? 'auto' : o.huMem } });
    const stages = taps.map(stageFigures);
    const row = { id, street: dp.street, ran: true, resultClass: r.resultClass, route: r.route || null, error: r.errors && r.errors[0] ? r.errors[0].code : null, errorMessage: r.errors && r.errors[0] ? String(r.errors[0].message || '').slice(0, 400) : null,
      wallMs: Date.now() - t0, loadAvgStart: load0.map(r4), loadAvgEnd: os.loadavg().map(r4),
      settings: { threads: o.threads, huThreads: o.huThreads === undefined ? 'auto' : o.huThreads, memMiB: o.memMiB, huMem: o.huMem === undefined ? 'auto' : o.huMem, target: o.target, maxIter: o.maxIter, checkEvery: o.checkEvery, preflop: o.preflop, postflop: o.postflop },
      mccfr: trains.map((t) => ({ stage: t.stage, street: t.street, ok: t.ok, deals: t.totalDeals === undefined ? null : t.totalDeals, wallSeconds: t.wallSeconds === undefined ? null : t.wallSeconds, peakRssMiB: t.peakRssMiB === undefined ? null : t.peakRssMiB })),
      stages, stagesNotRun: (r.linked && r.linked.stages ? [] : []), gtoClaim: false };
    append(o.out, row);
    log(id + ' ' + r.resultClass + (row.error ? ' ' + row.error : '') + ' ' + stages.map((s) => s.street + ': ' + (s.ok ? s.iterations + ' it, ' + s.exploitabilityPct + ' %, ' + s.secondsPerIteration + ' s/it, 0.5 % at ' + (s.to05Pct ? s.to05Pct.iterations : '-') + ', peak ' + s.peakRssMiB + ' MiB (est ' + s.estimateMiB + ')' : 'refused ' + s.code + ' est ' + s.estimateMiB)).join('; ') + ' wall ' + (row.wallMs / 1000).toFixed(1) + ' s');
  }
}
function append(file, obj) { fs.appendFileSync(file, JSON.stringify(obj) + '\n'); }
function readJsonl(file) { if (!file || !fs.existsSync(file)) return []; return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); }

function quantile(a, q) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))]; }
function buildReport(lines, meta) {
  const st = lines.filter((x) => x.ran).flatMap((x) => x.stages.map((s) => Object.assign({ id: x.id, decisionStreet: x.street }, s)));
  const by = {};
  for (const street of ['flop', 'turn', 'river']) {
    const S = st.filter((s) => s.street === street), ok = S.filter((s) => s.ok);
    const it1 = ok.map((s) => s.to1Pct && s.to1Pct.iterations).filter(fin), it05 = ok.map((s) => s.to05Pct && s.to05Pct.iterations).filter(fin);
    by[street] = { stages: S.length, solved: ok.length, refused: S.length - ok.length, secondsPerIteration: { min: quantile(ok.map((s) => s.secondsPerIteration).filter(fin), 0), median: quantile(ok.map((s) => s.secondsPerIteration).filter(fin), 0.5), max: quantile(ok.map((s) => s.secondsPerIteration).filter(fin), 1) },
      iterationsTo1Pct: { reached: it1.length, min: quantile(it1, 0), median: quantile(it1, 0.5), max: quantile(it1, 1) }, iterationsTo05Pct: { reached: it05.length, min: quantile(it05, 0), median: quantile(it05, 0.5), max: quantile(it05, 1) },
      secondsTo05Pct: { max: quantile(ok.map((s) => s.to05Pct && s.to05Pct.seconds).filter(fin), 1) }, estimateMiB: { min: quantile(S.map((s) => s.estimateMiB).filter(fin), 0), max: quantile(S.map((s) => s.estimateMiB).filter(fin), 1) },
      peakMinusEstimateMiB: { min: quantile(ok.map((s) => s.peakMinusEstimateMiB).filter(fin), 0), max: quantile(ok.map((s) => s.peakMinusEstimateMiB).filter(fin), 1) } };
  }
  return { format: FORMAT, version: 1, createdBy: { workbench: require('../src/solver-analysis-result.js').WORKBENCH_CURRENT, tool: TOOL }, offlineOnly: true, gtoClaim: false, accuracyVerified: false, engine: meta.engine || null, machine: meta.machine || null,   // 0.37.0 Milestone 6.6: the running Workbench (was the literal 0.37.0-m6.5)
    note: 'exploitability = the DCFR solver\'s exact best response within the solved bet-size tree (% of the pot): not a GTO claim for the real game', cells: lines.length, byStreet: by, stages: st };
}
function renderMarkdown(rep) {
  const o = ['# Heads-up DCFR budgets - EightMax Test Workbench ' + ((rep.createdBy && rep.createdBy.workbench) || '0.37.0') + ' (tool of Milestone 6.5 package M2)', '', 'Generated by `' + TOOL + '`. OFFLINE replay; ' + rep.note + '. Engine: ' + (rep.engine ? rep.engine.version + ' build `' + rep.engine.build + '`, program SHA-256 `' + rep.engine.programSha256 + '`' : 'not recorded') + '. Machine: ' + (rep.machine ? rep.machine.cpuModel + ', ' + rep.machine.cpus + ' logical, ' + rep.machine.ramGiB + ' GiB, ' + rep.machine.platform : '-') + '.', ''];
  o.push('| street | DCFR stages | solved | refused | s / iteration (min / median / max) | iterations to 1 % (reached; min / median / max) | iterations to 0.5 % (reached; min / median / max) | estimate MiB (min / max) | peak - estimate MiB (min / max) |', '|---|---:|---:|---:|---|---|---|---|---|');
  for (const [s, b] of Object.entries(rep.byStreet)) o.push('| ' + s + ' | ' + b.stages + ' | ' + b.solved + ' | ' + b.refused + ' | ' + [b.secondsPerIteration.min, b.secondsPerIteration.median, b.secondsPerIteration.max].join(' / ') + ' | ' + b.iterationsTo1Pct.reached + '; ' + [b.iterationsTo1Pct.min, b.iterationsTo1Pct.median, b.iterationsTo1Pct.max].join(' / ') + ' | ' + b.iterationsTo05Pct.reached + '; ' + [b.iterationsTo05Pct.min, b.iterationsTo05Pct.median, b.iterationsTo05Pct.max].join(' / ') + ' | ' + b.estimateMiB.min + ' / ' + b.estimateMiB.max + ' | ' + b.peakMinusEstimateMiB.min + ' / ' + b.peakMinusEstimateMiB.max + ' |');
  o.push('', '| cell | stage | memory MiB (source) | threads | estimate MiB | nodes | result | iterations | exploitability % pot | s / it | to 1 %: it (s) | to 0.5 %: it (s) | peak RSS MiB |', '|---|---|---|---:|---:|---:|---|---:|---:|---:|---|---|---:|');
  for (const s of rep.stages) o.push('| `' + s.id + '` | ' + s.stage + ' ' + s.street + ' | ' + s.memMiB + ' (' + s.memorySource + ') | ' + s.threads + ' | ' + s.estimateMiB + ' | ' + s.nodes + ' | ' + (s.ok ? 'solved' : 'refused ' + s.code) + ' | ' + s.iterations + ' | ' + s.exploitabilityPct + ' | ' + s.secondsPerIteration + ' | ' + (s.to1Pct ? s.to1Pct.iterations + ' (' + s.to1Pct.seconds + ')' : '-') + ' | ' + (s.to05Pct ? s.to05Pct.iterations + ' (' + s.to05Pct.seconds + ')' : '-') + ' | ' + s.peakRssMiB + ' |');
  return o.join('\n') + '\n';
}

function parseArgs(argv) {
  const o = { threads: 1, memMiB: 2048, target: 0.3, maxIter: 2000, checkEvery: 5, preflop: 500000, postflop: 200000, timeoutMs: 7200000 };
  const int = (v, a, lo, hi) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw usage(a + ' must be ' + lo + '..' + hi); return n; };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--out') o.out = next(); else if (a === '--ids') o.ids = next().split(',').filter(Boolean); else if (a === '--report') o.report = next(); else if (a === '--md') o.md = next();
    else if (a === '--report-only') o.reportOnly = true; else if (a === '--dedicated') o.dedicated = true; else if (a === '--quiet') o.quiet = true;
    else if (a === '--threads') o.threads = int(next(), a, 1, 64); else if (a === '--hu-threads') o.huThreads = int(next(), a, 1, 64);
    else if (a === '--mem') o.memMiB = int(next(), a, 64, 16384); else if (a === '--hu-mem') { const v = next(); o.huMem = v === 'hardware' ? 'hardware' : int(v, a, 64, 16384); }
    else if (a === '--target') { o.target = Number(next()); if (!(o.target > 0 && o.target <= 100)) throw usage('--target 0..100'); }
    else if (a === '--max-iter') o.maxIter = int(next(), a, 1, 49000); else if (a === '--check-every') o.checkEvery = int(next(), a, 1, 49000);
    else if (a === '--preflop') o.preflop = int(next(), a, 1000, 10000000); else if (a === '--postflop') o.postflop = int(next(), a, 1000, 10000000);
    else if (a === '--thread-sweep') o.threadSweep = next(); else if (a === '--cfgs') o.cfgs = next().split(',').filter(Boolean);
    else if (a === '--threads-list') o.threadsList = next().split(',').filter(Boolean).map((x) => int(x, a, 1, 64)); else if (a === '--repeat') o.repeat = int(next(), a, 1, 10); else if (a === '--iters') o.iters = int(next(), a, 1, 49000);
    else if (a === '--timeout-s') o.timeoutMs = int(next(), a, 60, 7200) * 1000;
    else throw usage('unknown argument ' + a);
  }
  if (o.threadSweep) { o.threadsList = o.threadsList || [1, 2, 4]; o.repeat = o.repeat || 2; o.iters = o.iters || 12; if (!argv.includes('--check-every')) o.checkEvery = 6; if (!o.cfgs || !o.cfgs.length) throw usage('--thread-sweep needs --cfgs'); }
  else if (!o.out) throw usage('--out RUN.jsonl is required');
  if (!o.dedicated && (o.memMiB > 3072 || (Number.isInteger(o.huMem) && o.huMem > 3072))) throw usage('a memory argument above 3072 MiB needs --dedicated (a machine that runs nothing else)');
  for (const f of [o.out, o.report, o.md, o.threadSweep].filter(Boolean)) { const rel = path.relative(ROOT, path.resolve(f)); if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw usage('outputs go outside the application folder: ' + f); }
  return o;
}
function machine() { const c = os.cpus(); return { cpuModel: c[0] ? c[0].model.trim() : null, cpus: c.length, ramGiB: Math.round(os.totalmem() / 2 ** 30), platform: process.platform + '-' + process.arch, node: process.version }; }
async function threadSweep(o, engine, bridge, log) {
  const runs = [];
  for (const f of o.cfgs) {
    const cfgText = fs.readFileSync(f, 'utf8');
    for (let rep = 1; rep <= o.repeat; rep++) for (const T of o.threadsList) {
      const load0 = os.loadavg(), r = await bridge.huSolve({ cfgText }, { maxIter: o.iters, targetPct: 0.001, checkEvery: o.checkEvery, threads: T, memMiB: Number.isInteger(o.huMem) ? o.huMem : o.memMiB, keep: false, timeoutMs: 7200000 });
      const x = r.ok ? r.output : {};
      runs.push({ cfg: path.basename(f), repeat: rep, threads: T, ok: r.ok, code: r.ok ? null : r.code, iterations: x.iterations, secondsPerIteration: x.secondsPerIteration, secondsIterating: x.secondsIterating, secondsChecking: x.secondsChecking,
        exploitabilityPct: x.exploitabilityPct, threadsUsed: x.threads, core: x.core, schedule: x.schedule, det: x.det, peakRssMiB: x.processPeakRssMiB, solutionSha256: r.ok ? r.solutionSha256 : null, loadAvgStart: load0.map(r4), loadAvgEnd: os.loadavg().map(r4) });
      log(path.basename(f) + ' T' + T + ' #' + rep + ': ' + (r.ok ? x.secondsPerIteration + ' s/it, sha ' + String(r.solutionSha256).slice(0, 12) : r.code));
    }
  }
  const summary = [];
  for (const f of [...new Set(runs.map((x) => x.cfg))]) {
    const R = runs.filter((x) => x.cfg === f && x.ok), base = R.filter((x) => x.threads === 1).map((x) => x.secondsPerIteration);
    const b = base.length ? Math.min(...base) : null;
    for (const T of o.threadsList) { const t = R.filter((x) => x.threads === T).map((x) => x.secondsPerIteration); const m = t.length ? Math.min(...t) : null; summary.push({ cfg: f, threads: T, runs: t.length, secondsPerIterationMin: m, speedup: b && m ? r4(b / m) : null }); }
    summary.push({ cfg: f, sameSolutionForEveryRun: new Set(R.map((x) => x.solutionSha256)).size === 1, solutions: [...new Set(R.map((x) => x.solutionSha256))] });
  }
  return { format: 'eightmax-workbench-hu-thread-sweep-m65', version: 1, tool: TOOL, engine, machine: machine(), settings: { iters: o.iters, checkEvery: o.checkEvery, repeat: o.repeat, threadsList: o.threadsList }, runs, summary };
}
async function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  let o; try { o = parseArgs(argv); } catch (e) { err('usage: ' + e.message + '\n'); return 2; }
  let engine = null;
  if (o.threadSweep) {
    const EM = require('../analysis/engine-manager.cjs');
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-hu-threads-')), work = path.join(base, 'work'); fs.mkdirSync(work);
    try {
      const mgr = EM.createManager({ root: ROOT, dataDir: path.join(base, 'data'), workBase: work, env: process.env });
      const cur = await mgr.current({}); if (!cur.ok) { err('no engine: ' + cur.code + '\n'); return 3; }
      const e = cur.engine; engine = { version: e.engineVersion, build: e.build, programSha256: e.programSha256 || null };
      const b = e.bridge({ workBase: work, appRoot: ROOT });
      const rep = await threadSweep(o, engine, b, o.quiet ? () => {} : (t) => err(t + '\n')); b.cleanupAll();
      fs.writeFileSync(o.threadSweep, JSON.stringify(rep, null, 1) + '\n');
      out('RESULT: DCFR thread sweep: ' + rep.runs.length + ' runs; ' + rep.summary.filter((x) => x.speedup !== undefined).map((x) => x.cfg + ' T' + x.threads + ' ' + x.speedup + 'x').join(', ') + '\n');
    } finally { fs.rmSync(base, { recursive: true, force: true }); }
    return 0;
  }
  if (!o.reportOnly) {
    const EM = require('../analysis/engine-manager.cjs'), LA = require('../analysis/linked-analyzer.cjs');
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-hu-budgets-')), work = path.join(base, 'work'); fs.mkdirSync(work);
    const mgr = EM.createManager({ root: ROOT, dataDir: path.join(base, 'data'), workBase: work, env: process.env });
    try {
      const cur = await mgr.current({}); if (!cur.ok) { err('no engine: ' + cur.code + '\n'); return 3; }
      const e = cur.engine; engine = { version: e.engineVersion, build: e.build, programSha256: e.programSha256 || null, huSolver: e.has('huSolver') };
      fs.appendFileSync(o.out, '');
      const la = LA.createLinkedAnalyzer({ engineManager: mgr, root: ROOT, workBase: work, tool: TOOL });
      try { await runCells(o.ids || DEFAULT_IDS.slice(), Object.assign({}, o, { analyzer: la, log: o.quiet ? null : (t) => err(t + '\n') })); } finally { la.close(); }
    } finally { fs.rmSync(base, { recursive: true, force: true }); }
  }
  const rep = buildReport(readJsonl(o.out), { engine, machine: machine() });
  if (o.report) fs.writeFileSync(o.report, JSON.stringify(rep, null, 1) + '\n');
  if (o.md) fs.writeFileSync(o.md, renderMarkdown(rep));
  out('RESULT: heads-up DCFR budgets: ' + rep.cells + ' cells, ' + rep.stages.length + ' DCFR stages (' + rep.stages.filter((s) => s.ok).length + ' solved)\n');
  return 0;
}
module.exports = Object.freeze({ TOOL, DEFAULT_IDS, stageFigures, buildReport, renderMarkdown, parseArgs, readJsonl, main });
if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
