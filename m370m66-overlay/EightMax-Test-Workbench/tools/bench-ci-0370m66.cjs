#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package B, design section 6 item 3): the CI GLUE of the sharded benchmark
 * (workflow ci-drafts/m66-bench.yml, and ci-drafts/m66-q537.yml for value stability and the real 5.37 tests). It runs INSIDE the
 * extracted Workbench tree (this file's folder is <tree>/tools); the repository checkout that holds the request is --repo. Never part of
 * what a user runs; the benchmark tools themselves are tools/solver-coverage-0370m65.cjs, tools/decisions62-0370m65.cjs and
 * tools/stability-0370m66.cjs. Pattern: the 6.5 study glue (m65-study/ci.cjs: plan / run / merge), plus an engine selection.
 *
 *   node tools/bench-ci-0370m66.cjs plan --repo DIR --request FILE
 *        validates the request; GITHUB_OUTPUT: matrix={"include":[{set,shard,n,name}...]}, maxParallel, round, engineSelect, engineCommit
 *   node tools/bench-ci-0370m66.cjs engine-info --repo DIR --request FILE --mwcli PATH --out ENGINE.json
 *        records the engine the shards use (select, version from --capabilities, build from --build-id - both read THROUGH THE BRIDGE
 *        analysis/mwcli-bridge.cjs -, SHA-256, source commit) and refuses (exit 1) a release program whose SHA-256 or build differs from
 *        the request, a built program whose build differs from the request's expectBuild (when given) or that is not 5.37
 *   node tools/bench-ci-0370m66.cjs prepare --repo DIR --request FILE --set S --shard i/n --engine ENGINE.json --mwcli PATH --results DIR
 *        checks the program against ENGINE.json, writes the set's tool arguments with --shard i/n (split shard) one per line to
 *        DIR/S/S-i.args, the start of DIR/S/S-i.meta.json and the log header, and appends to GITHUB_ENV: EIGHTMAX_M65_MWCLI,
 *        EIGHTMAX_M65_MWCLI_SHA256 (and EIGHTMAX_M66_MWCLI_537 for a 5.37 engine), BENCH_TOOL, BENCH_ARGS, BENCH_LOG, BENCH_TIMEOUT_MIN.
 *        THE WORKFLOW STARTS THE TOOL (this file starts no process; isolation rule of 6.4 / 6.5): in the tree, without a shell eval,
 *          mapfile -t A < "$BENCH_ARGS"; timeout --kill-after=30s "${BENCH_TIMEOUT_MIN}m" node "$BENCH_TOOL" "${A[@]}"
 *        stopped at the set's timeoutMinutes (<= 285, so a shard job of at most 300 minutes still uploads). The JSONL is appended per
 *        decision by the tool, so a stopped shard keeps what it finished.
 *   node tools/bench-ci-0370m66.cjs finish  --repo DIR --request FILE --set S --shard i/n --results DIR --exit-code N --wall-seconds T
 *        completes the meta (exit code; timed out = 124 or 137 from timeout(1); wall seconds; machine at the end)
 *   node tools/bench-ci-0370m66.cjs merge --repo DIR --request FILE --in DIR --out DIR [--engine ENGINE.json]
 *        concatenates every set's shard outputs (JSONL: one line per key, the last one wins; JSON: copied), copies logs and meta, writes
 *        SUMMARY.json (planned vs found shards, exit codes, timed-out, failed and unfinished shards, lines) and builds the report with
 *        tools/bench-report-0370m66.cjs IN THIS PROCESS with the request's report inputs (BENCH-REPORT.json / .md / .log). A missing,
 *        unfinished or timed-out shard is listed, never hidden. The report gets the PLANNED decisions of every input (EXPECTED.json, see
 *        expected) as its denominators and the shard status (SHARDS.json), so a lost shard lowers a percentage and marks the report
 *        INCOMPLETE (review finding B-2); SUMMARY.json carries complete true/false (the workflow fails the merge job after the push when
 *        it is false, so an incomplete run is never green)
 *   node tools/bench-ci-0370m66.cjs expected --request FILE --out EXPECTED.json
 *        the planned decisions of every report input of the request (format m66-bench-expected): ids with street (and live / route
 *        for a set file), budgets for the 62-decision study; derived from each set's own arguments (--set-file, --subset cov134, --ids,
 *        --cells, --budgets) the same way the tools select their decisions; a B0 file input (report.files) gets the plan of the B1
 *        set of the same kind
 *   node tools/bench-ci-0370m66.cjs estimate --b0 FILE.jsonl --shards N [--factor F] [--order-of cov134|d62 [--budgets a,b,...]]
 *        an ESTIMATE (labelled) of the seconds per shard from the per-decision seconds of an earlier run (B0), with the same round-robin
 *        split as the tools' --shard i/n, times F (default 1): helps to choose N so that every shard stays under 5 h
 *   node tools/bench-ci-0370m66.cjs tap-summary --tap FILE [--request FILE (its requireTests) | --require NAME[|NAME]]
 *        pass / fail / skip counts of a node --test TAP file; exit 1 when a test failed or a REQUIRED test was skipped or is missing
 *        (a skipped real-engine test is not a pass)
 *   node tools/bench-ci-0370m66.cjs pack-paths
 *        prints the Workbench paths the benchmark needs (PACK_PATHS) for: git archive --format=tar.gz -o tree.tar.gz HEAD -- <paths>
 * Request (format m66-bench-request, version 1) - see ci-drafts/m66-bench-request.json and docs/BENCHMARKS-0.37.0-M6.6.md.
 * Exports: TOOL, FORMAT, TOOLS, PACK_PATHS, LIMITS, validateRequest, readRequest, matrix, shardSplit, engineInfo, envFor, prepare, finish,
 * merge, estimate, tapSummary, mergeSet, plannedOf, expectedOf, main. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const MB = require('../analysis/mwcli-bridge.cjs'), REP = require('./bench-report-0370m66.cjs');
