'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package T): LINKED ANALYSIS command line (OFFLINE replay analysis of one recorded decision
 * on any street; analysis/linked-analyzer.cjs analyzeLinked). Prints the result JSON (src/solver-analysis-result.js version 2) on stdout.
 *
 *   node tools/analyze-hand-0370m65.cjs HANDS.jsonl --record N --action K [options]
 *
 *   HANDS.jsonl            recorded hands (format eightmax-workbench-recorded-hand, one JSON object per line)
 *   --record N             the record: 0-based line number among the non-empty lines (default 0)
 *   --hand H               instead of --record: the record whose "hand" number is H
 *   --action K             the decision before recorded action K (0-based); required
 * Options (defaults of analysis/linked-analyzer.cjs DEFAULTS):
 *   --budget N             MCCFR deals for every stage, or per street: --budget preflop=500000,flop=200000,turn=200000,river=200000
 *   --root auto|preflop|flop|turn|river   the root street of the final study (auto: the decision street; preflop: the 6.4 analysis)
 *   --ranges linked|uniform  linked (default): the ranges at the root come from the earlier stages; uniform: one study at the root with
 *                          uniform ranges (labelled assumption)
 *   --range-method auto|ranges|node       engine ranges by mwcli --ranges (5.36) or one --node per seat (5.35); auto picks --ranges when listed
 *   --hu-fallback refuse|mw-mccfr        heads-up streets need capabilities.huSolver (DCFR); mw-mccfr solves them with the MCCFR postflop
 *                          route instead (labelled mw-route-for-heads-up)
 *   --hu-max-iter N  --hu-target-pct X  --hu-check-every N  --hu-core auto|avx2|sse|gen   the DCFR solve (--hu-solve)
 *   --override-range-fallback            keep a result whose stage ranges fell back to uniform above RANGE_FALLBACK_MAX (labelled)
 *   --quality-gate enforce|record        enforce (default, design 0.3 item 2): a failed one-run quality check (analysis/quality.cjs) withholds
 *                                        the result (insufficiently-trained); record: keep the class, the failure is the warning quality-check-failed
 *   --hero-floor X         the hero hand weight floor (x the mean weight of its range), 0 < X <= 1
 *   --threads N  --mem-mib N  --timeout-s N  --ev-samples N  --ev-seed N  --ev-method auto|exact|sampled  --no-ev  --seed N
 *   --data-dir DIR         the engine manager's data dir (engine selection, user trust store); default: EIGHTMAX_WB_DATA or the user profile
 *   --work-dir DIR         where the solver jobs run (states and solution files are removed after the run)
 *   --out FILE             also write the result JSON to FILE (outside the application folder)
 *   --summary              print the text summary (stderr) as well
 * The engine comes from analysis/engine-manager.cjs (the selected engine, else the default; the development override EIGHTMAX_M65_MWCLI
 * with EIGHTMAX_M65_MWCLI_SHA256 on Linux). Exit: 0 a recommendation (resultClass exact / approximate / precomputed), 3 insufficiently-
 * trained (numbers withheld), 4 approximate-abstracted (0.37.0 Milestone 6.6 package H: a LABELLED recommendation on an abstracted
 * heads-up tree, opt-in abstractUpstreamWhenOverMemory / abstractLaterStreetsWhenOverMemory; stderr names the class), 1 unsupported or
 * error, 2 usage. Offline analysis only: gtoClaim false, accuracyVerified false; nothing
 * is sent to a table. This tool starts no process (the bridge starts mwcli). */
const fs = require('node:fs'), path = require('node:path');
const L = require('../analysis/linked-analyzer.cjs'), EM = require('../analysis/engine-manager.cjs');
const R = require('../src/solver-analysis-result.js'), RH = require('../src/recorded-hand.js');

const APP = path.resolve(__dirname, '..');
class UsageError extends Error {}
const usage = (m) => { throw new UsageError(m); };
const isInside = (p) => { const r = path.relative(APP, path.resolve(p)); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
const BOOL = new Set(['--no-ev', '--override-range-fallback', '--summary']);
const VALUED = new Set(['--record', '--hand', '--action', '--budget', '--root', '--ranges', '--range-method', '--hu-fallback', '--hu-max-iter', '--hu-target-pct', '--hu-check-every', '--hu-core',
  '--hero-floor', '--quality-gate', '--threads', '--mem-mib', '--timeout-s', '--ev-samples', '--ev-seed', '--ev-method', '--seed', '--data-dir', '--work-dir', '--out']);

function parse(argv) {
  const pos = [], f = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { pos.push(a); continue; }
    if (BOOL.has(a)) { f[a.slice(2)] = true; continue; }
    if (!VALUED.has(a)) usage('unknown option ' + a);
    if (i + 1 >= argv.length) usage(a + ' needs a value');
    f[a.slice(2)] = argv[++i];
  }
  if (pos.length !== 1) usage('one HANDS.jsonl file');
  return { file: pos[0], f };
}
const int = (v, name) => { const n = Number(v); if (!Number.isSafeInteger(n) || String(n) !== String(v).trim()) usage(name + ' must be a whole number'); return n; };
const num = (v, name) => { const n = Number(v); if (!Number.isFinite(n)) usage(name + ' must be a number'); return n; };

