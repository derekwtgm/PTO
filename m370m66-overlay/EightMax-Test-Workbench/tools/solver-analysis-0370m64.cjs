'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: SOLVER ANALYSIS command line (OFFLINE replay analysis of recorded hands).
 *
 *   node tools/solver-analysis-0370m64.cjs identity [--json] [--solver-folder DIR]
 *        locates and verifies the EightMax 5.35 program (pinned SHA-256, --build-id); with --engine-manager the engine in effect
 *        (trust store, SHA-256, --build-id, capabilities) and how it was chosen; exit 0 verified, 1 not available / refused
 *   node tools/solver-analysis-0370m64.cjs analyze --hands RECORD.jsonl --hand H --action K [request options] [--out DIR] [--json]
 *   node tools/solver-analysis-0370m64.cjs analyze RECORD.jsonl H K ...                  (the same, positional; H = the record's hand number)
 *        one recorded decision -> one analysis result (src/solver-analysis-result.js), saved as DIR/analysis-hH-aK.json; a summary
 *        is printed (--json: the whole result). Exit 0 exact or approximate (approximate only with --allow-approximation),
 *        1 unsupported or error (refused, solver missing, validation failed), 2 usage
 *   node tools/solver-analysis-0370m64.cjs batch [--hands] RECORD.jsonl [--pairs H:K,H:K...] [--actions scenario|preflop|all] [--max N] [request options] [--out DIR]
 *        several decisions (default: each record's scenario hero action); DIR/batch.json lists every result; exit 0 when every
 *        analysis is exact or approximate, 1 otherwise
 *   node tools/solver-analysis-0370m64.cjs verify-result RESULT.json [--record RECORD.jsonl --hand H] [--recompute] [--out DIR]
 *        re-reconstructs the decision point from the record (embedded in the result, or given), re-validates every action, re-derives
 *        the translation (spec / canonical spec / node request SHA-256) or repeats the chart lookup (same file, same bits);
 *        --recompute runs the native calculation again and compares spec, state, node output, EV request hashes and EV bits.
 *        Exit 0 VERIFIED (every check passed and the numbers were checked: a chart result's lookup repeated bit for bit, a native
 *        result recomputed, or a refusal without numbers), 3 STRUCTURE VERIFIED - solver numbers NOT verified (a native result without
 *        --recompute: record, decision point, actions and translation hashes checked, the frequencies and EVs not), 1 NOT VERIFIED
 *   node tools/solver-analysis-0370m64.cjs verify-examples [--out DIR] [--recompute]
 *        verify-result for every saved analysis result under examples/solver-analysis/ (DIR/verify-examples.json); exit 0 when no
 *        result is rejected (structure-only results are counted and listed, they do not fail it), 1 otherwise
 *   node tools/solver-analysis-0370m64.cjs serve [--port 48764] [--max-deals N] [--max-threads N] [--max-mem-mib N]
 *        [--hw-max-threads N] [--hw-mem-cap-mib N]   (0.37.0 M6.5: limits of the hardware recommendation, at most --max-threads / --max-mem-mib)
 *        the local analysis service (analysis/service.cjs) on 127.0.0.1; stops with Ctrl+C
 *   0.37.0 Milestone 6.6: RUN-SOLVER-ANALYSIS.cmd passes --engine-manager by default (its choice 5.35 does not); identity and serve
 *        then print the active engine: id, version, build, status, label and how it was chosen (selected / default / dev override)
 *   0.37.0 Milestone 6.5 (opt-in): identity, analyze, batch, verify-result, verify-examples and serve take --engine-manager [--data-dir DIR]:
 *        the engine comes from analysis/engine-manager.cjs (the engine selected with ENGINES.cmd, else the default engine; results name
 *        engineId, version, build and label); without it every verb behaves exactly as in Milestone 6.4 (the pinned 5.35 program)
 *   node tools/solver-analysis-0370m64.cjs wait-ready [--port 48764] [--timeout-s 30]
 *        waits until the service answers (RUN-SOLVER-ANALYSIS.cmd opens the browser after it)
 * Request options: --source auto|native|precomputed  --allow-approximation  --deals N  --threads N  --mem-mib N  --timeout-s N
 *   --ev-samples N  --ev-seed N  --ev-method auto|exact|sampled  --no-ev  --seed N  --menus default|light  --payoff chip|icm
 *   --streams shared|deal  --batch-deals B   training streams: shared (default, the reference results) trains on ONE thread whatever
 *                        --threads says; deal (opt-in, batches of B = 1..64 deals, default 8) trains on the requested threads, its state
 *                        does not depend on the thread count, but it is another strategy sample than shared (mwcli ITER = ceil(deals/B))
 *   --no-cache  --cache-dir DIR  --work-dir DIR  --delete-cache-on-exit
 *   --solver-folder DIR   use the EightMax 5.35 mwcli.exe in DIR (absolute; DIR/EightMax/mwcli.exe or DIR/mwcli.exe) instead of the
 *                        bundled one; it must be the pinned 5.35 build, and it runs only on Windows
 *                        (without --engine-manager only; RUN-SOLVER-ANALYSIS.cmd passes --engine-manager unless its choice is 5.35)
 * Every output goes OUTSIDE the application folder: --out DIR, else <temp>/EightMax-Workbench-Analysis/results/<time>; a folder
 * inside the application folder is refused (exit 2). Results are offline analysis: gtoClaim false, accuracyVerified false; nothing is
 * sent to a table. This tool starts no process (the analyzer's bridge starts mwcli). */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const A = require('../analysis/analyzer.cjs'), S = require('../analysis/service.cjs'), MB = require('../analysis/mwcli-bridge.cjs'), SI = require('../analysis/solver-identity.cjs');
const R = require('../src/solver-analysis-result.js'), RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js');

const APP = path.resolve(__dirname, '..');
const EXAMPLES = path.join(APP, 'examples', 'solver-analysis');
const VERBS = ['identity', 'analyze', 'batch', 'verify-result', 'verify-examples', 'serve', 'wait-ready'];

class UsageError extends Error {}
const usage = (m) => { throw new UsageError(m); };
const isInside = (p) => { const r = path.relative(APP, path.resolve(p)); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };

function parse(argv) {
  const o = { verb: argv[0], pos: [], flags: {} };
  const bool = new Set(['--allow-approximation', '--no-ev', '--no-cache', '--delete-cache-on-exit', '--json', '--recompute', '--quiet', '--engine-manager']);
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o.pos.push(a); continue; }
    if (bool.has(a)) { o.flags[a.slice(2)] = true; continue; }
    if (i + 1 >= argv.length) usage(a + ' needs a value');
    o.flags[a.slice(2)] = argv[++i];
  }
  return o;
}
const KNOWN = {
  common: ['out', 'json', 'quiet', 'work-dir', 'cache-dir', 'no-cache', 'delete-cache-on-exit', 'solver-folder', 'engine-manager', 'data-dir'],
  request: ['source', 'allow-approximation', 'deals', 'threads', 'mem-mib', 'timeout-s', 'ev-samples', 'ev-seed', 'ev-method', 'no-ev', 'seed', 'menus', 'payoff', 'streams', 'batch-deals'],
};
function allow(o, names) { for (const k of Object.keys(o.flags)) if (!names.includes(k)) usage('unknown option --' + k + ' for ' + o.verb); }
function whole(o, k) { const v = o.flags[k]; if (v === undefined) return undefined; if (!/^\d+$/.test(v)) usage('--' + k + ' needs a whole number'); return Number(v); }

function requestOf(o) {
  const lim = {}, req = {};
  for (const [f, k] of [['deals', 'deals'], ['threads', 'threads'], ['mem-mib', 'memMiB'], ['ev-samples', 'evSamples'], ['ev-seed', 'evSeed'], ['batch-deals', 'batchDeals']]) { const v = whole(o, f); if (v !== undefined) lim[k] = v; }
  if (o.flags.streams !== undefined) lim.streams = o.flags.streams;
  const ts = whole(o, 'timeout-s'); if (ts !== undefined) lim.timeoutMs = ts * 1000;
  if (o.flags.source !== undefined) req.source = o.flags.source;
  if (o.flags['allow-approximation']) req.allowApproximation = true;
  if (o.flags['ev-method'] !== undefined) req.evMethod = o.flags['ev-method'];
  if (o.flags['no-ev']) req.ev = false;
  const sd = whole(o, 'seed'); if (sd !== undefined) req.seed = sd;
  if (o.flags.menus !== undefined) req.menus = o.flags.menus;
  if (o.flags.payoff !== undefined) req.payoff = o.flags.payoff;
  req.limits = lim;
  const nr = A.normaliseRequest(req);
  if (!nr.ok) usage(nr.problems.join('; '));
  return nr.request;
}
function outDir(o, sub) {
  const d = o.flags.out ? path.resolve(o.flags.out) : path.join(MB.defaultWorkBase(), 'results', sub + '-' + new Date().toISOString().replace(/[:.]/g, '-'));
  if (isInside(d)) usage('refused: the output folder ' + d + ' is inside the application folder ' + APP + ' (use a folder outside it)');
  fs.mkdirSync(d, { recursive: true });
  return d;
}
function analyzerConfig(o) {
  const c = { root: APP };
  if (o.flags['work-dir']) { c.workBase = path.resolve(o.flags['work-dir']); if (isInside(c.workBase)) usage('refused: --work-dir inside the application folder'); }
  if (o.flags['cache-dir']) { c.cacheDir = path.resolve(o.flags['cache-dir']); if (isInside(c.cacheDir)) usage('refused: --cache-dir inside the application folder'); }
  if (o.flags['no-cache']) c.cache = false;
  if (o.flags['delete-cache-on-exit']) c.deleteCacheOnExit = true;
  if (o.flags['solver-folder'] !== undefined) {
    if (o.flags['engine-manager']) usage('--solver-folder and --engine-manager exclude each other (with the engine manager, select the engine: ENGINES.cmd select ID)');
    if (!path.isAbsolute(o.flags['solver-folder'])) usage('--solver-folder needs an absolute folder');
    c.userFolder = path.resolve(o.flags['solver-folder']);
  }
  // 0.37.0 Milestone 6.5 (additive, opt-in): --engine-manager obtains the engine from analysis/engine-manager.cjs (the selection of
  // ENGINES.cmd / tools/engine-manager-0370m65.cjs, else the default engine); --data-dir DIR names its data dir (else EIGHTMAX_WB_DATA / the OS default)
  if (o.flags['data-dir'] !== undefined) {
    if (!o.flags['engine-manager']) usage('--data-dir needs --engine-manager');
    if (!path.isAbsolute(o.flags['data-dir'])) usage('--data-dir needs an absolute folder');
    c.dataDir = path.resolve(o.flags['data-dir']);
  }
  return c;
}
/** The analyzer of a verb: the 6.4 analyzer, or (0.37.0 Milestone 6.5, --engine-manager) the engine-manager analyzer. */
function makeAnalyzer(o, extra) {
  const c = Object.assign(analyzerConfig(o), extra || {});
  return o.flags['engine-manager'] ? A.createAnalyzer65(c) : A.createAnalyzer(c);
}
function readRecords(file) {
  if (!file) usage('a RECORD.jsonl file is required');
  let text; try { text = fs.readFileSync(path.resolve(file), 'utf8'); } catch (e) { usage('cannot read ' + file + ': ' + e.message); }
  const p = RH.parseJsonl(text, { validate: false });
  if (p.errors.length) usage(file + ' line ' + p.errors[0].line + ': ' + p.errors[0].message);
  return p.records;
}
function pickRecord(records, hand, file) {
  const r = records.find((x) => x.hand === hand);
  if (!r) usage('no hand ' + hand + ' in ' + file + ' (hands: ' + records.map((x) => x.hand).slice(0, 20).join(', ') + ')');
  return r;
}
const writeJson = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n');
const okStatus = (res) => res && res.coverage && (res.coverage.status === 'exact' || res.coverage.status === 'approximate');
const print = (o, s) => { if (!o.flags.quiet) process.stdout.write(s + '\n'); };
const progress = (o) => (p) => { if (!o.flags.json && !o.flags.quiet) process.stderr.write('  [' + p.stage + '] ' + (p.message || '') + '\n'); };

// 0.37.0 Milestone 6.6 (package W1): the engine in effect, as RUN-SOLVER-ANALYSIS.cmd and the service window print it
const HOW_TEXT = Object.freeze({ selected: 'selected with ENGINES.cmd', default: 'the default engine (the newest supported trusted engine; none selected)',
  'dev-override': 'development override EIGHTMAX_M65_MWCLI (Linux CI only)', given: 'given by the caller' });
/** {engineId, version, build, status, label, how, code, message} of an engine-manager identity value (engineId null when no engine is usable). */
function activeEngine(v) {
  const s = v && v.ok ? v.summary || {} : {}, how = v && v.locate ? v.locate.how || null : null;
  return { engineId: s.engineId || null, version: s.version || null, build: s.build || null, status: s.status || null, label: s.label || null, how,
    code: v && !v.ok ? v.code || null : null, message: v && !v.ok ? v.message || null : null };
}
function engineLine(e) {
  if (!e.engineId) return 'Active engine: none usable (' + (e.code || 'engine-none-usable') + ')' + (e.how ? ' - ' + (HOW_TEXT[e.how] || e.how) : '');
  return 'Active engine: ' + e.engineId + ' (EightMax ' + e.version + ', build ' + e.build + (e.status ? ', ' + e.status : '') + (e.label && e.label !== e.status ? ', ' + e.label : '') + ') - chosen: ' + (HOW_TEXT[e.how] || e.how || 'unknown');
}

// ------------------------------------------------------------------------------------------------------------------- verbs
async function identity(o) {
  allow(o, ['json', 'solver-folder', 'engine-manager', 'data-dir']);
  const an = makeAnalyzer(o, { cache: false });
  try {
    const v = await an.identity({ refresh: true });
    // 0.37.0 Milestone 6.6 (package W1): with --engine-manager the line names the ACTIVE engine (its version, build, id and how it was
    // chosen), no longer the pinned 5.35 program; a failed engine-manager check names no version at all (it has no engine)
    const em = !!o.flags['engine-manager'], es = em && v.ok ? v.summary : null;
    const out = { ok: !!(v.ok && v.verify && v.verify.identityVerified), code: v.code || null, message: v.message || null, solver: em && !v.ok ? null : v.summary || null, checks: v.verify ? v.verify.checks : null, ms: v.ms };
    if (em) out.engine = activeEngine(v);
    if (o.flags.json) print(o, JSON.stringify(out, null, 1));
    else {
      const who = em ? (es ? 'EightMax ' + es.version + ' build ' + es.build : 'engine manager: no engine') : 'EightMax ' + SI.PINNED.version + ' build ' + SI.PINNED.build;
      print(o, (out.ok ? 'VERIFIED ' : 'NOT AVAILABLE ') + who + (v.summary && v.summary.program && (!em || es) ? ' - ' + v.summary.program : '') + (out.message ? ' - ' + out.message : ''));
      if (em) print(o, engineLine(out.engine));
      for (const [name, state] of Object.entries(out.checks || {})) print(o, '  ' + name + ': ' + state);
      if (v.verify && v.verify.sha256) print(o, '  program SHA-256 ' + v.verify.sha256 + ' (' + (v.verify.kind || '?') + '), ' + v.verify.buildIdLine + ', ' + v.ms + ' ms');
    }
    return out.ok ? 0 : 1;
  } finally { an.close(); }
}

async function analyze(o) {
  allow(o, [...KNOWN.common, ...KNOWN.request, 'hands', 'hand', 'action']);
  const file = o.flags.hands || o.pos[0], ofs = o.flags.hands ? -1 : 0;
  const hand = o.flags.hand !== undefined ? whole(o, 'hand') : (o.pos[1 + ofs] !== undefined ? Number(o.pos[1 + ofs]) : undefined);
  const k = o.flags.action !== undefined ? whole(o, 'action') : (o.pos[2 + ofs] !== undefined ? Number(o.pos[2 + ofs]) : undefined);
  if (!Number.isSafeInteger(hand) || !Number.isSafeInteger(k) || k < 0) usage('analyze --hands RECORD.jsonl --hand H --action K (or RECORD.jsonl H K)');
  const request = requestOf(o), rec = pickRecord(readRecords(file), hand, file), dir = outDir(o, 'analysis');
  const an = makeAnalyzer(o);
  try {
    const res = await an.analyze(rec, k, Object.assign({}, request, { tool: 'tools/solver-analysis-0370m64.cjs analyze', onProgress: progress(o) }));
    const f = path.join(dir, 'analysis-h' + hand + '-a' + k + '.json'); writeJson(f, res);
    if (o.flags.json) print(o, JSON.stringify(res, null, 1));
    else { for (const l of R.summary(res).text) print(o, l); print(o, 'Saved: ' + f); }
    return okStatus(res) ? 0 : 1;
  } finally { an.close(); }
}

function batchPairs(o, records) {
  const pairs = [];
  if (o.flags.pairs) {
    for (const t of String(o.flags.pairs).split(',')) { const m = /^(\d+):(\d+)$/.exec(t.trim()); if (!m) usage('--pairs is H:K,H:K,...'); pairs.push([Number(m[1]), Number(m[2])]); }
    return pairs;
  }
  const mode = o.flags.actions || 'scenario';
  if (!['scenario', 'preflop', 'all'].includes(mode)) usage('--actions is scenario, preflop or all');
  for (const r of records) {
    if (mode === 'scenario') { const s = r.source && r.source.scenario; if (s && Number.isSafeInteger(s.heroActionIndex)) pairs.push([r.hand, s.heroActionIndex]); continue; }
    (r.actions || []).forEach((a, i) => { if (mode === 'all' || a.street === 'preflop') pairs.push([r.hand, i]); });
  }
  if (!pairs.length) usage('no decisions selected (records without a scenario hero action: use --actions preflop|all or --pairs)');
  return pairs;
}
async function batch(o) {
  allow(o, [...KNOWN.common, ...KNOWN.request, 'hands', 'pairs', 'actions', 'max']);
  const file = o.flags.hands || o.pos[0], records = readRecords(file), request = requestOf(o);
  let pairs = batchPairs(o, records); const max = whole(o, 'max'); if (max !== undefined) pairs = pairs.slice(0, max);
  const dir = outDir(o, 'batch'), an = makeAnalyzer(o), rows = [];
  let stop = false; const onInt = () => { stop = true; }; process.once('SIGINT', onInt);
  try {
    for (const [h, k] of pairs) {
      if (stop) { rows.push({ hand: h, action: k, status: 'not-run', reason: 'interrupted' }); continue; }
      const rec = pickRecord(records, h, file), t0 = Date.now();
      const res = await an.analyze(rec, k, Object.assign({}, request, { tool: 'tools/solver-analysis-0370m64.cjs batch' }));
      const name = 'analysis-h' + h + '-a' + k + '.json'; writeJson(path.join(dir, name), res);
      const s = R.summary(res);
      rows.push({ hand: h, action: k, file: name, status: s.status, sourceKind: s.sourceKind, hero: s.hero, mostFrequent: s.mostFrequent, errors: res.errors.map((e) => e.code), seconds: (Date.now() - t0) / 1000 });
      print(o, (okStatus(res) ? 'ok   ' : 'FAIL ') + 'hand ' + h + ' action ' + k + ': ' + s.status + ' (' + s.sourceKind + ')' + (res.errors.length ? ' ' + res.errors.map((e) => e.code).join(', ') : ''));
    }
  } finally { process.removeListener('SIGINT', onInt); an.close(); }
  const count = (st) => rows.filter((r) => r.status === st).length;
  const out = { format: 'eightmax-workbench-solver-analysis-batch', version: 1, record: path.resolve(file), request, ok: rows.every((r) => r.status === 'exact' || r.status === 'approximate'),
    counts: { total: rows.length, exact: count('exact'), approximate: count('approximate'), unsupported: count('unsupported'), error: count('error'), notRun: count('not-run') }, results: rows, gtoClaim: false, accuracyVerified: false };
  writeJson(path.join(dir, 'batch.json'), out);
  print(o, 'Batch: ' + JSON.stringify(out.counts) + ' - ' + path.join(dir, 'batch.json'));
  return out.ok ? 0 : 1;
}

async function verifyOne(an, result, o, record) {
  const v = await an.verifyResult(result, { record, recompute: !!o.flags.recompute });
  return v;
}
async function verifyResult(o) {
  allow(o, [...KNOWN.common, 'record', 'hand', 'recompute']);
  const f = o.pos[0]; if (!f) usage('verify-result RESULT.json');
  let result; try { result = JSON.parse(fs.readFileSync(path.resolve(f), 'utf8')); } catch (e) { usage('cannot read ' + f + ': ' + e.message); }
  let record;
  if (o.flags.record) { if (o.flags.hand === undefined) usage('--record needs --hand'); record = pickRecord(readRecords(o.flags.record), whole(o, 'hand'), o.flags.record); }
  const an = makeAnalyzer(o);
  try {
    const v = await verifyOne(an, result, o, record);
    const out = { format: 'eightmax-workbench-solver-analysis-verification', version: 1, file: path.resolve(f), ok: v.ok, verdict: v.verdict, numbersVerified: v.numbersVerified,
      recompute: !!o.flags.recompute, checks: v.checks, recomputed: v.recomputed || null };
    if (o.flags.out) writeJson(path.join(outDir(o, 'verify'), 'verify-result.json'), out);
    if (o.flags.json) print(o, JSON.stringify(out, null, 1));
    else { for (const c of v.checks) print(o, (c.notChecked ? 'NOT CHECKED ' : c.ok ? 'ok   ' : 'FAIL ') + c.name + (c.detail && !c.ok ? ' - ' + c.detail : '')); print(o, (v.verdict === 'structure-verified' && v.checks.some((c) => c.notChecked && /^withheld figures/.test(c.name)) ? WITHHELD_TEXT : VERDICT_TEXT[v.verdict]) + ' ' + f); }
    return v.verdict === 'verified' ? 0 : v.verdict === 'structure-verified' ? 3 : 1;
  } finally { an.close(); }
}
// Milestone 6.5: an insufficiently trained result carries WITHHELD figures that no tool re-checks (--recompute is for native results)
const WITHHELD_TEXT = 'STRUCTURE VERIFIED - withheld figures NOT verified (not re-checked by this tool, also not with --recompute)';
const VERDICT_TEXT = Object.freeze({ verified: 'VERIFIED', 'structure-verified': 'STRUCTURE VERIFIED - solver numbers NOT verified (use --recompute)', rejected: 'NOT VERIFIED' });
function savedResults() {
  const out = [];
  const walk = (d) => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.json$/i.test(e.name)) out.push(p); } };
  walk(EXAMPLES);
  return out.sort().filter((p) => { try { const j = JSON.parse(fs.readFileSync(p, 'utf8')); return j && j.format === R.FORMAT; } catch (e) { return false; } });
}
async function verifyExamples(o) {
  allow(o, [...KNOWN.common, 'recompute']);
  const files = savedResults(), dir = outDir(o, 'verify-examples'), an = makeAnalyzer(o), rows = [];
  try {
    for (const f of files) {
      const t0 = Date.now(), result = JSON.parse(fs.readFileSync(f, 'utf8'));
      const v = await verifyOne(an, result, o);
      const rel = path.relative(APP, f).split(path.sep).join('/');
      rows.push({ file: rel, sourceKind: result.source && result.source.kind, status: result.coverage && result.coverage.status, ok: v.ok, verdict: v.verdict, numbersVerified: v.numbersVerified,
        failed: v.checks.filter((c) => !c.ok), checks: v.checks.length, seconds: (Date.now() - t0) / 1000 });
      print(o, (v.verdict === 'verified' ? 'ok   ' : v.verdict === 'structure-verified' ? 'STRUCTURE ONLY ' : 'FAIL ') + rel + ' (' + (result.source && result.source.kind) + ', ' + v.checks.length + ' checks)' + (v.ok ? '' : ': ' + v.checks.filter((c) => !c.ok).map((c) => c.name + (c.detail ? ' - ' + c.detail : '')).join('; ')));
    }
  } finally { an.close(); }
  const so = rows.filter((r) => r.verdict === 'structure-verified').length;
  const out = { format: 'eightmax-workbench-solver-analysis-verify-examples', version: 1, ok: files.length > 0 && rows.every((r) => r.ok), recompute: !!o.flags.recompute, count: rows.length,
    failed: rows.filter((r) => !r.ok).length, structureOnly: so, verified: rows.filter((r) => r.verdict === 'verified').length,
    summary: rows.length + ' saved analysis result(s) re-verified, ' + rows.filter((r) => !r.ok).length + ' failed' + (so ? ', ' + so + ' structure only (solver numbers not re-checked: use --recompute)' : ''), results: rows };
  writeJson(path.join(dir, 'verify-examples.json'), out);
  print(o, (out.ok ? 'PASS ' : 'FAIL ') + out.summary + (files.length ? '' : ' (no saved analysis result found under examples/solver-analysis)') + ' - ' + path.join(dir, 'verify-examples.json'));
  return out.ok ? 0 : 1;
}

