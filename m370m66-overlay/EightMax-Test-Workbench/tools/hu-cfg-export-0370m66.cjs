#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package P, design 8.4): HEADS-UP CFG EXPORT. OFFLINE replay analysis only.
 *
 * Writes, for given coverage cells, the EXACT heads-up DCFR cfg the analyzer sends to `mwcli --hu-solve`, so the solver CI job
 * (EightMax 5.37 .github/workflows/hu-memory-537.yml, input cell_cfgs: validation/5.37/S3/rss-537.cjs --cfgdir) can estimate and
 * solve the cells this machine cannot. Default cells: the 16 hu-memory-refused cells of the B0 run (m66-bench/b0/cov134-m65.jsonl;
 * a copy of those 16 rows is tests/fixtures/m66/b0-hu-memory-refused-16.jsonl).
 *
 * How the cfg is obtained (no second implementation of the cfg): every cell is analysed again by analysis/linked-analyzer.cjs with the
 * options of tools/solver-coverage-0370m65.cjs analyzeOptionsOf (the row's profile, budget step 'defaults', hu.memMiB of the row's
 * refusal), through an engine whose bridge INTERCEPTS --hu-solve: the cfg text the analyzer passes is kept byte for byte and the solve
 * is NOT started (the bridge answers `hu-cfg-export-only`, so the analysis ends there with that error code). Every earlier step runs
 * for real (the preflop MCCFR stage with its budget step-down, --ranges, the translation, --hu-estimate). Only the cfg of the FIRST
 * heads-up stage exists without a solve: a later heads-up stage (turn / river root) needs the solution of the stage before it.
 * The B0 rows refused at that first stage (stage 1, flop) for all 16 cells, which every cell record checks.
 *
 * Checks per cell (verdict PASS only when every check that ran is PASS; a check that cannot run is NOT RUN with its reason):
 *   record          the cell replays to the row's record key and action index
 *   stage           the intercepted stage index and street equal the row's huMemoryRefusal stage / street
 *   upstream-state  the preflop stage state SHA-256 equals the row's stages[0].stateSha256 (same ranges input, byte for byte)
 *   estimate        --hu-estimate stats.memMB of the cfg equals the row's estimateMiB (only when the engine build is the B0 build
 *                   7f8469d8a33cab7f; another build: NOT RUN, its estimate is listed)
 * Output folder (zip-ready; no absolute path inside):
 *   OUT/index.json          {format eightmax-hu-cfg-export, cells [{id, file, cfgSha256, checks, verdict, huSolveOptions, ...}], ...}
 *   OUT/cfgs/<cell>.json    the cfg bytes exactly as sent (rss-537.cjs --cfgdir OUT/cfgs reads every *.json there as a tree)
 *   OUT/SHA256SUMS.txt      SHA-256 of index.json and every cfg
 *
 *   node tools/hu-cfg-export-0370m66.cjs --out DIR [--rows ROWS.jsonl] [--ids a,b] [--error CODE|any] [--no-store]
 *        [--estimate-with LABEL=PROGRAM]... [--data DIR] [--quiet]
 *   Engine: the engine manager (as the coverage tool; Linux development: EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256). It must list
 *   capabilities.huSolver. --estimate-with runs --hu-estimate of every written cfg with another program as well (e.g. a 5.37 build),
 *   recorded with that program's --build-id. --no-store: every cell trains its preflop stage itself (default: identical preflop
 *   stages are trained once and reused through a temporary strategy store; the reused state is byte-identical, which the upstream-state
 *   check verifies per cell).
 * Exit codes: 0 every cell PASS; 1 a cell not PASS; 2 usage; 3 no engine / the engine has no heads-up solver.
 * Starts no process itself: the engine manager and the bridge start mwcli. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..');

const TOOL = 'tools/hu-cfg-export-0370m66.cjs';
const FORMAT = 'eightmax-hu-cfg-export', VERSION = 1;
const DEFAULT_ROWS = 'tests/fixtures/m66/b0-hu-memory-refused-16.jsonl';
const B0 = Object.freeze({ build: '7f8469d8a33cab7f', rows: 'm66-bench/b0/cov134-m65.jsonl (Workbench PTO branch workbench-0370-milestone-6.6, commit f8004bb2)',
  rowsSha256: '011b169a282cd59f1625ac3d3bb84d1341541d108680175fe29856d204b5d68f', engine: 'EightMax 5.36 final build 7f8469d8a33cab7f (design 6 item 1: B0)' });