const TREE = path.join(__dirname, '..');
const TOOL = 'tools/bench-ci-0370m66.cjs';
const FORMAT = 'm66-bench-request', VERSION = 1;
const TOOLS = Object.freeze({ 'tools/solver-coverage-0370m65.cjs': { key: ['profile', 'rowKind', 'id'] }, 'tools/decisions62-0370m65.cjs': { key: ['id', 'study', 'budget'] }, 'tools/stability-0370m66.cjs': { key: null },
  'tools/coverage-matrix-0370m65.cjs': { key: null } });   // the 2,776-situation matrix (static; review finding B-3)
// evidence/0.37.0-m66/engine-manifest-537 is read by tests/engine-manifest-537-0370m66.test.cjs (m66-q537 real-tests; round 1, run
// 49765498724, failed with ENOENT because the archive had no evidence folder). evidence/0.37.0-m66/hu-cfgs (about 0.9 MB) is read by
// tests/hu-cfg-export-0370m66.test.cjs in ci-drafts/m66-store-proof.yml (package P review finding 2). Only those small folders are
// added, not all of evidence/; tests/ci-drafts-0370m66.test.cjs checks that every evidence folder a CI-run test reads is packed.
const PACK_PATHS = Object.freeze(['analysis', 'engine-profiles', 'evidence/0.37.0-m66/engine-manifest-537', 'evidence/0.37.0-m66/hu-cfgs', 'examples', 'solvers', 'src', 'tests', 'tools', 'vendor']);
const LIMITS = Object.freeze({ jobMinutes: 300, toolMinutesMax: 285, shardsMax: 64, setsMax: 16 });
const REPORT_INPUTS = Object.freeze(['cov134-b0', 'cov134-b1', 'unseen-b0', 'unseen-b1', 'd62-b0', 'd62-b1', 'matrix-b0', 'matrix-b1']);
const ID = /^[a-z0-9][a-z0-9-]{0,40}$/, ARG = /^[A-Za-z0-9_.,=:/{}+-]*$/, HEX64 = /^[0-9a-f]{64}$/, HEX40 = /^[0-9a-f]{40}$/, HEX16 = /^[0-9a-f]{16}$/, REL = /^m66-bench\/[A-Za-z0-9_./-]+$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const sha256File = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