async function serve(o) {
  allow(o, ['port', 'max-deals', 'max-threads', 'max-mem-mib', 'max-timeout-s', 'work-dir', 'cache-dir', 'no-cache', 'delete-cache-on-exit', 'engine-manager', 'data-dir', 'hw-max-threads', 'hw-mem-cap-mib']);
  const port = o.flags.port !== undefined ? whole(o, 'port') : S.DEFAULT_PORT;
  const maxLimits = {};
  for (const [f, k, m] of [['max-deals', 'deals', 1], ['max-threads', 'threads', 1], ['max-mem-mib', 'memMiB', 1], ['max-timeout-s', 'timeoutMs', 1000]]) { const v = whole(o, f); if (v !== undefined) maxLimits[k] = v * m; }
  // 0.37.0 M6.5 package M: limits of the hardware recommendation (api/analysis/hardware), at most the service maximum (--max-threads / --max-mem-mib)
  const hardwareLimits = {}; for (const [f, k] of [['hw-max-threads', 'maxThreads'], ['hw-mem-cap-mib', 'memCapMiB']]) { const v = whole(o, f); if (v !== undefined) hardwareLimits[k] = v; }
  const ac = analyzerConfig(o), svcCfg = { port, root: APP, analyzerConfig: ac, maxLimits, dataDir: ac.dataDir, hardwareLimits };
  // 0.37.0 Milestone 6.5: --engine-manager serves the engine-manager analyzer and the api/analysis/engines endpoints
  const svc = (o.flags['engine-manager'] ? S.createService65 : S.createService)(Object.assign(svcCfg, { log: (m) => process.stdout.write(new Date().toISOString().slice(11, 19) + ' ' + m + '\n') }));
  const st = await svc.start();
  if (!st.ok) { process.stderr.write('Cannot start the analysis service: ' + st.message + (st.code === 'port-in-use' ? ' (is it already running? use --port N)' : '') + '\n'); return 1; }
  process.stdout.write('EightMax Workbench solver analysis (offline): ' + st.url + '\nOpen that address in the browser (the Solver Analysis section). Stop with Ctrl+C.\n');
  // 0.37.0 Milestone 6.6 (package W1): the service window names the engine in effect (verified now; the service re-checks before each use)
  if (o.flags['engine-manager']) { const v = await svc.identity(false); process.stdout.write(engineLine(activeEngine(v)) + '\n'); }
  else process.stdout.write('Engine: the pinned EightMax ' + SI.PINNED.version + ' program (build ' + SI.PINNED.build + ', Milestone 6.4 mode: no engine manager)\n');
  await new Promise((resolve) => { const bye = () => { process.stdout.write('stopping ...\n'); svc.stop().then(resolve); }; process.once('SIGINT', bye); process.once('SIGTERM', bye); });
  return 0;
}
async function waitReady(o) {
  allow(o, ['port', 'timeout-s']);
  const port = o.flags.port !== undefined ? whole(o, 'port') : S.DEFAULT_PORT, until = Date.now() + (whole(o, 'timeout-s') || 30) * 1000;
  const ask = () => new Promise((resolve) => {
    const r = http.get({ host: S.HOST, port, path: '/api/analysis/ping', headers: { Host: S.HOST + ':' + port }, timeout: 2000 }, (res) => {
      const ch = []; res.on('data', (c) => ch.push(c)); res.on('end', () => { try { resolve(res.statusCode === 200 && JSON.parse(Buffer.concat(ch).toString('utf8')).service === S.SERVICE); } catch (e) { resolve(false); } });
    });
    r.on('error', () => resolve(false)); r.on('timeout', () => { r.destroy(); resolve(false); });
  });
  while (Date.now() < until) { if (await ask()) { print(o, 'ready: http://' + S.HOST + ':' + port + '/'); return 0; } await new Promise((x) => setTimeout(x, 300)); }
  process.stderr.write('the analysis service did not answer on ' + S.HOST + ':' + port + '\n'); return 1;
}

async function main(argv) {
  const o = parse(argv);
  if (!o.verb || !VERBS.includes(o.verb)) usage('verb: ' + VERBS.join(' | '));
  if (o.verb === 'identity') return identity(o);
  if (o.verb === 'analyze') return analyze(o);
  if (o.verb === 'batch') return batch(o);
  if (o.verb === 'verify-result') return verifyResult(o);
  if (o.verb === 'verify-examples') return verifyExamples(o);
  if (o.verb === 'serve') return serve(o);
  return waitReady(o);
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => {
    if (e instanceof UsageError) { process.stderr.write('usage: ' + e.message + '\n(see the header of tools/solver-analysis-0370m64.cjs)\n'); process.exitCode = 2; }
    else { process.stderr.write('error: ' + (e && e.stack || e) + '\n'); process.exitCode = 1; }
  });
}
module.exports = Object.freeze({ main, savedResults, VERBS });