const EXPORT_CODE = 'hu-cfg-export-only';
const STATUS = Object.freeze({ PASS: 'PASS', FAIL: 'FAIL', NOT_RUN: 'NOT RUN' });
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');

/** File name of a cell id: letters, digits, '.', '_' and '-' only (':' -> '_'). */
function fileNameOf(id) { return String(id).replace(/[^A-Za-z0-9._-]/g, '_') + '.json'; }
function readJsonl(file) { return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)); }
/** The heads-up rows to export: route hu-dcfr, row kind route, error === error ('any': every hu-dcfr row), optionally only ids; first row per id. */
function selectRows(rows, o) {
  const x = o || {}, err = x.error === undefined ? 'hu-memory-refused' : x.error, seen = new Set(), out = [];
  for (const r of rows) {
    if (!isObj(r) || r.route !== 'hu-dcfr' || (r.rowKind || 'route') !== 'route' || r.ran === false) continue;
    if (err !== 'any' && r.error !== err) continue;
    if (Array.isArray(x.ids) && x.ids.length && !x.ids.includes(r.id)) continue;
    if (seen.has(r.id)) continue; seen.add(r.id); out.push(r);
  }
  return out;
}
/** An engine object like `engine` whose bridges keep the cfg of every --hu-solve call in sink and never start the solve. */
function interceptingEngine(engine, sink) {
  const wrapped = Object.freeze(Object.assign({}, engine, {
    bridge: (opts) => {
      const b = engine.bridge(opts);
      return Object.freeze(Object.assign({}, b, {
        huSolve: async (spec, o) => {
          const q = o || {};
          sink.push({ cfgText: spec && typeof spec.cfgText === 'string' ? spec.cfgText : null,
            options: { maxIter: q.maxIter, targetPct: q.targetPct, checkEvery: q.checkEvery, core: q.core === undefined ? null : q.core, threads: q.threads, memMiB: q.memMiB, timeoutMs: q.timeoutMs } });
          return { ok: false, code: EXPORT_CODE, message: 'cfg export only (' + TOOL + '): the solve was not started' };
        },
      }));
    },
    recheck: async () => ({ ok: true, engine: wrapped, changed: false }),
  }));
  return wrapped;
}
const check = (id, status, detail) => ({ id, status, detail });
/** The checks and verdict of one exported cell (pure; inputs: the B0 row, what the run gave). */
function judgeCell(row, got, engineBuild) {
  const checks = [], ref = row.huMemoryRefusal || {};
  checks.push(got.recordKey === row.recordKey && got.actionIndex === row.actionIndex ? check('record', STATUS.PASS, 'record key ' + row.recordKey + ', action index ' + row.actionIndex)
    : check('record', STATUS.FAIL, 'replay gives ' + got.recordKey + ' / ' + got.actionIndex + ', the row ' + row.recordKey + ' / ' + row.actionIndex));
  if (!got.cfgText) checks.push(check('stage', STATUS.FAIL, 'the analysis did not reach a heads-up solve: ' + (got.error || 'no cfg')));
  else if (!fin(ref.stage)) checks.push(check('stage', STATUS.NOT_RUN, 'the row records no refused stage'));
  else checks.push(got.stage === ref.stage && got.stageStreet === ref.street ? check('stage', STATUS.PASS, 'stage ' + got.stage + ' (' + got.stageStreet + '), as the row')
    : check('stage', STATUS.FAIL, 'the cfg is of stage ' + got.stage + ' (' + got.stageStreet + '), the row refused stage ' + ref.stage + ' (' + ref.street + ')'));
  const s0 = (row.stages || [])[0] || {};
  if (!s0.stateSha256) checks.push(check('upstream-state', STATUS.NOT_RUN, 'the row records no stage-0 state SHA-256'));
  else checks.push(got.stage0StateSha256 === s0.stateSha256 ? check('upstream-state', STATUS.PASS, 'preflop stage state ' + s0.stateSha256 + ' identical')
    : check('upstream-state', STATUS.FAIL, 'preflop stage state ' + got.stage0StateSha256 + ', the row ' + s0.stateSha256));
  if (!fin(ref.estimateMiB)) checks.push(check('estimate', STATUS.NOT_RUN, 'the row records no estimate'));
  else if (engineBuild !== B0.build) checks.push(check('estimate', STATUS.NOT_RUN, 'engine build ' + engineBuild + ' is not the B0 build ' + B0.build + ' (another layout model); its estimate ' + got.estimateMiB + ' MiB is listed'));
  else if (!fin(got.estimateMiB)) checks.push(check('estimate', STATUS.FAIL, 'no --hu-estimate figure'));
  else checks.push(Math.abs(got.estimateMiB - ref.estimateMiB) < 0.05 ? check('estimate', STATUS.PASS, got.estimateMiB + ' MiB = the row ' + ref.estimateMiB + ' MiB')
    : check('estimate', STATUS.FAIL, got.estimateMiB + ' MiB, the row ' + ref.estimateMiB + ' MiB'));
  const ran = checks.filter((c) => c.status !== STATUS.NOT_RUN);
  const verdict = ran.length && ran.every((c) => c.status === STATUS.PASS) && got.cfgText ? STATUS.PASS : STATUS.FAIL;
  return { checks, verdict };
}
/** index.json of an export (pure). cells: [{row, got, judged, file, estimates}] */
function buildIndex(cells, o) {
  const x = o || {}, groups = new Map();
  const out = cells.map((c) => {
    const cfgSha256 = c.got.cfgText ? sha256(c.got.cfgText) : null;
    if (cfgSha256) groups.set(cfgSha256, (groups.get(cfgSha256) || []).concat([c.row.id]));
    const ref = c.row.huMemoryRefusal || {};
    return { id: c.row.id, street: c.row.street, recordKey: c.row.recordKey, actionIndex: c.row.actionIndex, profile: c.row.profile,
      file: c.got.cfgText ? 'cfgs/' + c.file : null, cfgSha256, cfgBytes: c.got.cfgText ? Buffer.byteLength(c.got.cfgText) : null,
      stage: fin(c.got.stage) ? c.got.stage : null, stageStreet: c.got.stageStreet || null, huSolveOptions: c.got.options || null,
      b0: { estimateMiB: fin(ref.estimateMiB) ? ref.estimateMiB : null, memMiB: fin(ref.memMiB) ? ref.memMiB : null, memorySource: ref.memorySource || null, aboveEngineMaximum: ref.aboveEngineMaximum === true,
        stage0StateSha256: ((c.row.stages || [])[0] || {}).stateSha256 || null },
      here: { stage0StateSha256: c.got.stage0StateSha256 || null, estimateMiB: fin(c.got.estimateMiB) ? c.got.estimateMiB : null, analysisError: c.got.error || null, wallSeconds: c.got.wallSeconds },
      estimates: c.estimates || [], checks: c.judged.checks, verdict: c.judged.verdict };
  });
  const dup = [...groups.entries()].filter(([, ids]) => ids.length > 1).map(([h, ids]) => ({ cfgSha256: h, ids }));
  const pass = out.filter((c) => c.verdict === STATUS.PASS).length;
  return { format: FORMAT, version: VERSION, tool: TOOL, createdBy: { tool: TOOL, workbench: x.workbench || null }, created: x.created || null,
    source: { rows: x.rowsLabel || null, rowsSha256: x.rowsSha256 || null, selection: x.selection || null, b0: B0 },
    engine: x.engine || null, method: 'linked analyzer with the coverage-tool options of each row; --hu-solve intercepted (the cfg bytes kept, no solve); see the tool header',
    store: x.store || null, note: 'Only the FIRST heads-up stage of a cell has a cfg without a solve (a later heads-up stage needs the solution of the stage before it). '
      + 'huSolveOptions are what the analyzer passed on THIS machine (threads and the time limit follow this machine; memMiB is the row\'s hu.memMiB). '
      + 'For the solver CI: rss-537.cjs --cfgdir <this folder>/cfgs (every *.json there is a cfg).',
    cells: out, duplicates: dup, summary: { cells: out.length, pass, notPass: out.length - pass, distinctCfgs: groups.size } };
}