// ------------------------------------------------------------------------------------------------------------------- request
/** Problems of a request (empty = valid). Every value that reaches a command line or a path is checked here. */
function validateRequest(r) {
  const p = [];
  if (!isObj(r) || r.format !== FORMAT || r.version !== VERSION) return ['not a ' + FORMAT + ' version ' + VERSION];
  if (!ID.test(String(r.round || ''))) p.push('round: a short id (a-z 0-9 -)');
  if (!isObj(r.tree) || !REL.test(String(r.tree.file || '')) || !HEX64.test(String(r.tree.sha256 || ''))) p.push('tree: {file: m66-bench/..., sha256}');
  const e = r.engine;
  if (!isObj(e) || !['release-536', 'build-537'].includes(e.select)) p.push('engine.select: release-536 or build-537');
  else if (e.select === 'release-536') { if (!REL.test(String(e.file || '')) || !HEX64.test(String(e.sha256 || '')) || !HEX16.test(String(e.build || '')) || e.version !== '5.36') p.push('engine (release-536): {file: m66-bench/..., sha256, build (16 hex), version "5.36"}'); }
  else { if (!/^[A-Za-z0-9._/-]{1,80}$/.test(String(e.ref || '')) || !HEX40.test(String(e.commit || ''))) p.push('engine (build-537): {ref (branch), commit (40 hex, the exact commit built)}'); if (e.expectBuild !== undefined && e.expectBuild !== null && !HEX16.test(String(e.expectBuild))) p.push('engine.expectBuild: 16 hex or null'); }
  if (r.maxParallel !== undefined && !(Number.isInteger(r.maxParallel) && r.maxParallel >= 1 && r.maxParallel <= 20)) p.push('maxParallel 1..20');
  if (!Array.isArray(r.sets) || !r.sets.length || r.sets.length > LIMITS.setsMax) p.push('sets: 1..' + LIMITS.setsMax);
  const ids = new Set();
  for (const s of Array.isArray(r.sets) ? r.sets : []) {
    if (!isObj(s) || !ID.test(String(s.id || ''))) { p.push('set id ' + (s && s.id)); continue; }
    if (ids.has(s.id)) p.push('set id repeated: ' + s.id); ids.add(s.id);
    if (!TOOLS[s.tool]) p.push(s.id + ': tool must be one of ' + Object.keys(TOOLS).join(', '));
    if (!['shard', 'none'].includes(s.split)) p.push(s.id + ': split shard|none');
    if (!(Number.isInteger(s.shards) && s.shards >= 1 && s.shards <= LIMITS.shardsMax)) p.push(s.id + ': shards 1..' + LIMITS.shardsMax);
    if (s.split === 'none' && s.shards !== 1) p.push(s.id + ': split none needs shards 1');
    if (!['jsonl', 'json'].includes(s.output)) p.push(s.id + ': output jsonl|json');
    if (TOOLS[s.tool] && (s.output === 'jsonl') !== (TOOLS[s.tool].key !== null)) p.push(s.id + ': ' + s.tool + ' writes ' + (TOOLS[s.tool].key ? 'jsonl' : 'json'));
    if (!(Number.isInteger(s.timeoutMinutes) && s.timeoutMinutes >= 1 && s.timeoutMinutes <= LIMITS.toolMinutesMax)) p.push(s.id + ': timeoutMinutes 1..' + LIMITS.toolMinutesMax + ' (the shard job is stopped at ' + LIMITS.jobMinutes + ')');
    if (!Array.isArray(s.args) || s.args.some((a) => typeof a !== 'string' || !ARG.test(a))) p.push(s.id + ': args must be plain strings');
    else { if (!s.args.includes('{OUT}')) p.push(s.id + ': args must contain {OUT}'); if (s.args.includes('--shard')) p.push(s.id + ': --shard is added by the glue'); }
    if (s.engineVersion !== undefined && !/^\d+\.\d+$/.test(String(s.engineVersion))) p.push(s.id + ': engineVersion like 5.37');
  }
  const rp = r.report;
  if (rp !== undefined) {
    if (!isObj(rp)) p.push('report: an object');
    else {
      for (const [k, v] of Object.entries(rp.sets || {})) { if (!REPORT_INPUTS.includes(k)) p.push('report.sets: unknown input ' + k); else if (!ids.has(v)) p.push('report.sets.' + k + ': no set ' + v); }
      for (const [k, v] of Object.entries(rp.files || {})) { if (!REPORT_INPUTS.includes(k)) p.push('report.files: unknown input ' + k); else if (!REL.test(String(v))) p.push('report.files.' + k + ': a file under m66-bench/'); }
      for (const v of rp.stability || []) if (!ids.has(v)) p.push('report.stability: no set ' + v);
      for (const k of ['engineB0', 'engineB1']) if (rp[k] !== undefined && !/^[0-9.]+:[0-9a-f]{16}$/.test(String(rp[k]))) p.push('report.' + k + ': VERSION:BUILD16');
      if (rp.title !== undefined && (typeof rp.title !== 'string' || rp.title.length > 200 || /[\n`$]/.test(rp.title))) p.push('report.title: plain text');
    }
  }
  if (r.realTests !== undefined) {
    if (!Array.isArray(r.realTests) || r.realTests.some((t) => typeof t !== 'string' || !/^tests\/[a-z0-9.-]+\.test\.cjs$/.test(t))) p.push('realTests: tests/*.test.cjs files');
    if (r.requireTests !== undefined && (!Array.isArray(r.requireTests) || r.requireTests.some((t) => typeof t !== 'string' || t.length > 200 || /[\n`$]/.test(t)))) p.push('requireTests: test names');
  }
  return p;
}
function readRequest(file) {
  const r = JSON.parse(fs.readFileSync(file, 'utf8')), p = validateRequest(r);
  if (p.length) throw new Error('request ' + file + ': ' + p.join('; '));
  return r;
}
function matrix(r) {
  const inc = [];
  for (const s of r.sets) for (let i = 1; i <= s.shards; i++) inc.push({ set: s.id, shard: i, n: s.shards, name: s.id + '-' + i });
  return { include: inc };
}
/** The indices of shard i/n of a list of length len (the tools' rule: every n-th from i, 1-based). */
function shardSplit(len, i, n) { const out = []; for (let k = 0; k < len; k++) if (k % n === i - 1) out.push(k); return out; }

// ------------------------------------------------------------------------------------------------------------------- planned decisions
function argOf(args, name) { const i = args.indexOf(name); return i >= 0 && i + 1 < args.length ? args[i + 1] : null; }
const inTree = (p) => (path.isAbsolute(p) ? p : path.join(TREE, p));
/** The decisions a set PLANS (all shards together), as the set's tool selects them from its arguments: {ids, street {id: street},
 *  live {id: n}, route {id: route} (set files only), budgets (62-decision study)}. Offline (the 6.4 matrix is evaluated for cov134:
 *  about 20 s). null for a tool without per-decision rows (the static matrix). */