/** argv -> {record, k, opts, cfg}. */
function request(argv, env) {
  const { file, f } = parse(argv);
  if (f.action === undefined) usage('--action K is required');
  if (f.record !== undefined && f.hand !== undefined) usage('--record or --hand, not both');
  let text; try { text = fs.readFileSync(file, 'utf8'); } catch (e) { usage('cannot read ' + file + ': ' + e.message); }
  const lines = text.split('\n').filter((l) => l.trim());
  let line;
  if (f.hand !== undefined) { const h = int(f.hand, '--hand'); line = lines.find((l) => { try { return JSON.parse(l).hand === h; } catch (e) { return false; } }); if (!line) usage('no record with hand ' + h); }
  else { const n = f.record === undefined ? 0 : int(f.record, '--record'); if (n < 0 || n >= lines.length) usage('--record ' + n + ' outside 0..' + (lines.length - 1)); line = lines[n]; }
  const p = RH.parseJsonl(line + '\n'); if (!p.records || p.records.length !== 1) usage('the record is not a recorded hand: ' + JSON.stringify((p.problems || []).slice(0, 3)));
  const o = {}, lim = {};
  if (f.budget !== undefined) {
    if (/^\d+$/.test(f.budget)) { const n = int(f.budget, '--budget'); o.budgets = { preflop: n, flop: n, turn: n, river: n }; }
    else { o.budgets = {}; for (const kv of f.budget.split(',')) { const [k, v] = kv.split('='); if (!['preflop', 'flop', 'turn', 'river'].includes(k) || v === undefined) usage('--budget street=N,...'); o.budgets[k] = int(v, '--budget ' + k); } }
  }
  if (f.root !== undefined) o.rootStreet = f.root;
  if (f.ranges !== undefined) o.rootRanges = f.ranges;
  if (f['range-method'] !== undefined) o.rangeMethod = f['range-method'];
  if (f['hu-fallback'] !== undefined) o.huFallback = f['hu-fallback'];
  const hu = {};
  if (f['hu-max-iter'] !== undefined) hu.maxIter = int(f['hu-max-iter'], '--hu-max-iter');
  if (f['hu-target-pct'] !== undefined) hu.targetPct = num(f['hu-target-pct'], '--hu-target-pct');
  if (f['hu-check-every'] !== undefined) hu.checkEvery = int(f['hu-check-every'], '--hu-check-every');
  if (f['hu-core'] !== undefined) hu.core = f['hu-core'];
  if (Object.keys(hu).length) o.hu = hu;
  if (f['override-range-fallback']) o.overrideRangeFallback = true;
  if (f['quality-gate'] !== undefined) { if (!['enforce', 'record'].includes(f['quality-gate'])) usage('--quality-gate enforce|record'); o.qualityGate = f['quality-gate']; }
  if (f['hero-floor'] !== undefined) o.heroFloor = num(f['hero-floor'], '--hero-floor');
  if (f.threads !== undefined) lim.threads = int(f.threads, '--threads');
  if (f['mem-mib'] !== undefined) lim.memMiB = int(f['mem-mib'], '--mem-mib');
  if (f['timeout-s'] !== undefined) lim.timeoutMs = int(f['timeout-s'], '--timeout-s') * 1000;
  if (f['ev-samples'] !== undefined) lim.evSamples = int(f['ev-samples'], '--ev-samples');
  if (f['ev-seed'] !== undefined) lim.evSeed = int(f['ev-seed'], '--ev-seed');
  if (Object.keys(lim).length) o.limits = lim;
  if (f['ev-method'] !== undefined) o.evMethod = f['ev-method'];
  if (f['no-ev']) o.ev = false;
  if (f.seed !== undefined) o.seed = int(f.seed, '--seed');
  o.tool = 'tools/analyze-hand-0370m65.cjs';
  const nl = L.normaliseLinked(o); if (!nl.ok) usage(nl.problems.join('; '));
  if (f.out !== undefined && isInside(f.out)) usage('--out must be outside the application folder');
  if (f['work-dir'] !== undefined && isInside(f['work-dir'])) usage('--work-dir must be outside the application folder');
  const cfg = { root: APP, engineManager: EM.createManager(Object.assign({ root: APP, env: env || process.env }, f['data-dir'] !== undefined ? { dataDir: path.resolve(f['data-dir']) } : {}, f['work-dir'] !== undefined ? { workBase: path.resolve(f['work-dir']) } : {})) };
  if (f['work-dir'] !== undefined) cfg.workBase = path.resolve(f['work-dir']);
  return { record: p.records[0], k: int(f.action, '--action'), opts: o, cfg, out: f.out, summary: !!f.summary };
}
const exitOf = (r) => (['exact', 'approximate', 'precomputed'].includes(r.resultClass) ? 0 : r.resultClass === 'insufficiently-trained' ? 3 : r.resultClass === 'approximate-abstracted' ? 4 : 1);

/** main(argv, {env, stdout, stderr}) -> exit code. */
async function main(argv, io) {
  const x = io || {}, out = x.stdout || process.stdout, err = x.stderr || process.stderr;
  let rq;
  try { rq = request(argv, x.env); } catch (e) { if (e instanceof UsageError) { err.write('usage: ' + e.message + '\n(see the header of tools/analyze-hand-0370m65.cjs)\n'); return 2; } throw e; }
  const r = await L.analyzeLinked(rq.record, rq.k, rq.opts, rq.cfg);
  const text = JSON.stringify(r, null, 1) + '\n';
  out.write(text);
  if (rq.out) fs.writeFileSync(rq.out, text);
  if (rq.summary) err.write(R.summary(r).text.join('\n') + '\n');
  if (r.resultClass === 'approximate-abstracted') err.write('result class approximate-abstracted: the recommendation comes from an ABSTRACTED heads-up tree (labelled; every mapping in linked.abstraction); exit 4\n');
  return exitOf(r);
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write('error: ' + (e && e.stack || e) + '\n'); process.exitCode = 1; });
}
module.exports = Object.freeze({ main, request, exitOf });