// ------------------------------------------------------------------------------------------------------------------- run
function parseArgs(argv) {
  const o = { estimateWith: [], error: 'hu-memory-refused' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { const v = argv[++i]; if (v === undefined) throw Object.assign(new Error(a + ' needs a value'), { usage: true }); return v; };
    if (a === '--out') o.out = next(); else if (a === '--rows') o.rows = next(); else if (a === '--ids') o.ids = next().split(',').filter(Boolean);
    else if (a === '--error') o.error = next(); else if (a === '--no-store') o.noStore = true; else if (a === '--data') o.data = next(); else if (a === '--quiet') o.quiet = true;
    else if (a === '--estimate-with') { const v = next(), m = /^([A-Za-z0-9._-]{1,40})=(.+)$/.exec(v); if (!m || !path.isAbsolute(m[2])) throw Object.assign(new Error('--estimate-with LABEL=ABSOLUTE-PROGRAM'), { usage: true }); o.estimateWith.push({ label: m[1], program: m[2] }); }
    else throw Object.assign(new Error('unknown argument ' + a), { usage: true });
  }
  if (!o.out) throw Object.assign(new Error('--out DIR is required'), { usage: true });
  return o;
}

async function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  let o; try { o = parseArgs(argv); } catch (e) { err('usage: ' + e.message + '\n'); return 2; }
  const log = o.quiet ? () => {} : (t) => err(t + '\n');
  const outDir = path.resolve(o.out);
  if (fs.existsSync(outDir) && fs.readdirSync(outDir).length) { err('usage: ' + outDir + ' exists and is not empty\n'); return 2; }
  const rowsFile = path.resolve(ROOT, o.rows || DEFAULT_ROWS), rowsText = fs.readFileSync(rowsFile);
  const rows = selectRows(readJsonl(rowsFile), { ids: o.ids, error: o.error });
  if (!rows.length) { err('no heads-up rows selected in ' + rowsFile + '\n'); return 2; }
  const COV = require('./solver-coverage-0370m65.cjs'), RHT = require('./record-hands-0370m64.cjs'), HR = require('../src/hand-replay.js');
  const EM = require('../analysis/engine-manager.cjs'), LA = require('../analysis/linked-analyzer.cjs'), MB = require('../analysis/mwcli-bridge.cjs'), SS = require('../analysis/strategy-store.cjs');
  const R = require('../src/solver-analysis-result.js');
  const t0 = Date.now(), C = COV.cellsOf();
  log('6.4 matrix fingerprint ' + C.fingerprint + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s); ' + rows.length + ' cells');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-hu-cfg-export-')), data = o.data ? path.resolve(o.data) : path.join(base, 'data'), work = path.join(base, 'work');
  fs.mkdirSync(data, { recursive: true }); fs.mkdirSync(work, { recursive: true });
  const mgr = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: (io && io.env) || process.env });   // io.env: a test's engine variables
  const exported = [];
  let engineRec = null, storeRec = null;
  try {
    const cur = await mgr.current({});
    if (!cur.ok) { err('no engine: ' + cur.code + ' ' + (cur.message || '') + '\n'); return 3; }
    const e = cur.engine;
    if (!e.has('huSolver')) { err('engine ' + e.engineId + ' (' + e.build + ') does not list capabilities.huSolver: no heads-up cfg can be produced\n'); return 3; }
    engineRec = { engineId: e.engineId, version: e.engineVersion || null, build: e.build, programSha256: e.programSha256 || null, label: e.label || null, identityVerified: e.identityVerified === true };
    const store = o.noStore ? null : SS.createStore({ dir: path.join(base, 'store'), appRoot: ROOT });
    storeRec = store ? { used: true, note: 'a temporary strategy store (removed afterwards) let identical preflop stages be trained once; each reuse is the same state bytes (upstream-state check)' } : { used: false };
    const extra = [];
    for (const x of o.estimateWith) {
      const b = MB.create({ program: x.program, workBase: work, appRoot: ROOT }), bi = await b.buildId({ timeoutMs: 15000 });
      extra.push({ label: x.label, bridge: b, build: bi && bi.ok ? bi.build : null, programSha256: crypto.createHash('sha256').update(fs.readFileSync(x.program)).digest('hex') });
    }
    const usedNames = new Set();
    for (const row of rows) {
      const cell = C.byId.get(row.id), sink = [], taps = [], trains = [], ts = Date.now();
      const got = { recordKey: null, actionIndex: null, cfgText: null, error: null };
      let file = fileNameOf(row.id); while (usedNames.has(file)) file = file.replace(/\.json$/, '_.json'); usedNames.add(file);
      if (!cell) { got.error = 'no such cell in the 6.4 matrix'; exported.push({ row, got, file, judged: judgeCell(row, got, e.build), estimates: [] }); log(row.id + ': ' + got.error); continue; }
      const rec = RHT.runScenario(cell.script), k = rec.summary.heroActionIndex, dp = HR.decisionPoint(rec.record, k);
      got.recordKey = rec.summary.recordKey; got.actionIndex = k;
      const prof = COV.PROFILES[row.profile] || COV.PROFILES['m65-m2'];
      const ref = row.huMemoryRefusal || {};
      const tap = (kind, v) => { if (kind === 'train' && v) trains.push(v); if (kind === 'huSolve' && v) taps.push(v); };
      const aopts = COV.analyzeOptionsOf(prof, cell, 'defaults', Number.isInteger(ref.memMiB) ? { hu: { memMiB: ref.memMiB } } : {}, {}, tap);
      if (store) aopts.store = SS.analysisHook(store, { resume: false });   // exact hits only: a missing budget is trained as in B0, never resumed
      const an = LA.createLinkedAnalyzer({ engine: interceptingEngine(e, sink), root: ROOT, workBase: work, tool: TOOL });
      let r;
      try { r = await an.analyze(rec.record, k, aopts); } finally { an.close(); }
      const meta = { street: dp.street, live: COV.routeFor(dp).live, route: COV.routeFor(dp).route, recordKey: rec.summary.recordKey, actionIndex: k };
      const row2 = COV.rowOf(cell, meta, r, [COV.attemptOf(r, 'defaults', Date.now() - ts, trains)]);
      got.stage0StateSha256 = ((row2.stages || [])[0] || {}).stateSha256 || null;
      got.wallSeconds = Math.round((Date.now() - ts) / 100) / 10;
      if (sink.length) {
        got.cfgText = sink[0].cfgText; got.options = sink[0].options;
        const t = taps[0] || {};
        got.stage = fin(t.stage) ? t.stage : null; got.stageStreet = t.street || null;
        got.estimateMiB = t.estimate && t.estimate.stats && fin(t.estimate.stats.memMB) ? t.estimate.stats.memMB : null;
      } else got.error = (r && r.errors && r.errors[0] ? r.errors[0].code + ': ' + String(r.errors[0].message || '').slice(0, 200) : 'no heads-up solve reached');
      const estimates = [];
      if (got.cfgText) {
        fs.mkdirSync(path.join(outDir, 'cfgs'), { recursive: true });
        fs.writeFileSync(path.join(outDir, 'cfgs', file), got.cfgText);
        for (const x of extra) {
          const es = await x.bridge.huEstimate({ cfgText: got.cfgText }, { timeoutMs: 120000 });
          estimates.push({ label: x.label, build: x.build, programSha256: x.programSha256, memMB: es.ok && es.output.stats && fin(es.output.stats.memMB) ? es.output.stats.memMB : null,
            layout: es.ok && es.output.stats ? es.output.stats.layout || null : null, code: es.ok ? null : es.code });
          if (es.ok && es.jobDir) x.bridge.cleanup(es.jobDir);
        }
      }
      const judged = judgeCell(row, got, e.build);
      exported.push({ row, got, file, judged, estimates });
      log(row.id + ': ' + judged.verdict + ' (' + judged.checks.map((c) => c.id + ' ' + c.status).join(', ') + ') ' + got.wallSeconds + ' s' + (estimates.length ? '; ' + estimates.map((x) => x.label + ' ' + x.memMB + ' MiB').join(', ') : ''));
    }
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
  const idx = buildIndex(exported, { workbench: R.WORKBENCH_CURRENT, created: new Date().toISOString(), rowsLabel: path.relative(ROOT, rowsFile).split(path.sep).join('/'), rowsSha256: sha256(rowsText),
    selection: { error: o.error, ids: o.ids || null }, engine: engineRec, store: storeRec });
  fs.mkdirSync(outDir, { recursive: true });
  const idxText = JSON.stringify(idx, null, 1) + '\n';
  fs.writeFileSync(path.join(outDir, 'index.json'), idxText);
  const sums = [['index.json', sha256(idxText)]].concat(exported.filter((c) => c.got.cfgText).map((c) => ['cfgs/' + c.file, sha256(c.got.cfgText)]));
  fs.writeFileSync(path.join(outDir, 'SHA256SUMS.txt'), sums.map(([f, h]) => h + '  ' + f).join('\n') + '\n');
  out('RESULT: ' + (idx.summary.notPass ? 'FAIL' : 'PASS') + ' heads-up cfg export: ' + idx.summary.pass + ' of ' + idx.summary.cells + ' cells PASS, ' + idx.summary.distinctCfgs + ' distinct cfgs, engine ' + (engineRec ? engineRec.build : '?') + '\n');
  return idx.summary.notPass ? 1 : 0;
}

if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
module.exports = Object.freeze({ TOOL, FORMAT, VERSION, DEFAULT_ROWS, B0, EXPORT_CODE, STATUS, fileNameOf, readJsonl, selectRows, interceptingEngine, judgeCell, buildIndex, parseArgs, main });