function plannedOf(set) {
  const a = set.args, ids = argOf(a, '--ids') ? argOf(a, '--ids').split(',').filter(Boolean) : null;
  const pick = (list) => (ids ? list.filter((x) => ids.includes(x.id)) : list);
  const sf = argOf(a, '--set-file');
  if (sf && (set.tool === 'tools/solver-coverage-0370m65.cjs' || set.tool === 'tools/stability-0370m66.cjs')) {
    const U = require('./bench-unseen-0370m66.cjs'), HR = require('../src/hand-replay.js'), SC = require('./solver-coverage-0370m65.cjs'), doc = U.loadSet(inTree(sf));
    const ds = pick(doc.decisions), street = {}, live = {}, route = {};
    for (const d of ds) { const rt = SC.routeFor(HR.decisionPoint(d.record, d.actionIndex)); street[d.id] = d.street; live[d.id] = rt.live; route[d.id] = rt.route; }
    return { ids: ds.map((d) => d.id), street, live, route, from: 'set file ' + path.basename(sf) };
  }
  if (set.tool === 'tools/solver-coverage-0370m65.cjs' || (set.tool === 'tools/stability-0370m66.cjs' && (argOf(a, '--subset') === 'cov134' || (ids && !argOf(a, '--cells'))))) {
    const idsFile = argOf(a, '--ids-file'), C = require('./solver-coverage-0370m65.cjs').cellsOf();
    let list = ids || (idsFile ? JSON.parse(fs.readFileSync(inTree(idsFile), 'utf8')) : C.subset);
    if (set.tool === 'tools/stability-0370m66.cjs' && ids) list = ids;   // --ids of the 6.4 matrix (any cell)
    let street = {}; if (set.tool === 'tools/stability-0370m66.cjs' && ids) { const M = new Map(require('./solver-coverage-0370m64.cjs').buildMatrix().cells.map((c) => [c.id, c])); for (const id of list) street[id] = M.has(id) ? M.get(id).street : 'unknown'; }
    else for (const id of list) street[id] = C.byId.has(id) ? C.byId.get(id).street : 'unknown';
    return { ids: list, street, from: ids ? '--ids' : idsFile ? '--ids-file' : 'the 134-cell native subset' };
  }
  if (set.tool === 'tools/decisions62-0370m65.cjs' || set.tool === 'tools/stability-0370m66.cjs') {
    const D = require('./decisions62-0370m65.cjs'), cf = argOf(a, '--cells'), cd = D.loadCells(cf ? inTree(cf) : undefined), cells = pick(cd.cells);
    const out = { ids: cells.map((c) => c.id), street: Object.fromEntries(cells.map((c) => [c.id, c.street])), live: Object.fromEntries(cells.map((c) => [c.id, c.live])), from: cf ? 'cells ' + path.basename(cf) : 'cells62.json' };
    if (set.tool === 'tools/decisions62-0370m65.cjs') out.budgets = argOf(a, '--budgets') ? argOf(a, '--budgets').split(',').map(Number) : D.BUDGETS.slice();
    return out;
  }
  return null;
}
/** The planned decisions of every report input of a request (format m66-bench-expected). */
function expectedOf(r) {
  const rp = r.report || {}, inputs = {}, byId = new Map(r.sets.map((s) => [s.id, s]));
  for (const [k, v] of Object.entries(rp.sets || {})) { const p = plannedOf(byId.get(v)); if (p) inputs[k] = Object.assign(p, { set: v }); }
  for (const k of Object.keys(rp.files || {})) {   // a B0 file: the plan of the B1 set of the same kind (else the tool's default)
    if (/^matrix-/.test(k)) continue;
    const twin = k.replace(/-b0$/, '-b1');
    if (inputs[twin]) inputs[k] = Object.assign({}, inputs[twin], { set: null, from: inputs[twin].from + ' (the plan of ' + twin + ')' });
    else if (/^cov134-/.test(k)) inputs[k] = Object.assign(plannedOf({ tool: 'tools/solver-coverage-0370m65.cjs', args: [] }), { set: null });
    else if (/^d62-/.test(k)) inputs[k] = Object.assign(plannedOf({ tool: 'tools/decisions62-0370m65.cjs', args: [] }), { set: null });
  }
  const st = (rp.stability || []).map((id) => plannedOf(byId.get(id))).filter(Boolean);
  if (st.length) { const ids = [], street = {}; for (const p of st) for (const id of p.ids) if (!street[id]) { ids.push(id); street[id] = p.street[id]; } inputs.stability = { ids, street, sets: rp.stability.slice() }; }
  return { format: 'm66-bench-expected', version: 1, round: r.round, note: 'planned decisions per report input, derived from the request (tools/bench-ci-0370m66.cjs expected)', inputs };
}

// ------------------------------------------------------------------------------------------------------------------- engine
/** The engine the shards use, read THROUGH THE BRIDGE (analysis/mwcli-bridge.cjs: --build-id, --capabilities; this file starts no
 *  process itself). bridge: an MB.create() instance (tests pass a fake program through programArgsPrefix). */
