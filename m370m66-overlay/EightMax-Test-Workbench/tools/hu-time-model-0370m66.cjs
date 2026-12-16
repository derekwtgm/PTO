#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package H, design section 4 item 6): the MEASURED time model of the heads-up DCFR solve,
 * used by analysis/hu-time-limit-0370m66.cjs for the resource-aware solve limit.
 *
 *   node tools/hu-time-model-0370m66.cjs measure --out RUN.json --plan PLAN.json [--threads-list 1,2] [--repeat 1] [--hu-mem 3072] [--dedicated]
 *        PLAN.json = [{cfg: "file.cfg.json" (relative to the plan file), iters, checkEvery}]: per cfg one --hu-estimate (tree stats) and
 *        repeat x |threads| --hu-solve runs (target 0.001 %, so every run does exactly `iters` iterations), interleaved by thread count.
 *   node tools/hu-time-model-0370m66.cjs estimate --out EST.json --cfgs A.cfg.json[,B.cfg.json]      (tree stats only)
 *   node tools/hu-time-model-0370m66.cjs import-sweep --sweep SWEEP.json --estimates EST.json --out RUN.json
 *        converts a 6.5 DCFR thread sweep (tools/hu-budgets-0370m65.cjs --thread-sweep) into measurement runs; the tree stats of each
 *        cfg come from EST.json (matched by file name; the sweep itself does not record them)
 *   node tools/hu-time-model-0370m66.cjs fit --in RUN.json[,RUN2.json] --out MODEL.json [--md REPORT.md] [--id NAME]
 *        analysis/hu-time-limit-0370m66.cjs fitModel (conservative rules, see there) + the residual of every run.
 * Engine: the engine manager (Linux: EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256). Outputs name cfg files by base name and SHA-256 only.
 * This shared development machine: --hu-mem at most 3072 MiB and at most 2 threads unless --dedicated. Long measurements (large trees,
 * many iterations) belong on CI. This tool starts no process itself (the bridge starts mwcli). Exit 0 ok, 2 usage, 3 no engine.
 * SCOPE OF THE MODEL (review of package H, finding 2): the max rules make every FITTED run lie at or below the model (in-sample only); a
 * re-measurement of a fitted cfg can be slower, and the measured cost per float rises with tree size (model m66-i-1, final 5.37 build,
 * float32: turnroot 3.27M floats about 9.9 ns, noriver 112.8M floats 14.95 ns), so trees larger than the measured ones (float32 above 112,764,288 floats, compressed16 above
 * 660,422,784 floats; the analyzer allows estimates up to 8,192 MiB) are EXTRAPOLATED. Planned CI measurement (OPEN, not run; a
 * dedicated runner, not this machine): `measure --dedicated --hu-mem 16384 --threads-list 1,2,4 --plan PLAN.json` with cfgs whose
 * --hu-estimate is 2 to 8 GB in BOTH storages (float32 and compressed16; pick them with `estimate` first), a few iterations each, then
 * `fit` with the existing inputs. Only after that measurement: decide whether ns per float should be a function of the float count. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const HT = require('../analysis/hu-time-limit-0370m66.cjs');
const ROOT = path.join(__dirname, '..');
const TOOL = 'tools/hu-time-model-0370m66.cjs', FORMAT = 'eightmax-hu-time-runs';
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const usage = (m) => Object.assign(new Error(m), { usage: true });
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
function machine() { const c = os.cpus(); return { cpuModel: c[0] ? c[0].model.trim() : null, cpus: c.length, ramGiB: Math.round(os.totalmem() / 2 ** 30), platform: process.platform + '-' + process.arch, node: process.version }; }

function parseArgs(argv) {
  const o = { cmd: argv[0], threadsList: [1, 2], repeat: 1, huMem: 3072 };
  const int = (v, a, lo, hi) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw usage(a + ' must be ' + lo + '..' + hi); return n; };
  if (!['measure', 'estimate', 'import-sweep', 'fit'].includes(o.cmd)) throw usage('first argument: measure | estimate | import-sweep | fit');
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i], next = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--out') o.out = next(); else if (a === '--plan') o.plan = next(); else if (a === '--md') o.md = next(); else if (a === '--id') o.id = next();
    else if (a === '--cfgs') o.cfgs = next().split(',').filter(Boolean); else if (a === '--in') o.inputs = next().split(',').filter(Boolean);
    else if (a === '--sweep') o.sweep = next(); else if (a === '--estimates') o.estimates = next();
    else if (a === '--threads-list') o.threadsList = next().split(',').filter(Boolean).map((x) => int(x, a, 1, 64));
    else if (a === '--repeat') o.repeat = int(next(), a, 1, 10); else if (a === '--hu-mem') o.huMem = int(next(), a, 64, 16384);
    else if (a === '--dedicated') o.dedicated = true; else if (a === '--quiet') o.quiet = true;
    else throw usage('unknown argument ' + a);
  }
  if (!o.out) throw usage('--out is required');
  if (o.cmd === 'measure' && !o.plan) throw usage('measure needs --plan');
  if (o.cmd === 'estimate' && !(o.cfgs && o.cfgs.length)) throw usage('estimate needs --cfgs');
  if (o.cmd === 'import-sweep' && !(o.sweep && o.estimates)) throw usage('import-sweep needs --sweep and --estimates');
  if (o.cmd === 'fit' && !(o.inputs && o.inputs.length)) throw usage('fit needs --in');
  if (!o.dedicated && (o.huMem > 3072 || o.threadsList.some((t) => t > 2))) throw usage('more than 3072 MiB or 2 threads needs --dedicated (a machine that runs nothing else)');
  return o;
}