async function engineInfo(r, mwcli, bridge) {
  const e = r.engine, sha = sha256File(mwcli), b = bridge || MB.create({ program: path.resolve(mwcli) });
  const bid = await b.buildId(), cr = await b.capabilities(), caps = cr && cr.ok ? cr.info : null;
  const info = { format: 'm66-bench-engine', select: e.select, sha256: sha, build: bid && bid.ok ? bid.build : null, version: caps && (caps.version || caps.engineVersion) ? String(caps.version || caps.engineVersion) : null,
    apiVersion: caps && caps.apiVersion ? caps.apiVersion : null, evPolicies: caps && caps.features && Array.isArray(caps.features.evPolicies) ? caps.features.evPolicies : null,
    evMaxSamples: caps && caps.features && Number.isFinite(caps.features.evMaxSamples) ? caps.features.evMaxSamples : null, huSolver: !!(caps && (caps.huSolver || (caps.features && caps.features.huSolver) || (Array.isArray(caps.verbs) && caps.verbs.includes('--hu-solve')))),
    source: e.select === 'release-536' ? { file: e.file, requestSha256: e.sha256, requestBuild: e.build } : { ref: e.ref, commit: e.commit, expectBuild: e.expectBuild || null }, problems: [] };
  if (!info.build) info.problems.push('no EightMaxBuild from --build-id' + (bid && bid.message ? ': ' + bid.message : ''));
  if (!caps) info.problems.push('no --capabilities' + (cr && cr.message ? ': ' + cr.message : ''));
  if (e.select === 'release-536') { if (sha !== e.sha256) info.problems.push('SHA-256 ' + sha + ' is not the request\'s ' + e.sha256); if (info.build !== e.build) info.problems.push('build ' + info.build + ' is not the request\'s ' + e.build); }
  else { if (e.expectBuild && info.build !== e.expectBuild) info.problems.push('build ' + info.build + ' is not the expected ' + e.expectBuild); if (info.version && !/^5\.37/.test(info.version)) info.problems.push('build-537 gave engine version ' + info.version); }
  return info;
}

// ------------------------------------------------------------------------------------------------------------------- run
function machine() {
  const c = os.cpus();
  let memAvailable = null; try { const m = /MemAvailable:\s+(\d+) kB/.exec(fs.readFileSync('/proc/meminfo', 'utf8')); if (m) memAvailable = Math.round(+m[1] / 1024); } catch (e) { /* not linux */ }
  return { cpuModel: c[0] ? c[0].model.trim() : null, cpus: c.length, totalMemMiB: Math.round(os.totalmem() / 1048576), memAvailableMiB: memAvailable, loadavg: os.loadavg().map((x) => Math.round(x * 100) / 100),
    platform: process.platform + '-' + process.arch, node: process.version, imageOS: process.env.ImageOS || null, imageVersion: process.env.ImageVersion || null, runnerName: process.env.RUNNER_NAME || null };
}
function envFor(engine, mwcli) {
  const env = { EIGHTMAX_M65_MWCLI: path.resolve(mwcli), EIGHTMAX_M65_MWCLI_SHA256: engine.sha256 };
  if (engine.version && /^5\.37/.test(engine.version)) env.EIGHTMAX_M66_MWCLI_537 = path.resolve(mwcli);
  return env;
}
function shardOf(r, o) {
  const s = r.sets.find((x) => x.id === o.set); if (!s) throw new Error('no set ' + o.set);
  const m = /^(\d+)\/(\d+)$/.exec(o.shard || ''); if (!m || +m[2] !== s.shards || +m[1] < 1 || +m[1] > s.shards) throw new Error('--shard i/' + s.shards);
  const i = +m[1], n = +m[2], dir = path.join(path.resolve(o.results), s.id), base = path.join(dir, s.id + '-' + i);
  return { s, i, n, dir, base, out: base + '.' + s.output, logFile: base + '.log', argsFile: base + '.args', metaFile: base + '.meta.json' };
}
/** prepare: checks the engine and the program, writes the tool's argument list (one per line: S-i.args) and the start of the meta, and
 *  returns the environment the WORKFLOW starts the tool with. The workflow runs (bash, no eval): mapfile -t A < S-i.args;
 *  timeout --kill-after=30s <timeoutMinutes>m node <tool> "${A[@]}"; then finish records the exit code. This file starts no process. */
function prepare(o) {
  const r = readRequest(o.request), x = shardOf(r, o), engine = JSON.parse(fs.readFileSync(o.engine, 'utf8'));
  if (engine.problems && engine.problems.length) throw new Error('engine refused: ' + engine.problems.join('; '));
  if (sha256File(o.mwcli) !== engine.sha256) throw new Error('the program ' + o.mwcli + ' is not the recorded engine (SHA-256)');
  if (x.s.engineVersion && engine.version !== x.s.engineVersion) throw new Error('set ' + x.s.id + ' needs engine ' + x.s.engineVersion + ', the job has ' + engine.version);
  fs.mkdirSync(x.dir, { recursive: true });
  const args = x.s.args.map((a) => a.split('{OUT}').join(x.out)); if (x.s.split === 'shard') args.push('--shard', x.i + '/' + x.n);
  if (args.some((a) => /[\n\r]/.test(a))) throw new Error('an argument holds a line break');
  fs.writeFileSync(x.argsFile, args.join('\n') + '\n');
  fs.writeFileSync(x.logFile, '[bench-ci] ' + x.s.tool + ' ' + args.join(' ') + '\n');
  const meta = { format: 'm66-bench-shard', round: r.round, set: x.s.id, shard: x.i, n: x.n, tool: x.s.tool, args, startedAt: new Date().toISOString(), endedAt: null, wallSeconds: null,
    exitCode: null, timedOut: null, timeLimitMs: x.s.timeoutMinutes * 60000, engine, machineStart: machine(), machineEnd: null,
    github: { runId: process.env.GITHUB_RUN_ID || null, runAttempt: process.env.GITHUB_RUN_ATTEMPT || null, sha: process.env.GITHUB_SHA || null, ref: process.env.GITHUB_REF || null } };
  fs.writeFileSync(x.metaFile, JSON.stringify(meta, null, 1) + '\n');
  const env = Object.assign(envFor(engine, o.mwcli), { BENCH_TOOL: x.s.tool, BENCH_ARGS: x.argsFile, BENCH_LOG: x.logFile, BENCH_TIMEOUT_MIN: String(x.s.timeoutMinutes) });
  if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, Object.entries(env).map(([k, v]) => k + '=' + v).join('\n') + '\n');
  return { env, args, meta };
}
/** finish: the tool's exit code as the workflow saw it (timeout(1): 124 = stopped at the limit, 137 = killed after it) and the wall time. */
function finish(o) {
  const r = readRequest(o.request), x = shardOf(r, o), meta = JSON.parse(fs.readFileSync(x.metaFile, 'utf8')), code = Number(o['exit-code']);
  if (!Number.isInteger(code)) throw new Error('--exit-code N');
  Object.assign(meta, { endedAt: new Date().toISOString(), wallSeconds: Number.isFinite(Number(o['wall-seconds'])) ? Number(o['wall-seconds']) : null, exitCode: code, timedOut: code === 124 || code === 137, machineEnd: machine() });
  if (meta.timedOut) fs.appendFileSync(x.logFile, '\n[bench-ci] stopped at the time limit of ' + meta.timeLimitMs + ' ms (exit ' + code + ')\n');
  fs.writeFileSync(x.metaFile, JSON.stringify(meta, null, 1) + '\n');
  return meta;
}

// ------------------------------------------------------------------------------------------------------------------- merge
function keyOf(line, key) { if (!Array.isArray(key) || !key.length) return JSON.stringify(line); return key.map((k) => JSON.stringify(line[k])).join('|'); }
/** Concatenate JSONL texts: one line per key, the last one wins (first-seen order). */
function mergeSet(texts, key) {
  const by = new Map(); let bad = 0;
  for (const t of texts) for (const l of t.split('\n')) { if (!l.trim()) continue; let j; try { j = JSON.parse(l); } catch (e) { bad++; continue; } const k = keyOf(j, key); if (by.has(k)) by.delete(k); by.set(k, l); }
  return { lines: [...by.values()], bad };
}
function walk(d, out) { if (!fs.existsSync(d)) return out; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; }
async function merge(o) {
  const r = readRequest(o.request), inDir = path.resolve(o.in), outDir = path.resolve(o.out), repo = path.resolve(o.repo || '.');
  fs.mkdirSync(outDir, { recursive: true });
  const files = walk(inDir, []);
  const summary = { format: 'm66-bench-summary', round: r.round, runId: process.env.GITHUB_RUN_ID || null, runAttempt: process.env.GITHUB_RUN_ATTEMPT || null, sha: process.env.GITHUB_SHA || null, engine: o.engine && fs.existsSync(o.engine) ? JSON.parse(fs.readFileSync(o.engine, 'utf8')) : null, sets: [], report: null };
  const merged = {};
  for (const s of r.sets) {
    const setDir = path.join(outDir, s.id), shardDir = path.join(setDir, 'shards'); fs.mkdirSync(shardDir, { recursive: true });
    const re = new RegExp('^' + s.id + '-(\\d+)\\.(jsonl|json|log|meta\\.json)$'), mine = files.filter((f) => re.test(path.basename(f)));
    const metas = [], outs = [];
    for (const f of mine) { const b = path.basename(f); if (b.endsWith('.meta.json')) { metas.push(JSON.parse(fs.readFileSync(f, 'utf8'))); fs.copyFileSync(f, path.join(shardDir, b)); } else if (b.endsWith('.log')) fs.copyFileSync(f, path.join(shardDir, b)); else outs.push(f); }
    for (const m of metas) if (m.exitCode === null) { m.exitCode = -1; m.unfinished = true; }   // prepared, never finished (job stopped)
    const found = metas.map((m) => m.shard).sort((a, b) => a - b), missing = []; for (let i = 1; i <= s.shards; i++) if (!found.includes(i)) missing.push(i);
    const st = { id: s.id, tool: s.tool, shards: s.shards, shardsFound: found.length, shardsMissing: missing, shardsUnfinished: metas.filter((m) => m.unfinished).map((m) => m.shard).sort((a, b) => a - b), shardsTimedOut: metas.filter((m) => m.timedOut).map((m) => m.shard).sort((a, b) => a - b),
      shardsFailed: metas.filter((m) => m.exitCode !== 0 && !m.timedOut && !m.unfinished).map((m) => ({ shard: m.shard, exitCode: m.exitCode })), exitCodes: metas.map((m) => ({ shard: m.shard, exitCode: m.exitCode, timedOut: m.timedOut, wallSeconds: m.wallSeconds })).sort((a, b) => a.shard - b.shard),
      maxWallSeconds: metas.length ? Math.max(...metas.map((m) => m.wallSeconds || 0)) : null, lines: null, badLines: null };
    if (s.output === 'jsonl') {
      const mg = mergeSet(outs.sort().map((f) => fs.readFileSync(f, 'utf8')), TOOLS[s.tool].key), file = path.join(setDir, s.id + '.jsonl');
      fs.writeFileSync(file, mg.lines.join('\n') + (mg.lines.length ? '\n' : '')); st.lines = mg.lines.length; st.badLines = mg.bad; merged[s.id] = [file];
    } else { merged[s.id] = []; for (const f of outs.sort()) { const t = path.join(setDir, path.basename(f)); fs.copyFileSync(f, t); merged[s.id].push(t); } st.files = merged[s.id].length; }
    summary.sets.push(st);
  }
  summary.complete = summary.sets.every((x) => !x.shardsMissing.length && !x.shardsUnfinished.length && !x.shardsTimedOut.length && !x.shardsFailed.length);
  fs.writeFileSync(path.join(outDir, 'SHARDS.json'), JSON.stringify({ sets: summary.sets }, null, 1) + '\n');
  if (r.report) {
    const rp = r.report, args = ['--out', path.join(outDir, 'BENCH-REPORT.json'), '--md', path.join(outDir, 'BENCH-REPORT.md'), '--shard-status', path.join(outDir, 'SHARDS.json')];
    try { fs.writeFileSync(path.join(outDir, 'EXPECTED.json'), JSON.stringify(o.expectedDoc || expectedOf(r), null, 1) + '\n'); args.push('--expected', path.join(outDir, 'EXPECTED.json')); }
    catch (e) { summary.expectedError = String(e && e.message || e); }   // listed; the report then says its denominator is the rows present
    for (const [k, v] of Object.entries(rp.sets || {})) if (merged[v] && merged[v].length) args.push('--' + k, /^matrix-/.test(k) ? merged[v][0] : merged[v].join(','));
    for (const [k, v] of Object.entries(rp.files || {})) { const f = path.join(repo, v); if (fs.existsSync(f)) args.push('--' + k, f); else summary.reportMissingFiles = (summary.reportMissingFiles || []).concat(v); }
    const st = [].concat(...(rp.stability || []).map((id) => merged[id] || [])); if (st.length) args.push('--stability', st.join(','));
    if (rp.engineB0) args.push('--engine-b0', rp.engineB0);
    const e1 = rp.engineB1 || (summary.engine && summary.engine.version && summary.engine.build ? summary.engine.version + ':' + summary.engine.build : null); if (e1) args.push('--engine-b1', e1);
    if (rp.title) args.push('--title', rp.title);
    const log = []; let code;   // the report runs in this process (no child process)
    try { code = REP.main(args, { out: (t) => log.push(String(t)), err: (t) => log.push('ERR ' + String(t)) }); } catch (e) { code = 2; log.push('ERR ' + (e && e.stack || e)); }
    fs.writeFileSync(path.join(outDir, 'BENCH-REPORT.log'), log.join('\n') + '\n');
    summary.report = { exitCode: code, args: args.map((a) => a.split(outDir).join('<out>').split(repo).join('<repo>')) };
  }
  fs.copyFileSync(o.request, path.join(outDir, path.basename(o.request)));
  fs.writeFileSync(path.join(outDir, 'SUMMARY.json'), JSON.stringify(summary, null, 1) + '\n');
  console.log(JSON.stringify(summary, null, 1));
  return 0;
}