async function withEngine(fn) {
  const EM = require('../analysis/engine-manager.cjs');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-hu-time-')), work = path.join(base, 'work'); fs.mkdirSync(work);
  try {
    const mgr = EM.createManager({ root: ROOT, dataDir: path.join(base, 'data'), workBase: work, env: process.env });
    const cur = await mgr.current({}); if (!cur.ok) return { ok: false, code: cur.code };
    const e = cur.engine, b = e.bridge({ workBase: work, appRoot: ROOT });
    try { return { ok: true, value: await fn({ engine: { version: e.engineVersion, build: e.build, programSha256: e.programSha256 || null }, bridge: b }) }; } finally { b.cleanupAll(); }
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
}
async function estimateOne(bridge, file) {
  const cfgText = fs.readFileSync(file, 'utf8'), r = await bridge.huEstimate({ cfgText }, {});
  return { cfg: path.basename(file), cfgSha256: sha(cfgText), ok: r.ok, code: r.ok ? null : r.code, stats: r.ok ? r.output.stats : null };
}
async function measure(o, E, log) {
  const plan = JSON.parse(fs.readFileSync(o.plan, 'utf8')), dir = path.dirname(path.resolve(o.plan)), runs = [], trees = [];
  for (const p of plan) {
    const file = path.resolve(dir, p.cfg), est = await estimateOne(E.bridge, file); trees.push(est);
    if (!est.ok) { log(p.cfg + ': estimate failed ' + est.code); continue; }
    const cfgText = fs.readFileSync(file, 'utf8');
    for (let rep = 1; rep <= o.repeat; rep++) for (const T of o.threadsList) {
      const load0 = os.loadavg(), r = await E.bridge.huSolve({ cfgText }, { maxIter: p.iters, targetPct: 0.001, checkEvery: p.checkEvery, threads: T, memMiB: o.huMem, core: 'gen', keep: false, timeoutMs: 7200000 });
      const x = r.ok ? r.output : {};
      runs.push({ source: 'local', cfg: est.cfg, cfgSha256: est.cfgSha256, stats: est.stats, repeat: rep, threads: T, ok: r.ok, code: r.ok ? null : r.code, iterations: x.iterations, checkEvery: p.checkEvery,
        checks: Array.isArray(x.checks) ? x.checks.length : null, seconds: x.seconds, secondsIterating: x.secondsIterating, secondsChecking: x.secondsChecking, secondsPerIteration: x.secondsPerIteration,
        buildSeconds: x.buildSeconds, allocSeconds: x.allocSeconds, saveSeconds: x.saveSeconds,
        core: x.core || null, threadsUsed: x.threads, peakRssMiB: x.processPeakRssMiB, solutionSha256: r.ok ? r.solutionSha256 : null, loadAvgStart: load0.map((v) => Math.round(v * 100) / 100), loadAvgEnd: os.loadavg().map((v) => Math.round(v * 100) / 100) });
      log(est.cfg + ' T' + T + ' #' + rep + ': ' + (r.ok ? x.secondsPerIteration + ' s/it' : r.code));
    }
  }
  return { format: FORMAT, version: 1, tool: TOOL, kind: 'measure', engine: E.engine, machine: machine(), settings: { threadsList: o.threadsList, repeat: o.repeat, huMemMiB: o.huMem, core: 'gen', targetPct: 0.001 }, trees, runs };
}
function importSweep(o) {
  const sw = JSON.parse(fs.readFileSync(o.sweep, 'utf8')), est = JSON.parse(fs.readFileSync(o.estimates, 'utf8'));
  const by = new Map(est.trees.filter((t) => t.ok).map((t) => [t.cfg, t]));
  const src = 'sweep ' + (sw.engine && sw.engine.build) + ' ' + (sw.machine && sw.machine.cpuModel);
  const runs = sw.runs.filter((r) => r.ok && by.has(r.cfg)).map((r) => ({ source: src, cfg: r.cfg, cfgSha256: by.get(r.cfg).cfgSha256, stats: by.get(r.cfg).stats, repeat: r.repeat, threads: r.threads, ok: true,
    iterations: r.iterations, checkEvery: sw.settings.checkEvery, checks: Math.floor(r.iterations / sw.settings.checkEvery), seconds: null, secondsIterating: r.secondsIterating, secondsChecking: r.secondsChecking,
    secondsPerIteration: r.secondsPerIteration, core: r.core, threadsUsed: r.threadsUsed, peakRssMiB: r.peakRssMiB, solutionSha256: r.solutionSha256 }));
  return { format: FORMAT, version: 1, tool: TOOL, kind: 'import-sweep', engine: sw.engine, machine: sw.machine, settings: sw.settings, statsFrom: { engine: est.engine, note: 'tree stats by --hu-estimate of the same cfg files (estimate only; the sweep records none)' },
    skipped: sw.runs.filter((r) => !(r.ok && by.has(r.cfg))).map((r) => ({ cfg: r.cfg, threads: r.threads, reason: r.ok ? 'no estimate for this cfg' : 'run failed ' + r.code })), runs };
}
function fit(o) {
  const files = o.inputs.map((f) => ({ f, d: JSON.parse(fs.readFileSync(f, 'utf8')) })), runs = files.flatMap((x) => x.d.runs.filter((r) => r.ok));
  const measuredOn = files.map((x) => ({ file: path.basename(x.f), kind: x.d.kind, engine: x.d.engine, machine: x.d.machine, runs: x.d.runs.filter((r) => r.ok).length }));
  const model = HT.fitModel(runs, { id: o.id || null, measuredOn, evidence: files.map((x) => 'evidence/0.37.0-m66/hu-time-model/' + path.basename(x.f)) });
  model.residuals = HT.residuals(runs, model);
  return model;
}
function renderMarkdown(m) {
  const L = ['# Heads-up DCFR time model (' + (m.id || 'unnamed') + ')', '', 'Made by `' + TOOL + ' fit` from ' + m.runs + ' measured runs. Rules: ' + m.rules + '.', '',
    '| storage | ns per float and iteration (1 thread) | one-thread points | from |', '|---|---:|---:|---|'];
  for (const [k, s] of Object.entries(m.storage)) L.push('| ' + k + ' | ' + s.nsPerFloatIteration + ' | ' + s.points + ' | ' + s.from.source + ', ' + s.from.cfg + ' (' + s.from.floats + ' floats) |');
  L.push('', 'checkCostIterations ' + m.checkCostIterations + ', fixedSeconds ' + m.fixedSeconds + '.', '', '| threads | speed-up | source | cfg |', '|---:|---:|---|---|');
  for (const s of m.speedup) L.push('| ' + s.threads + ' | ' + s.speedup + ' | ' + s.source + ' | ' + s.cfg + ' |');
  L.push('', '| source | cfg | threads | floats | storage | measured s/it | predicted s/it | predicted / measured |', '|---|---|---:|---:|---|---:|---:|---:|');
  for (const r of m.residuals) L.push('| ' + r.source + ' | ' + r.cfg + ' | ' + r.threads + ' | ' + r.floats + ' | ' + r.storage + ' | ' + r.measuredSecondsPerIteration + ' | ' + r.predictedSecondsPerIteration + ' | ' + r.ratio + ' |');
  return L.join('\n') + '\n';
}
async function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  let o; try { o = parseArgs(argv); } catch (e) { err('usage: ' + e.message + '\n'); return 2; }
  const log = o.quiet ? () => {} : (t) => err(t + '\n');
  let res;
  if (o.cmd === 'measure' || o.cmd === 'estimate') {
    const r = await withEngine(async (E) => (o.cmd === 'measure' ? measure(o, E, log)
      : { format: FORMAT, version: 1, tool: TOOL, kind: 'estimate', engine: E.engine, machine: machine(), trees: await Promise.all(o.cfgs.map((f) => estimateOne(E.bridge, f))), runs: [] }));
    if (!r.ok) { err('no engine: ' + r.code + '\n'); return 3; }
    res = r.value;
  } else if (o.cmd === 'import-sweep') res = importSweep(o);
  else res = fit(o);
  fs.writeFileSync(o.out, JSON.stringify(res, null, 1) + '\n');
  if (o.cmd === 'fit' && o.md) fs.writeFileSync(o.md, renderMarkdown(res));
  out('RESULT: ' + o.cmd + ': ' + (o.cmd === 'fit' ? Object.entries(res.storage).map(([k, s]) => k + ' ' + s.nsPerFloatIteration + ' ns/float/it').join(', ') + ', checkCost ' + res.checkCostIterations + ' it' : res.runs.length + ' runs, ' + (res.trees ? res.trees.length : 0) + ' trees') + '\n');
  return 0;
}
module.exports = Object.freeze({ TOOL, parseArgs, importSweep, fit, renderMarkdown, main });
if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 1; });