// ------------------------------------------------------------------------------------------------------------------- estimate / tap / pack
/** ESTIMATE of the seconds per shard: per-decision seconds of an earlier run (timing.totalMs or wallMs) in the order of the file, split
 *  round robin as --shard i/n, times factor. Rows without a time count 0 and are listed. */
function estimate(rows, n, factor) {
  const f = Number.isFinite(factor) && factor > 0 ? factor : 1, secs = rows.map((x) => (x.timing && Number.isFinite(x.timing.totalMs) ? x.timing.totalMs / 1000 : Number.isFinite(x.wallMs) ? x.wallMs / 1000 : null));
  const shards = []; for (let i = 1; i <= n; i++) { const idx = shardSplit(rows.length, i, n), s = idx.reduce((a, k) => a + (secs[k] || 0), 0) * f; shards.push({ shard: i, decisions: idx.length, estimatedSeconds: Math.round(s) }); }
  const max = Math.max(...shards.map((s) => s.estimatedSeconds));
  return { estimate: true, label: 'ESTIMATE from an earlier run x factor ' + f + ' (not a measurement)', factor: f, rows: rows.length, rowsWithoutTime: secs.filter((x) => x === null).length, shards, maxEstimatedSeconds: max, underJobLimit: max <= LIMITS.toolMinutesMax * 60 };
}
/** The rows in the order the tool's --shard i/n splits (cov134: the 134-cell subset; d62: the entry list of the 62-decision study with
 *  the given budgets). A planned entry without a row is a row with no time (listed by estimate as rowsWithoutTime). */
function inToolOrder(rows, which, budgets) {
  if (which === 'cov134') { const by = new Map(rows.filter((x) => (x.rowKind || 'route') === 'route').map((x) => [x.id, x])); return require('./solver-coverage-0370m65.cjs').cellsOf().subset.map((id) => by.get(id) || { id }); }
  if (which === 'd62') {
    const D = require('./decisions62-0370m65.cjs'), bs = budgets ? String(budgets).split(',').map(Number) : [100000, 250000, 500000, 1000000, 2000000, 4000000];
    const by = new Map(rows.map((x) => [x.id + '|' + x.study + '|' + x.budget, x]));
    return D.entriesOf(D.loadCells().cells, bs).map((e) => by.get(e.id + '|' + e.study + '|' + e.budget) || { id: e.id });
  }
  throw new Error('--order-of cov134|d62');
}
/** Counts of a TAP file of node --test; required: names that must have PASSED (a skip is not a pass). */
function tapSummary(text, required) {
  const tests = [];
  for (const l of text.split('\n')) {
    const m = /^\s*(not ok|ok) \d+ - (.*?)(\s+#\s+(SKIP|TODO)\b.*)?$/.exec(l); if (!m) continue;
    if (/^\s{4,}/.test(l) && !/^\s*(not ok|ok) \d+ - /.test(l.trim())) continue;
    tests.push({ name: m[2].trim(), status: m[4] === 'SKIP' ? 'SKIPPED' : m[4] === 'TODO' ? 'TODO' : m[1] === 'ok' ? 'PASS' : 'FAIL', indent: l.length - l.trimStart().length });
  }
  const c = { PASS: 0, FAIL: 0, SKIPPED: 0, TODO: 0 }; for (const t of tests) c[t.status]++;
  const req = (required || []).map((name) => { const t = tests.filter((x) => x.name.includes(name)); return { name, found: t.length, status: !t.length ? 'NOT RUN' : t.some((x) => x.status === 'FAIL') ? 'FAIL' : t.every((x) => x.status === 'PASS') ? 'PASS' : 'SKIPPED' }; });
  return { counts: c, tests: tests.length, required: req, ok: c.FAIL === 0 && req.every((x) => x.status === 'PASS') };
}
function parse(argv) { const o = {}; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) o[a.slice(2)] = argv[++i]; } return o; }
async function main(argv) {
  const [cmd, ...rest] = argv, o = parse(rest);
  if (cmd === 'plan') {
    const r = readRequest(o.request), mx = matrix(r);
    const line = 'matrix=' + JSON.stringify(mx) + '\nmaxParallel=' + (r.maxParallel || 20) + '\nround=' + r.round + '\nengineSelect=' + r.engine.select + '\nengineCommit=' + (r.engine.commit || '') + '\nengineRef=' + (r.engine.ref || '') + '\nrealTests=' + (Array.isArray(r.realTests) ? r.realTests.join(' ') : '') + '\n';
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, line);
    console.log(JSON.stringify({ round: r.round, engine: r.engine.select, jobs: mx.include.length, sets: r.sets.map((s) => s.id + ' x' + s.shards + ' (' + s.timeoutMinutes + ' min)') }, null, 1));
    return 0;
  }
  if (cmd === 'engine-info') {
    const r = readRequest(o.request), info = await engineInfo(r, o.mwcli);
    fs.writeFileSync(o.out, JSON.stringify(info, null, 1) + '\n'); console.log(JSON.stringify(info, null, 1));
    return info.problems.length ? 1 : 0;
  }
  if (cmd === 'prepare') { const p = prepare(o); console.log(JSON.stringify({ tool: p.env.BENCH_TOOL, args: p.args, timeoutMinutes: +p.env.BENCH_TIMEOUT_MIN, engine: p.meta.engine.version + ':' + p.meta.engine.build }, null, 1)); return 0; }
  if (cmd === 'finish') { const m = finish(o); console.log(JSON.stringify({ set: m.set, shard: m.shard, exitCode: m.exitCode, timedOut: m.timedOut, wallSeconds: m.wallSeconds })); return 0; }
  if (cmd === 'merge') return merge(o);
  if (cmd === 'expected') { const e = expectedOf(readRequest(o.request)); if (o.out) fs.writeFileSync(o.out, JSON.stringify(e, null, 1) + '\n'); console.log(JSON.stringify(Object.fromEntries(Object.entries(e.inputs).map(([k, v]) => [k, v.ids.length + ' decisions' + (v.budgets ? ' x ' + v.budgets.length + ' budgets' : '')])))); return 0; }
  if (cmd === 'estimate') {
    let rows = fs.readFileSync(o.b0, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
    if (o['order-of']) rows = inToolOrder(rows, o['order-of'], o.budgets);
    const e = estimate(rows, Number(o.shards), o.factor === undefined ? 1 : Number(o.factor)); e.order = o['order-of'] || 'file order'; console.log(JSON.stringify(e, null, 1)); return 0;
  }
  if (cmd === 'tap-summary') {
    const req = o.request ? readRequest(o.request).requireTests || [] : o.require ? o.require.split('|').filter(Boolean) : [];
    const s = tapSummary(fs.readFileSync(o.tap, 'utf8'), req);
    console.log(JSON.stringify(s, null, 1)); return s.ok ? 0 : 1;
  }
  if (cmd === 'pack-paths') { console.log(PACK_PATHS.join(' ')); return 0; }
  throw new Error('usage: plan | engine-info | prepare | finish | merge | expected | estimate | tap-summary | pack-paths (see the header)');
}

module.exports = Object.freeze({ TOOL, FORMAT, VERSION, TOOLS, PACK_PATHS, LIMITS, REPORT_INPUTS, validateRequest, readRequest, matrix, shardSplit, engineInfo, envFor, prepare, finish, merge, estimate, inToolOrder, tapSummary, mergeSet, keyOf, plannedOf, expectedOf, main });

if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error('[bench-ci] ' + (e && e.stack || e)); process.exitCode = 2; });
