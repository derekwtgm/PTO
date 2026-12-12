#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: SOLVER PERFORMANCE and RELIABILITY (Priority 6; OFFLINE replay analysis only).
 *
 *   node tools/solver-perf-0370m64.cjs perf   [--report-dir reports/0.37.0-m64] [--examples-dir examples/solver-analysis/performance]
 *        [--service-analyses 200] [--stability-runs 10] [--quick]
 *     needs the EightMax 5.35 program (bundled exe on Windows, EIGHTMAX_M64_MWCLI elsewhere). Measures, on THIS machine: solver identity
 *     (SHA-256 + --build-id), --cuda-info, training time per deal budget on the first-integration spot (threads 1 and 2; the default
 *     'shared' action stream and the 'deal' stream with 8-deal batches; default and light menus), threads requested and USED (from
 *     mwcli's own output), node and EV query time, chart load and lookup time, peak RSS of mwcli (its own processPeakRssMiB) and of the
 *     analysis service process (sampled), service memory growth over repeated analyses (least squares), and repeated-calculation
 *     stability (identical spec / state / node / EV hashes). Writes performance.json and performance.md.
 *   node tools/solver-perf-0370m64.cjs faults [--report-dir reports/0.37.0-m64]
 *     the fault matrix through the analyzer AND the service (fake CLI faults, missing / modified program, wrong build id, missing /
 *     modified chart file, invalid hand records, corrupted solver output; with the real program also timeout and cancel). For every
 *     fault: the error code shown, no recommendation, the service answers the next request, no work file left in the application
 *     folder, no process left. Writes faults.json and faults.md. Exit 1 when a case does not hold.
 *   node tools/solver-perf-0370m64.cjs all [--report-dir D]   |   --out D   (the Milestone 6.4 test runner, option W)
 *     faults, then perf, into one folder; prints a RESULT line; exit 0 only when every fault case held, the measurements ran and the
 *     repeated calculation was identical. --machine-note T describes the machine in the reports (e.g. that it was shared).
 * Every mwcli run: threads <= 2, memory argument <= 2048 MiB, a time limit, states in a temp dir outside the application folder that is
 * deleted afterwards. This tool starts no process itself: every program start goes through analysis/mwcli-bridge.cjs.
 * Exports: machineInfo, stats, leastSquares, FAULT_CASES, runFaultCase, runFaultMatrix, renderFaultsMarkdown, runPerf, renderPerfMarkdown,
 *          PC_RECORDS, scanProcesses, appSnapshot, appArtefacts, realLinuxProgram, realProgram, hidePaths, chartRoot, main. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto'), http = require('node:http');
const ROOT = path.join(__dirname, '..');
const RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js'), T = require('../src/solver-translate-535.js'), R = require('../src/solver-analysis-result.js');
const MB = require('../analysis/mwcli-bridge.cjs'), SI = require('../analysis/solver-identity.cjs'), CS = require('../analysis/chart-source.cjs');
const A = require('../analysis/analyzer.cjs'), S = require('../analysis/service.cjs');

const TOOL = 'tools/solver-perf-0370m64.cjs';
const HANDS = path.join(ROOT, 'examples', 'solver-analysis', 'hands'), FI = path.join(ROOT, 'examples', 'solver-analysis', 'first-integration');
const FAKE = path.join(ROOT, 'tests', 'fixtures', 'm64-fake-mwcli.cjs');
const firstLine = (f) => fs.readFileSync(path.join(HANDS, f), 'utf8').split('\n').filter(Boolean)[0];
const REC25 = firstLine('first-integration-bb-vs-co-open-2.5.jsonl'), REC20 = firstLine('first-integration-bb-vs-co-open-2.0.jsonl');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const nowMs = () => Number(process.hrtime.bigint()) / 1e6;
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null), r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null), r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MiB = 1048576;

// ------------------------------------------------------------------------------------------------------------------- helpers
function stats(xs) {
  const a = xs.filter(Number.isFinite).slice().sort((x, y) => x - y), n = a.length;
  if (!n) return { n: 0 };
  const q = (p) => a[Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1))];
  return { n, median: r2(n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2), min: r2(a[0]), max: r2(a[n - 1]), mean: r2(a.reduce((s, x) => s + x, 0) / n), p95: r2(q(0.95)) };
}
/** Ordinary least squares y = a + b x. */
function leastSquares(xs, ys) {
  const n = xs.length; if (n < 2) return { n, slope: null, intercept: null, r2: null };
  const mx = xs.reduce((s, x) => s + x, 0) / n, my = ys.reduce((s, y) => s + y, 0) / n;
  let sxx = 0, sxy = 0, syy = 0; for (let i = 0; i < n; i++) { sxx += (xs[i] - mx) ** 2; sxy += (xs[i] - mx) * (ys[i] - my); syy += (ys[i] - my) ** 2; }
  const b = sxx ? sxy / sxx : 0; return { n, slope: b, intercept: my - b * mx, r2: sxx && syy ? (sxy * sxy) / (sxx * syy) : null };
}
/** The machine. note: a free description (--machine-note), e.g. that the machine was shared while measuring. */
function machineInfo(note) {
  let cpuModel = null, memAvail = null;
  try { const m = /model name\s*:\s*(.+)/.exec(fs.readFileSync('/proc/cpuinfo', 'utf8')); cpuModel = m ? m[1].trim() : null; } catch (e) { /* not Linux */ }
  try { const m = /MemAvailable:\s*(\d+) kB/.exec(fs.readFileSync('/proc/meminfo', 'utf8')); memAvail = m ? Math.round(Number(m[1]) / 1024) : null; } catch (e) { /* not Linux */ }
  return { description: note || ('this ' + (process.platform === 'win32' ? 'Windows PC' : process.platform + ' machine')), cpuModel: cpuModel || (os.cpus()[0] && os.cpus()[0].model) || 'unknown',
    logicalCpus: os.cpus().length, ramMiB: Math.round(os.totalmem() / MiB), memAvailableMiBAtStart: memAvail, platform: process.platform, release: os.release(), arch: process.arch, node: process.version, loadAverageAtStart: os.loadavg().map(r2) };
}
/** Processes whose command line contains `needle` (Linux /proc). [] elsewhere. */
function scanProcesses(needle) {
  const out = [];
  let ents = []; try { ents = fs.readdirSync('/proc'); } catch (e) { return out; }
  for (const e of ents) {
    if (!/^\d+$/.test(e) || Number(e) === process.pid) continue;
    let cmd = ''; try { cmd = fs.readFileSync('/proc/' + e + '/cmdline', 'utf8').replace(/\0/g, ' '); } catch (er) { continue; }
    if (cmd.includes(needle)) out.push({ pid: Number(e), cmd: cmd.slice(0, 200) });
  }
  return out;
}
// the names a work artefact of the bridge / analyzer can have (job dirs, states, the work base, the state cache, the tools' own folders)
const isArtefactName = (n) => /^job-\d+-/.test(n) || /\.state$/.test(n) || n === 'EightMax-Workbench-Analysis' || n === 'state-cache' || /^m64-(fault|perf|coverage)-/.test(n);
/** Every entry of the application folder with an artefact name: relative path -> "mtime size". The release itself holds such files
 *  (examples/engine-fixtures/.../*.state of Milestone 6.3), so a case compares the folder after the case with this list taken before it. */
function appSnapshot(root) {
  const snap = new Map();
  const walk = (d, depth) => {
    let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      if (/^(\.git|node_modules|test-results)$/.test(e.name)) continue;
      const p = path.join(d, e.name);
      if (isArtefactName(e.name)) { let st = null; try { st = fs.statSync(p); } catch (er) { /* gone */ } if (st) snap.set(path.relative(root, p), st.mtimeMs + ' ' + st.size); }
      if (e.isDirectory() && depth < 12) walk(p, depth + 1);
    }
  };
  walk(root, 0);
  return snap;
}
/** Work artefacts of the bridge / analyzer inside the application folder: with `before` (an appSnapshot taken before the case), every
 *  artefact-named entry that is new or changed since; without it, every one changed since t0. The comparison with `before` does not depend
 *  on the clock: the file times of an extracted release are the ZIP's, and those can be later than the start of a test. */
function appArtefacts(root, t0, before) {
  const now = appSnapshot(root), found = [];
  for (const [p, v] of now) {
    if (before instanceof Map) { if (before.get(p) !== v) found.push(p); }
    else if (Number(v.split(' ')[0]) >= t0 - 1000) found.push(p);
  }
  return found;
}
const workLeft = (wb) => { try { return fs.readdirSync(wb).filter((f) => f !== 'state-cache'); } catch (e) { return []; } };

// ------------------------------------------------------------------------------------------------------------------- HTTP client (service)
function request(port, method, p, body, token) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const headers = Object.assign({ Host: '127.0.0.1:' + port }, data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}, token ? { 'X-EightMax-Analysis': token } : {});
    const rq = http.request({ host: '127.0.0.1', port, method, path: p, headers, setHost: false }, (res) => {
      const ch = []; res.on('data', (c) => ch.push(c));
      res.on('end', () => { const b = Buffer.concat(ch).toString('utf8'); let json = null; try { json = JSON.parse(b); } catch (e) { /* not JSON */ } resolve({ status: res.statusCode, json }); });
    });
    rq.on('error', reject); if (data) rq.write(data); rq.end();
  });
}
/** Every /api/analysis/* request (GET included) carries the token; only GET /api/analysis/ping is open. */
async function waitJob(port, id, ms, token) {
  const until = Date.now() + (ms || 120000);
  for (;;) { const r = await request(port, 'GET', '/api/analysis/jobs/' + id, undefined, token); if (!r.json || r.json.state !== 'running' || Date.now() > until) return r; await sleep(40); }
}

// ------------------------------------------------------------------------------------------------------------------- fault matrix
/** A wrapper around the fake CLI: the mode per verb (build id, train, node, ev). */
function fakeWrapper(dir, name, modes, extra) {
  const f = path.join(dir, name + '.cjs');
  fs.writeFileSync(f, "'use strict';\n// 0.37.0 M6.4 fault test wrapper (" + name + ')\nconst a = process.argv.slice(2), M = ' + JSON.stringify(modes) + ';\n'
    + "const v = a[0] === '--build-id' ? 'buildId' : a[0] === '--node' ? 'node' : a[0] === '--ev' ? 'ev' : a[0] === '--cuda-info' ? 'cudaInfo' : a[0] === '--state-info' ? 'stateInfo' : 'train';\n"
    + (extra || '') + "process.env.M64_FAKE_MODE = M[v] || 'ok-canned';\nrequire(" + JSON.stringify(FAKE) + ');\n');
  return { program: f, runner: process.execPath, expectedSha256: sha256(fs.readFileSync(f)), env: {} };
}
function variant(f) { const r = JSON.parse(REC20); f(r); return JSON.stringify(r); }
const NATIVE = (extra) => Object.assign({ source: 'native', limits: { deals: 1000, timeoutMs: 60000 } }, extra || {});
const PRE = { source: 'precomputed' };

/** The fault cases. expect = the error code shown (RegExp source). setup(ctx) -> {cfg (analyzer config), record, k, request, cancelAfterMs, real}. */
const FAULT_CASES = Object.freeze([
  { id: 'solver-crash', group: 'solver process', what: 'mwcli dies by a signal (SIGSEGV) during training', expect: '^solver-crashed$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'crash', { buildId: 'ok-canned', train: 'crash-signal' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'solver-crash-node', group: 'solver process', what: 'mwcli dies by a signal during the node query', expect: '^solver-crashed$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'crash-node', { buildId: 'ok-canned', train: 'ok-canned', node: 'crash-signal' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'solver-timeout', group: 'solver process', what: 'mwcli hangs in training (ignores SIGTERM); the analysis time limit is 3 s', expect: 'timeout', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'hang', { buildId: 'ok-canned', train: 'hang' }) }, record: REC25, k: 7, request: NATIVE({ limits: { deals: 1000, timeoutMs: 3000 } }) }) },
  { id: 'solver-cancel', group: 'solver process', what: 'mwcli hangs in training; the analysis is cancelled after 700 ms (service: POST jobs/<id>/cancel)', expect: '^analysis-cancelled$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'hang-cancel', { buildId: 'ok-canned', train: 'hang' }) }, record: REC25, k: 7, request: NATIVE({ limits: { deals: 1000, timeoutMs: 600000 } }), cancelAfterMs: 700 }) },
  { id: 'program-missing', group: 'solver program', what: 'EIGHTMAX_M64_MWCLI names a file that does not exist', expect: '^solver-not-available$', setup: (c) => ({ cfg: { env: { EIGHTMAX_M64_MWCLI: path.join(c.dir, 'no-such-dir', 'mwcli') }, platform: 'linux' }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'program-relative', group: 'solver program', what: 'EIGHTMAX_M64_MWCLI is a relative path (PATH is never searched)', expect: '^solver-not-available$', setup: () => ({ cfg: { env: { EIGHTMAX_M64_MWCLI: 'mwcli' }, platform: 'linux' }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'program-modified', group: 'solver program', what: 'the program file has another SHA-256 than the pinned 5.35 build (it would write a marker file if it were started)', expect: '^solver-sha256-mismatch$',
    setup: (c) => { const f = path.join(c.dir, 'mwcli'), marker = path.join(c.dir, 'STARTED'); fs.writeFileSync(f, '#!/usr/bin/env node\n// a modified program\nrequire("fs").writeFileSync(' + JSON.stringify(marker) + ', "started");\n'); fs.chmodSync(f, 0o755); return { cfg: { env: { EIGHTMAX_M64_MWCLI: f }, platform: 'linux' }, record: REC25, k: 7, request: NATIVE(), marker }; } },
  { id: 'program-modified-real-copy', group: 'solver program', real: true, what: 'a copy of the real Linux mwcli with one byte changed', expect: '^solver-sha256-mismatch$',
    setup: (c) => { const f = path.join(c.dir, 'mwcli'); const b = fs.readFileSync(c.realProgram); b[b.length - 1] ^= 0xff; fs.writeFileSync(f, b); fs.chmodSync(f, 0o755); return { cfg: { env: { EIGHTMAX_M64_MWCLI: f }, platform: 'linux' }, record: REC25, k: 7, request: NATIVE() }; } },
  { id: 'wrong-build-id', group: 'solver program', what: '--build-id prints the 5.1 build 7d08acc7eb4577ee', expect: 'build', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'wrong-build', { buildId: 'wrong-build' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'chart-file-missing', group: 'chart files', what: 'lib_deeplib.js is missing from a copy of the application folder', expect: '^chart-file-missing$', chart: true, setup: (c) => ({ cfg: { root: chartRoot(c.dir, 'missing') }, record: REC20, k: 7, request: PRE }) },
  { id: 'chart-file-modified', group: 'chart files', what: 'one byte of lib_deeplib.js is changed in a copy of the application folder', expect: '^chart-file-hash-mismatch$', chart: true, setup: (c) => ({ cfg: { root: chartRoot(c.dir, 'modified') }, record: REC20, k: 7, request: PRE }) },
  { id: 'chart-identity-modified', group: 'chart files', what: 'IDENTITY.json pins another SHA-256 for lib_deeplib.js', expect: '^chart-identity-mismatch$', chart: true, setup: (c) => ({ cfg: { root: chartRoot(c.dir, 'identity') }, record: REC20, k: 7, request: PRE }) },
  { id: 'record-corrupt-jsonl', group: 'hand records', what: 'a truncated JSON line', expect: '^invalid-record$', setup: () => ({ cfg: {}, record: REC20.slice(0, 200), k: 7, request: PRE }) },
  { id: 'record-two-lines', group: 'hand records', what: 'two records where one is expected', expect: '^invalid-record$', setup: () => ({ cfg: {}, record: REC20 + '\n' + REC20, k: 7, request: PRE }) },
  { id: 'record-inconsistent-amount', group: 'hand records', what: 'a raise TO amount that does not fit its added chips', expect: '^invalid-record$', setup: () => ({ cfg: {}, record: variant((r) => { const a = r.actions.find((x) => x.type === 'raise'); a.to += 30; }), k: 7, request: PRE }) },
  { id: 'record-inconsistent-stack', group: 'hand records', what: 'ante + blind + stack after posts differs from the start stack', expect: '^invalid-record$', setup: () => ({ cfg: {}, record: variant((r) => { r.players[2].stackAfterPosts += 55; }), k: 7, request: PRE }) },
  { id: 'record-inconsistent-pot', group: 'hand records', what: 'the recorded pot before the hero decision differs from the rules engine (cross-check)', expect: '^invalid-decision-point$', setup: () => ({ cfg: {}, record: variant((r) => { r.actions[7].before.pot += 5; }), k: 7, request: PRE }) },
  { id: 'record-duplicate-cards', group: 'hand records', what: 'two players hold the same hole cards', expect: '^invalid-record$', setup: () => ({ cfg: {}, record: variant((r) => { r.players[1].holeCards = r.players[2].holeCards.slice(); }), k: 7, request: PRE }) },
  { id: 'record-board-duplicates-hole-card', group: 'hand records', what: 'a board card equals a hole card', expect: '^invalid-record$', setup: () => ({ cfg: {}, record: variant((r) => { r.board[0] = r.players[2].holeCards[0]; }), k: 7, request: PRE }) },
  { id: 'record-action-order-swapped', group: 'hand records', what: 'two actions swapped (out of turn)', expect: '^invalid-record$', setup: () => ({ cfg: {}, record: variant((r) => { const t = r.actions[3]; r.actions[3] = r.actions[4]; r.actions[4] = t; }), k: 7, request: PRE }) },
  { id: 'record-wrong-first-actor', group: 'hand records', what: 'the first action is by a seat that is not first to act', expect: '^invalid-record$', setup: () => ({ cfg: {}, record: variant((r) => { r.actions[0].seat = (r.actions[0].seat + 2) % 8; }), k: 7, request: PRE }) },
  { id: 'record-check-facing-bet', group: 'hand records', what: 'a check where the player faces a bet', expect: '^invalid-record$', setup: () => ({ cfg: {}, record: variant((r) => { r.actions[7].type = 'check'; }), k: 7, request: PRE }) },
  { id: 'record-action-index', group: 'hand records', what: 'an action index past the end of the hand', expect: '^invalid-decision-point$', setup: () => ({ cfg: {}, record: REC20, k: 99, request: PRE }) },
  { id: 'output-exit-1', group: 'solver output', what: 'mwcli refuses (exit 1) in training', expect: '^solver-refused$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'exit1', { buildId: 'ok-canned', train: 'exit-1' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-exit-2', group: 'solver output', what: 'mwcli usage error (exit 2)', expect: '^solver-usage-error$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'exit2', { buildId: 'ok-canned', train: 'exit-2' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-exit-3', group: 'solver output', what: 'checkpoint unreadable (exit 3) at the node query', expect: '^solver-checkpoint-unreadable$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'exit3', { buildId: 'ok-canned', train: 'ok-canned', node: 'exit-3' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-exit-4', group: 'solver output', what: 'save failed (exit 4) in training', expect: '^solver-save-failed$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'exit4', { buildId: 'ok-canned', train: 'exit-4' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-corrupt-json-train', group: 'solver output', what: 'training prints corrupt JSON', expect: '^solver-output-corrupt$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'corrupt-train', { buildId: 'ok-canned', train: 'corrupt-json' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-corrupt-json-node', group: 'solver output', what: 'the node query prints corrupt JSON', expect: '^solver-output-corrupt$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'corrupt-node', { buildId: 'ok-canned', train: 'ok-canned', node: 'corrupt-json' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-truncated-json-node', group: 'solver output', what: 'the node query output is cut off', expect: '^solver-output-corrupt$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'trunc-node', { buildId: 'ok-canned', train: 'ok-canned', node: 'truncated-json' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-wrong-schema-node', group: 'solver output', what: 'the node query prints JSON of the wrong shape', expect: '^solver-output-corrupt$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'schema-node', { buildId: 'ok-canned', train: 'ok-canned', node: 'wrong-schema' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-nan-raw', group: 'solver output', what: 'the node strategy holds a raw nan (not JSON)', expect: '^solver-output-corrupt$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'nan-raw', { buildId: 'ok-canned', train: 'ok-canned', node: 'nan-frequencies' }, "process.env.M64_FAKE_NAN_STYLE = 'raw';\n") }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-nan-null', group: 'solver output', what: 'the node strategy holds null frequencies', expect: '^solver-output-corrupt$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'nan-null', { buildId: 'ok-canned', train: 'ok-canned', node: 'nan-frequencies' }, "process.env.M64_FAKE_NAN_STYLE = 'null';\n") }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-frequencies-sum', group: 'solver output', what: 'the node strategy frequencies sum to 1.4', expect: '^solver-output-corrupt$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'nan-sum', { buildId: 'ok-canned', train: 'ok-canned', node: 'nan-frequencies' }, "process.env.M64_FAKE_NAN_STYLE = 'sum';\n") }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-too-large', group: 'solver output', what: 'the node query prints 40 MiB (the cap is 32 MiB)', expect: '^solver-output-too-large$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'huge-node', { buildId: 'ok-canned', train: 'ok-canned', node: 'huge-output' }, "process.env.M64_FAKE_HUGE_BYTES = '41943040';\n") }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-other-study', group: 'solver output', what: 'valid mwcli output of another study (the AKQ river node)', expect: '^node-mismatch$', setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'canned', { buildId: 'ok-canned', train: 'ok-canned', node: 'ok-canned', ev: 'ok-canned' }) }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'output-crafted-by-test-program', group: 'solver output', what: 'the real recorded node and EV output of this decision, replayed by a program whose identity is not verified', expect: '^result-invalid$',
    setup: (c) => ({ cfg: { testProgram: fakeWrapper(c.dir, 'crafted', { buildId: 'ok-canned', train: 'ok-canned' },
      "if (v === 'node' || v === 'ev') { process.stdout.write(require('fs').readFileSync(v === 'node' ? " + JSON.stringify(path.join(FI, 'expected-node-output.json')) + ' : ' + JSON.stringify(path.join(FI, 'expected-ev-output.json')) + ')); return; }\n') }, record: REC25, k: 7, request: NATIVE() }) },
  { id: 'real-timeout', group: 'solver process', real: true, what: 'the real mwcli training 2,000,000 deals (the service maximum) with an analysis time limit of 4 s', expect: 'timeout', setup: () => ({ cfg: {}, record: REC25, k: 7, request: NATIVE({ limits: { deals: 2000000, threads: 2, memMiB: 1024, timeoutMs: 4000 } }) }) },
  { id: 'real-cancel', group: 'solver process', real: true, what: 'the real mwcli training 2,000,000 deals (the service maximum), cancelled after 1.5 s (service: POST cancel)', expect: '^analysis-cancelled$', setup: () => ({ cfg: {}, record: REC25, k: 7, request: NATIVE({ limits: { deals: 2000000, threads: 2, memMiB: 1024, timeoutMs: 600000 } }), cancelAfterMs: 1500 }) },
]);

/** A copy of the chart part of the application folder (solvers/eightmax-5.35: IDENTITY.json, web/*), damaged as asked. */
function chartRoot(dir, how) {
  const root = path.join(dir, 'app'), src = path.join(ROOT, 'solvers', 'eightmax-5.35'), dst = path.join(root, 'solvers', 'eightmax-5.35');
  fs.mkdirSync(path.join(dst, 'web'), { recursive: true });
  fs.copyFileSync(path.join(src, 'IDENTITY.json'), path.join(dst, 'IDENTITY.json'));
  for (const f of fs.readdirSync(path.join(src, 'web'))) fs.copyFileSync(path.join(src, 'web', f), path.join(dst, 'web', f));
  const lib = path.join(dst, 'web', 'lib_deeplib.js');
  if (how === 'missing') fs.rmSync(lib);
  if (how === 'modified') { const b = fs.readFileSync(lib); b[1000] = b[1000] === 0x41 ? 0x42 : 0x41; fs.writeFileSync(lib, b); }
  if (how === 'identity') { const p = path.join(dst, 'IDENTITY.json'), t = fs.readFileSync(p, 'utf8'), h = CS.PINNED_FILES['lib_deeplib.js'].sha256; fs.writeFileSync(p, t.split(h).join(h.slice(0, 63) + (h[63] === '0' ? '1' : '0'))); }
  return root;
}
function listTree(d) { const out = []; const w = (x, rel) => { for (const e of fs.readdirSync(x, { withFileTypes: true })) { const p = path.join(x, e.name), r = rel ? rel + '/' + e.name : e.name; if (e.isDirectory()) w(p, r); else out.push(r + ':' + fs.statSync(p).size + ':' + sha256(fs.readFileSync(p)).slice(0, 16)); } }; try { w(d, ''); } catch (e) { /* gone */ } return out.sort(); }

const noRecommendation = (r) => !!r && Array.isArray(r.actions) && r.actions.length === 0 && r.source && r.source.kind === 'none' && R.summary(r).mostFrequent === null && r.gtoClaim === false && r.accuracyVerified === false;

/** Runs one fault case through the analyzer and the service. Never throws. */
async function runFaultCase(fc, opts) {
  // o.artefactRoot: the folder whose work artefacts are checked (the application folder; a test passes a folder of its own)
  const o = opts || {}, t0 = Date.now(), artefactRoot = o.artefactRoot || ROOT, artefactsBefore = appSnapshot(artefactRoot), out = { id: fc.id, group: fc.group, what: fc.what, expect: fc.expect, analyzer: null, service: null, ok: false };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-fault-' + fc.id + '-'));
  try {
    if (fc.real && !o.realProgram) { out.skipped = 'needs the real EightMax 5.35 mwcli (EIGHTMAX_M64_MWCLI on Linux, the bundled mwcli.exe on Windows)'; out.ok = true; return out; }
    const st = fc.setup({ dir, realProgram: o.realProgram });
    const appRoot = st.cfg.root || ROOT, appBefore = fc.chart ? listTree(appRoot) : null;
    const re = new RegExp(fc.expect);
    const nextExpect = fc.chart ? new RegExp(fc.expect) : /^exact$/;
    for (const layer of ['analyzer', 'service']) {
      const wb = path.join(dir, 'work-' + layer); fs.mkdirSync(wb);
      const cfg = Object.assign({ root: ROOT, workBase: wb, cache: false }, st.cfg.env ? {} : { env: o.env || process.env }, st.cfg);
      const an = A.createAnalyzer(cfg), lt = Date.now(), L = { layer };
      try {
        let res, nextRes, statusOk = null;
        if (layer === 'analyzer') {
          const ac = new AbortController(); let timer = null;
          if (st.cancelAfterMs) timer = setTimeout(() => ac.abort(), st.cancelAfterMs);
          res = await an.analyze(st.record, st.k, Object.assign({}, st.request, { signal: ac.signal }));
          if (timer) clearTimeout(timer);
          nextRes = await an.analyze(REC20, 7, { source: 'precomputed' });
        } else {
          const svc = S.createService({ port: 0, root: appRoot, startHtml: path.join(ROOT, 'START.html'), analyzer: an });
          const s0 = await svc.start();
          if (!s0.ok) throw new Error('service did not start: ' + s0.code);
          try {
            const p = await request(s0.port, 'POST', '/api/analysis/analyze', { record: st.record, actionIndex: st.k, request: st.request }, s0.token);
            L.httpStatus = p.status;
            if (p.status !== 202) { res = null; L.httpCode = p.json && p.json.code; }
            else {
              if (st.cancelAfterMs) { await sleep(st.cancelAfterMs); const c = await request(s0.port, 'POST', '/api/analysis/jobs/' + p.json.jobId + '/cancel', {}, s0.token); L.cancelStatus = c.status; }
              const j = await waitJob(s0.port, p.json.jobId, 120000, s0.token); res = j.json.result; L.jobState = j.json.state; L.jobStatus = j.json.status;
            }
            const sv = await request(s0.port, 'GET', '/api/analysis/status', undefined, s0.token); statusOk = sv.status === 200 && sv.json && sv.json.busy === false;
            L.connection = sv.json && sv.json.solver ? sv.json.solver.connection : null;
            const p2 = await request(s0.port, 'POST', '/api/analysis/analyze', { record: REC20, actionIndex: 7, request: { source: 'precomputed' } }, s0.token);
            nextRes = p2.status === 202 ? (await waitJob(s0.port, p2.json.jobId, 60000, s0.token)).json.result : null;
          } finally { await svc.stop(); }
        }
        L.code = res && res.errors && res.errors[0] ? res.errors[0].code : null;
        L.codes = res && res.errors ? res.errors.map((e) => e.code) : [];
        L.message = res && res.errors && res.errors[0] ? String(res.errors[0].message).slice(0, 220) : null;
        L.status = res && res.coverage ? res.coverage.status : null;
        L.resultValid = res ? R.validate(res).ok : false;
        L.noRecommendation = noRecommendation(res);
        L.codeMatches = !!(L.code && re.test(L.code));
        L.next = nextRes ? (nextRes.coverage.status === 'exact' ? 'exact' : (nextRes.errors[0] || {}).code || nextRes.coverage.status) : 'no answer';
        L.nextOk = nextExpect.test(L.next);
        if (layer === 'service') L.statusOk = statusOk;
      } catch (e) { L.exception = String(e && e.stack || e).slice(0, 400); } finally { an.close(); }
      L.ms = Date.now() - lt;
      // leftovers: work dirs, files in the application folder, processes of this case, a started modified program
      for (let i = 0; i < 20 && scanProcesses(dir).length; i++) await sleep(100);
      L.processesLeft = scanProcesses(dir).map((x) => x.pid);
      L.workLeft = workLeft(wb);
      L.appArtefacts = appArtefacts(artefactRoot, t0, artefactsBefore);
      if (fc.chart) L.appFolderUnchanged = JSON.stringify(listTree(appRoot)) === JSON.stringify(appBefore);
      if (st.marker) L.programStarted = fs.existsSync(st.marker);
      L.ok = !L.exception && L.codeMatches && L.noRecommendation && L.resultValid && L.nextOk && L.processesLeft.length === 0 && L.workLeft.length === 0 && L.appArtefacts.length === 0
        && (layer !== 'service' || L.statusOk === true) && (L.appFolderUnchanged !== false) && (L.programStarted !== true);
      out[layer] = L;
    }
    out.ok = out.analyzer.ok && out.service.ok;
  } catch (e) { out.exception = String(e && e.stack || e).slice(0, 400); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); out.ms = Date.now() - t0; }
  return out;
}

async function runFaultMatrix(opts) {
  const o = opts || {}, t0 = Date.now(), cases = [];
  const real = o.realProgram === undefined ? realProgram() : o.realProgram, processCheck = fs.existsSync('/proc');
  for (const fc of FAULT_CASES) { const r = await runFaultCase(fc, { realProgram: real }); cases.push(r); if (o.log) o.log(fc.id + ' ' + (r.skipped ? 'skipped' : r.ok ? 'ok' : 'FAILED') + ' ' + (r.analyzer ? r.analyzer.code : '') + ' / ' + (r.service ? r.service.code : '')); }
  return { tool: TOOL, realProgram: !!real, processCheck: processCheck ? 'the command lines of all processes under /proc' : 'not available on this platform (no /proc): processes left were NOT checked', cases, ran: cases.filter((c) => !c.skipped).length, skipped: cases.filter((c) => c.skipped).length, failed: cases.filter((c) => !c.ok).map((c) => c.id), ms: Date.now() - t0 };
}
function realLinuxProgram() {
  const p = process.env.EIGHTMAX_M64_MWCLI;
  if (!p || !path.isAbsolute(p) || !fs.existsSync(p)) return null;
  return sha256(fs.readFileSync(p)) === SI.PINNED.linuxMwcli.sha256 ? p : null;
}
/** The real pinned EightMax 5.35 program on this machine: the Linux build named by EIGHTMAX_M64_MWCLI, or on Windows the bundled
 *  solvers/eightmax-5.35/mwcli.exe when its SHA-256 is the pinned one. null when there is none (the real cases then skip). */
function realProgram() {
  if (process.platform === 'win32') {
    const p = path.join(ROOT, SI.PINNED.folder, 'mwcli.exe');
    return fs.existsSync(p) && sha256(fs.readFileSync(p)) === SI.PINNED.windowsMwcli.sha256 ? p : null;
  }
  return realLinuxProgram();
}

/** Machine paths out of a message: the temp folder and the application folder become placeholders. */
function hidePaths(t) {
  let x = String(t);
  // the longest path first: an application folder inside the temporary folder (a ZIP opened from Explorer runs there) is <app>, not <temp>/...
  const pairs = [[process.env.EIGHTMAX_M64_MWCLI, '<EIGHTMAX_M64_MWCLI>'], [os.tmpdir(), '<temp>'], [ROOT, '<app>'], [os.homedir(), '<home>']].filter(([p]) => p && p.length > 1);
  for (const [p, n] of pairs.sort((a, b) => b[0].length - a[0].length)) x = x.split(p).join(n);
  return x.replace(/\/tmp\/[^\s"']+/g, '<temp>').replace(/\/home\/[^/\s"']+/g, '<home>').replace(/[A-Za-z]:\\Users\\[^\\\s"']+/g, '<home>');
}
/** JSON for a report: every machine path replaced (hidePaths). */
const reportJson = (v) => JSON.stringify(v, (k, x) => (typeof x === 'string' ? hidePaths(x) : x), 1) + '\n';
function renderFaultsMarkdown(fm, machine) {
  const out = ['# Fault matrix - EightMax Test Workbench 0.37.0 Milestone 6.4 solver analysis (OFFLINE replay only)', ''];
  out.push('Generated by `' + TOOL + ' faults` on ' + machine.cpuModel + ' (' + machine.logicalCpus + ' logical CPUs, ' + machine.platform + ', Node ' + machine.node + '). Real EightMax 5.35 program present (' + (machine.platform === 'win32' ? 'the bundled mwcli.exe' : 'the Linux mwcli named by EIGHTMAX_M64_MWCLI') + '): ' + (fm.realProgram ? 'yes (cases marked real ran with it)' : 'no (cases marked real were not run)') + '. Processes left: ' + (fm.processCheck || 'the command lines of all processes under /proc') + '.');
  out.push('The same cases run in `tests/solver-faults-0370m64.test.cjs`. Each case goes through the analyzer (analysis/analyzer.cjs) and through the local analysis service (analysis/service.cjs, HTTP on 127.0.0.1, a free port).', '');
  out.push('Checked for every case and both paths: the error code shown (the result\'s first error), no recommendation (source none, no actions, gtoClaim false), the result passes its format check, the next request is answered (analyzer: a chart analysis; service: GET status 200 and a new chart job), no work folder left, no work artefact (job dir, state, work base) in the application folder, no process of the case left running; chart cases also check that the application folder copy is unchanged, the modified-program case that the program was never started.', '');
  out.push('Result: ' + fm.ran + ' cases ran, ' + fm.skipped + ' skipped, ' + (fm.failed.length ? 'FAILED: ' + fm.failed.join(', ') : 'all held') + ' (' + (fm.ms / 1000).toFixed(1) + ' s).', '');
  out.push('| case | group | fault | expected code | analyzer: code shown | service: code shown | no recommendation | next request answered | processes left | work / app files left | verdict |', '|---|---|---|---|---|---|---|---|---|---|---|');
  for (const c of fm.cases) {
    const fc = FAULT_CASES.find((x) => x.id === c.id);
    if (c.skipped) { out.push('| `' + c.id + '` | ' + c.group + ' | ' + fc.what + ' | `' + fc.expect + '` | not run | not run | | | | | skipped: ' + c.skipped + ' |'); continue; }
    const a = c.analyzer || {}, s = c.service || {};
    out.push('| `' + c.id + '` | ' + c.group + ' | ' + fc.what + ' | `' + fc.expect + '` | `' + a.code + '` (' + a.status + ') | `' + s.code + '` (' + s.status + (s.jobState ? ', job ' + s.jobState : '') + ') | ' + (a.noRecommendation && s.noRecommendation ? 'yes' : 'NO') + ' | ' + a.next + ' / ' + s.next + (s.statusOk ? ', status 200' : '') + ' | ' + (/NOT checked/.test(String(fm.processCheck)) ? 'not checked' : ((a.processesLeft || []).length + (s.processesLeft || []).length)) + ' | ' + ((a.workLeft || []).length + (s.workLeft || []).length) + ' / ' + ((a.appArtefacts || []).length + (s.appArtefacts || []).length) + ' | ' + (c.ok ? 'held' : 'FAILED' + (c.exception ? ' ' + c.exception : '')) + ' |');
  }
  out.push('', 'Messages shown with the codes (analyzer path):', '');
  for (const c of fm.cases.filter((x) => !x.skipped)) out.push('- `' + c.id + '`: ' + (c.analyzer && c.analyzer.message ? hidePaths(c.analyzer.message) : '-'));
  out.push('', machine.platform === 'win32' ? 'Ran on Windows: the bundled mwcli.exe and the Windows process handling of the bridge.' : 'Not run here: the Windows-only paths (taskkill of a process tree, the bundled mwcli.exe, Defender); they need the Windows PC or CI.', '');
  return out.join('\n') + '\n';
}

// ------------------------------------------------------------------------------------------------------------------- performance
/** The solver's own earlier PC records (notes F section 5; NOT measured in Milestone 6.4). */
const PC_RECORDS = Object.freeze({
  label: 'EightMax solver\'s own earlier PC records (pie repository; NOT measured in Milestone 6.4; EightMax 5.35 itself was never run on the PC)',
  machine: 'Windows 11 Home, 13th Gen Intel Core i7-13700F, 24 logical processors, 15.8 GiB, NVIDIA RTX 4060 Ti 8 GB',
  note: '5.35 changed no engine source: its mwcli is compiled from the 5.34 source, so the 5.34 PC figures are the closest proxy (notes F 5.1).',
  trainingDealsPerSecond: [
    { study: 'btn25-open', threads: '1', b527: 193327, b534: 195502 }, { study: 'btn25-open', threads: 'batched (64 deals per update)', b527: 453707, b534: 442652 },
    { study: 'icm8-bb-call', threads: '1', b527: 659721, b534: 666510 }, { study: 'icm8-bb-call', threads: '24 offered (12 / 6 chosen)', b527: 1309612, b534: 1118788 },
    { study: 'flop3-kings', threads: '1', b527: 197552, b534: 201401 }, { study: 'flop3-kings', threads: 'batched', b527: 689745, b534: 482300 },
    { study: 'flop6-jack', threads: '1', b527: 87747, b534: 90743 }, { study: 'flop6-jack', threads: 'batched', b527: 354469, b534: 289067 },
    { study: 'known-akq-river', threads: '1', b527: 4790000, b534: 4750000 },
  ],
  threadScalingSecondsPerUpdate: { b527: { 1: 0.048, 2: 0.033, 4: 0.024, 8: 0.020, 24: 0.034 }, b534: { 1: 0.049, 2: 0.034, 4: 0.036, 8: 0.036, 24: 0.390, note: 'under a 12-processor limit' } },
  memory: { automaticBudgetMiB: 11357, controlStudyPeakMiB: { b527: 343.9, b534: 342.6 }, budget48MiBPeak: { b527: 62.7, b534: 62.5 } },
  gpu: 'CUDA device NVIDIA GeForce RTX 4060 Ti (8188 MiB): training on CPU in every processing mode on the validation jobs (Automatic chose CPU without opening CUDA); the GPU helped only equity enumeration (notes F 5.4).',
  validationRuns: [{ build: '5.34 93c7fae24fb09741', seconds: 3583.5, result: '558 passed, 0 failed' }, { build: '5.27 d3f1902d4b844639', seconds: 3205.5, result: '520 passed, 0 failed' }],
});

const FI_PATH = 'examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl';

/** One training run; batched deal streams go through the bridge's raw run (mwcli then counts batches: ITER = deals / batchDeals). */
async function trainOnce(bridge, workBase, tr, deals, threads, memMiB, label, keep) {
  const spec = tr.spec, batch = spec.batchDeals || 1, specText = JSON.stringify(spec);
  const row = { label, menus: tr.menusLabel || 'default', actionStreams: spec.actionStreams || 'shared', batchDeals: batch, deals, threadsRequested: threads, memMiB, specSha256: sha256(specText) };
  let info = null, statePath = null, jobDir = null;
  if (batch === 1) {
    const r = await bridge.train({ specText }, { deals, threads, memMiB, timeoutMs: 900000, keep: true });
    row.bridgeMs = r2(r.ms); row.ok = r.ok; row.code = r.code || null; info = r.info || null;
    if (r.ok) { row.stateSha256 = r.stateSha256; row.stateBytes = r.stateBytes; statePath = r.statePath; jobDir = r.jobDir; }
  } else {
    jobDir = fs.mkdtempSync(path.join(workBase, 'perf-')); const sp = path.join(jobDir, 'spec.json'), st = path.join(jobDir, 'state.state');
    fs.writeFileSync(sp, specText);
    const t0 = nowMs(), r = await bridge.run([sp, String(deals / batch), String(threads), st, String(memMiB)], { timeoutMs: 900000, cwd: jobDir });
    row.bridgeMs = r2(nowMs() - t0); row.ok = !!r.ok; row.code = r.code || null; row.iterationsArgument = deals / batch;
    if (r.ok) {
      const p = MB.parseStrict(r.stdout), probs = p.ok ? MB.checkSchema('train', p.value) : p.problems;
      if (probs.length) { row.ok = false; row.code = 'solver-output-corrupt'; row.problems = probs; } else info = p.value;
      if (info && info.trainingDeals !== deals) { row.ok = false; row.code = 'deals-mismatch'; }
      if (row.ok) { const h = await MB.sha256File(st); row.stateSha256 = h.sha256; row.stateBytes = h.bytes; statePath = st; }
    }
  }
  if (info) Object.assign(row, { iterations: info.iterations, trainingDeals: info.trainingDeals, threadsUsed: info.threads, updatesByThreads: info.threadChoice ? info.threadChoice.updatesByThreads : null,
    mwcliWallSeconds: info.wallSeconds, mwcliSeconds: info.seconds, dealsPerSecond: info.wallSeconds ? Math.round((info.trainingDeals || 0) / info.wallSeconds) : null, peakRssMiB: info.processPeakRssMiB,
    rows: info.rows, states: info.states, tableMiB: info.tableMiB, limitReached: info.limitReached === true, requestedDevice: info.requestedDevice || null, devicePath: info.devicePath || null });
  if ((!keep || !row.ok) && jobDir) { bridge.cleanup(jobDir); if (fs.existsSync(jobDir)) fs.rmSync(jobDir, { recursive: true, force: true }); statePath = null; jobDir = null; }
  return { row, statePath, jobDir };
}

async function runPerf(opts) {
  const o = Object.assign({ serviceAnalyses: 200, stabilityRuns: 10, quick: false, log: () => {} }, opts || {}), log = o.log;
  const rep = { format: 'eightmax-workbench-solver-performance', version: 1, createdBy: { workbench: '0.37.0-m6.4', tool: TOOL }, offlineOnly: true, gtoClaim: false, accuracyVerified: false,
    machine: machineInfo(o.machineNote), notRun: [] };
  const workBase = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-perf-'));
  try {
    // identity
    const loc = SI.locate({ root: ROOT });
    if (!loc.ok) { rep.solver = { ok: false, code: loc.code, message: loc.message }; rep.notRun.push('everything that needs the solver program: ' + loc.code); return rep; }
    const ids = [];
    for (let i = 0; i < (o.quick ? 3 : 10); i++) ids.push(await SI.verify(loc, { root: ROOT }));
    const v = ids[0];
    rep.solver = { ok: v.ok, program: SI.displayProgram(loc.program, ROOT), kind: v.kind, sha256: v.sha256, bytes: v.bytes, build: v.build, buildIdLine: v.buildIdLine, identityVerified: v.identityVerified, locateKind: loc.kind };
    rep.identity = { runs: ids.length, allOk: ids.every((x) => x.ok), sha256Ms: stats(ids.map((x) => x.ms.sha256)), buildIdMs: stats(ids.map((x) => x.ms.buildId)), totalMs: stats(ids.map((x) => x.ms.total)) };
    log('identity ' + JSON.stringify(rep.identity.totalMs));
    const bridge = MB.create({ program: loc.program, workBase, appRoot: ROOT });
    const cu = await bridge.cudaInfo();
    rep.gpu = { cudaInfoOk: cu.ok, cudaInfo: cu.info || null, ms: r2(cu.ms), gpuUsed: false,
      statement: 'CPU only: mwcli --cuda-info reports ' + (cu.info && cu.info.available === false ? 'no CUDA device available' : JSON.stringify(cu.info)) + ' on this machine; every training below ran with requestedDevice cpu, no GPU was used.' };
    // the analysis service first, while this process holds nothing else: peak RSS (sampled) and memory growth over repeated analyses
    rep.service = await serviceMemory(workBase, o.serviceAnalyses, log);
    // the first-integration spot
    const rec = RH.parseJsonl(REC25).records[0], dp = HR.decisionPoint(rec, 7);
    const trDefault = T.translate(dp, {}), trDeal = T.translate(dp, { actionStreams: 'deal', batchDeals: 8 }), trLight = T.translate(dp, { menus: T.MENU_PRESETS.light });
    if (!trDefault.ok || !trDeal.ok || !trLight.ok) throw new Error('translation failed: ' + [trDefault.code, trDeal.code, trLight.code].join(','));
    trDeal.menusLabel = 'default'; trLight.menusLabel = 'light';
    rep.spot = { file: FI_PATH, actionIndex: 7, decision: 'BB 5d5h facing a CO open to 2.5 BB, 25 BB, 8-max tournament (pot 4.8 BB, to call 1.5 BB)', n: trDefault.spec.n, path: trDefault.node.path,
      specSha256: { default: sha256(JSON.stringify(trDefault.spec)), deal8: sha256(JSON.stringify(trDeal.spec)), light: sha256(JSON.stringify(trLight.spec)) }, abstraction: trDefault.spec.abstraction };
    const plan = o.quick
      ? [[trDefault, 100000, 1], [trDefault, 100000, 2], [trDeal, 100000, 1], [trDeal, 100000, 2]]
      : [[trDefault, 100000, 1], [trDefault, 100000, 2], [trDefault, 500000, 1], [trDefault, 500000, 2], [trDefault, 1000000, 2],
        [trDeal, 100000, 2], [trDeal, 500000, 1], [trDeal, 500000, 2], [trLight, 100000, 2], [trLight, 500000, 2], [trLight, 1000000, 2], [trLight, 2000000, 2]];
    rep.training = [];
    const kept = {};
    for (const [tr, deals, threads] of plan) {
      const label = (tr === trDefault ? 'default menus, shared stream' : tr === trDeal ? 'default menus, deal stream, batch 8' : 'light menus, shared stream') + ', ' + deals.toLocaleString('en-US') + ' deals, threads ' + threads;
      const keepIt = tr === trDefault && threads === 2 && (deals === 100000 || deals === 500000);
      const r = await trainOnce(bridge, workBase, tr, deals, threads, 2048, label, keepIt);
      rep.training.push(r.row); if (keepIt && r.statePath) kept[deals] = r;
      log('train ' + label + ': ' + (r.row.ok ? r.row.mwcliWallSeconds + ' s, used ' + r.row.threadsUsed + ' thread(s), rss ' + r.row.peakRssMiB + ' MiB' : 'FAILED ' + r.row.code));
    }
    for (const t of rep.training.filter((x) => !x.ok && x.limitReached)) rep.notRun.push('larger budgets than ' + t.deals.toLocaleString('en-US') + ' deals for "' + t.label.replace(/, [0-9,]+ deals, threads \d$/, '') + '": the ' + t.deals.toLocaleString('en-US') + '-deal run already stopped at the table limit after ' + (t.trainingDeals || 0).toLocaleString('en-US') + ' deals (memory argument 2048 MiB, the limit on this shared machine; table ' + t.tableMiB + ' MiB, mwcli peak RSS ' + t.peakRssMiB + ' MiB), so 2,000,000 deals with the default menus was not run; the light menus show the 1M and 2M budgets');
    const byKey = (tr, deals, th) => rep.training.find((x) => x.label.startsWith(tr) && x.deals === deals && x.threadsRequested === th);
    const sh1 = byKey('default menus, shared', 500000, 1) || byKey('default menus, shared', 100000, 1), sh2 = byKey('default menus, shared', 500000, 2) || byKey('default menus, shared', 100000, 2);
    const dl1 = byKey('default menus, deal', 500000, 1) || byKey('default menus, deal', 100000, 1), dl2 = byKey('default menus, deal', 500000, 2) || byKey('default menus, deal', 100000, 2);
    rep.threading = {
      statement: 'With the default spec (actionStreams "shared", batchDeals 1) mwcli trains on ONE traversal thread whatever the threads argument says (threads used ' + (sh2 && sh2.threadsUsed) + ' at 2 requested; threadChoice.updatesByThreads ' + JSON.stringify(sh2 && sh2.updatesByThreads) + '). With actionStreams "deal" and batchDeals 8 it uses the requested threads (' + (dl2 && dl2.threadsUsed) + ' at 2 requested) and its state does not depend on the thread count, but it is another strategy sample than the shared stream. The analyzer (Milestone 6.4) uses the default shared stream unless the request sets limits.streams \"deal\" (panel: Training streams; command line: --streams deal --batch-deals 8), which uses the requested threads and trains another strategy sample.',
      shared: { t1: sh1 && pick(sh1), t2: sh2 && pick(sh2), sameState: !!(sh1 && sh2 && sh1.stateSha256 === sh2.stateSha256) },
      deal8: { t1: dl1 && pick(dl1), t2: dl2 && pick(dl2), sameState: !!(dl1 && dl2 && dl1.stateSha256 === dl2.stateSha256), speedup: dl1 && dl2 && dl2.mwcliWallSeconds ? r2(dl1.mwcliWallSeconds / dl2.mwcliWallSeconds) : null },
      sharedVsDealSameState: !!(sh2 && dl2 && sh2.stateSha256 === dl2.stateSha256),
    };
    // node and EV query time on the kept states
    rep.queries = [];
    for (const deals of Object.keys(kept).map(Number).sort((a, b) => a - b)) {
      const K = kept[deals], spec = { specText: JSON.stringify(trDefault.spec) };
      const nodes = [], evs = [];
      for (let i = 0; i < (o.quick ? 2 : 5); i++) { const n = await bridge.node(spec, K.statePath, trDefault.node, { memMiB: 2048, timeoutMs: 600000 }); nodes.push(n); }
      const evReq = { path: trDefault.node.path.slice(), board: trDefault.node.board.slice(), hands: [trDefault.heroRangeIndex], policy: 'average', method: 'auto', samples: 20000, seed: 7, timeLimitMs: 600000, threads: 2 };
      for (let i = 0; i < (o.quick ? 1 : 3); i++) { const e = await bridge.ev(spec, K.statePath, evReq, { memMiB: 2048, threads: 2, timeoutMs: 600000 }); evs.push(e); }
      rep.queries.push({ deals, stateSha256: K.row.stateSha256, stateBytes: K.row.stateBytes,
        node: { runs: nodes.length, allOk: nodes.every((x) => x.ok), ms: stats(nodes.map((x) => x.ms)), outputSha256: [...new Set(nodes.map((x) => x.outputSha256))] },
        ev: { runs: evs.length, allOk: evs.every((x) => x.ok), ms: stats(evs.map((x) => x.ms)), request: evReq, status: [...new Set(evs.map((x) => x.output && x.output.status))], evBits: [...new Set(evs.map((x) => JSON.stringify(x.evBits)))].map((x) => JSON.parse(x)),
          method: evs[0] && evs[0].output ? (evs[0].output.hands && evs[0].output.hands[0] && evs[0].output.hands[0].method) || evs[0].output.method : null } });
      log('queries at ' + deals + ': node ' + JSON.stringify(rep.queries[rep.queries.length - 1].node.ms) + ' ev ' + JSON.stringify(rep.queries[rep.queries.length - 1].ev.ms));
      bridge.cleanup(K.jobDir); if (fs.existsSync(K.jobDir)) fs.rmSync(K.jobDir, { recursive: true, force: true });
    }
    // chart load and lookup time (a fresh source in this process)
    rep.chart = chartTiming(o.quick);
    log('chart ' + JSON.stringify(rep.chart.load));
    // repeated-calculation stability: the same native analysis N times, no cache
    rep.stability = await stability(workBase, o.stabilityRuns, log);
    rep.pcRecords = PC_RECORDS;
    rep.workBaseRemoved = null;
  } finally {
    fs.rmSync(workBase, { recursive: true, force: true });
    rep.workBaseRemoved = !fs.existsSync(workBase);
    rep.machine.loadAverageAtEnd = os.loadavg().map(r2);
  }
  return rep;
}
const pick = (x) => ({ deals: x.deals, threadsRequested: x.threadsRequested, threadsUsed: x.threadsUsed, updatesByThreads: x.updatesByThreads, mwcliWallSeconds: x.mwcliWallSeconds, dealsPerSecond: x.dealsPerSecond, stateSha256: x.stateSha256, peakRssMiB: x.peakRssMiB });

function chartTiming(quick) {
  const rss0 = process.memoryUsage.rss(), t0 = nowMs();
  const src = CS.load({ root: ROOT });
  const loadWallMs = nowMs() - t0, rss1 = process.memoryUsage.rss();
  const out = { load: { ok: src.ok, wallMs: r2(loadWallMs), loadMs: src.loadMs, files: src.files ? src.files.length : null, rssBeforeMiB: r1(rss0 / MiB), rssAfterMiB: r1(rss1 / MiB) }, lookups: [] };
  if (!src.ok) return out;
  const C = require('./solver-coverage-0370m64.cjs'), RHT = require('./record-hands-0370m64.cjs');
  const m = C.buildMatrix(), by = new Map(m.cells.map((c) => [c.id, c]));
  const ids = ['A:t8:25bb:BB:facing-co-open', 'A:t8:25bb:BTN:first-in', 'A:t8:100bb:BTN:first-in', 'A:t8:15bb:CO:first-in', 'A:t8:10bb:BTN:first-in', 'A:t6:25bb:BB:facing-co-open', 'A2:c8:100bb:rake:BTN:first-in', 'A:t8:25bb:BB:facing-co-open-btn-call'];
  const dps = ids.slice(0, quick ? 3 : ids.length).map((id) => { const r = RHT.runScenario(by.get(id).script); return [id, HR.decisionPoint(r.record, r.summary.heroActionIndex)]; });
  out.rssBeforeLookupsMiB = r1(process.memoryUsage.rss() / MiB);
  for (const [id, dp] of dps) {
    let t = nowMs(); const L0 = src.lookup(dp, {}); const first = nowMs() - t;
    const rep = []; for (let i = 0; i < (quick ? 20 : 200); i++) { t = nowMs(); src.lookup(dp, {}); rep.push(nowMs() - t); }
    out.lookups.push({ cell: id, exact: L0.ok, chartId: L0.ok ? L0.source.chartId : null, code: L0.ok ? null : L0.code, firstMs: r2(first), repeatMs: stats(rep) });
  }
  out.rssAfterLookupsMiB = r1(process.memoryUsage.rss() / MiB);
  return out;
}

async function stability(workBase, runs, log) {
  const wb = fs.mkdtempSync(path.join(workBase, 'stab-')), an = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false });
  const out = { analysis: FI_PATH + ' action 7, source native, 20,000 deals, threads 2, memory 2048 MiB, EV 2,000 samples seed 7, no cache (every run trains)', runs: [], identical: null };
  try {
    for (let i = 0; i < runs; i++) {
      const res = await an.analyze(REC25, 7, { source: 'native', limits: { deals: 20000, threads: 2, memMiB: 2048, evSamples: 2000, evSeed: 7, timeoutMs: 600000 }, useCache: false, embedRecord: false });
      const h = A.stableHashes(res);
      out.runs.push({ status: res.coverage.status, error: res.errors[0] ? res.errors[0].code : null, specSha256: h.specSha256, stateSha256: h.stateSha256, nodeOutputSha256: h.nodeOutputSha256, evRequestSha256: h.evRequestSha256, evBits: h.evBits, actionsSha256: sha256(JSON.stringify(h.actions)), trainMs: res.timing.trainMs, totalMs: res.timing.totalMs, threadsUsed: res.resources && res.resources.threadsUsed });
    }
    const keys = ['status', 'specSha256', 'stateSha256', 'nodeOutputSha256', 'evRequestSha256', 'actionsSha256'];
    out.distinct = Object.fromEntries(keys.map((k) => [k, new Set(out.runs.map((r) => r[k])).size]).concat([['evBits', new Set(out.runs.map((r) => JSON.stringify(r.evBits))).size]]));
    out.identical = Object.values(out.distinct).every((n) => n === 1) && out.runs.every((r) => r.status === 'exact');
    out.reference = out.runs[0] ? { specSha256: out.runs[0].specSha256, stateSha256: out.runs[0].stateSha256, nodeOutputSha256: out.runs[0].nodeOutputSha256, evBits: out.runs[0].evBits } : null;
    out.totalMs = stats(out.runs.map((r) => r.totalMs));
    log('stability identical ' + out.identical + ' ' + JSON.stringify(out.distinct));
  } finally { an.close(); fs.rmSync(wb, { recursive: true, force: true }); }
  return out;
}

async function serviceMemory(workBase, analyses, log) {
  const wb = fs.mkdtempSync(path.join(workBase, 'svc-'));
  const svc = S.createService({ port: 0, root: ROOT, analyzerConfig: { workBase: wb, cacheDir: path.join(wb, 'state-cache'), cache: true } });
  const rssAtStart = process.memoryUsage.rss();
  const st = await svc.start();
  const out = { process: 'The analysis service ran inside this measuring Node process (service + HTTP client in one process: the RSS is an upper bound of the service\'s own)', analyses, plan: 'alternating: the 2.0 BB open (exact chart, in-process vm lookup) and the 2.5 BB open (native, 20,000 deals, EV 2,000 samples; trained once, then the state cache)', samples: [], jobs: [] };
  if (!st.ok) { out.error = st.code; return out; }
  const samples = [], tStart = Date.now();
  const timer = setInterval(() => samples.push({ t: Date.now() - tStart, rss: process.memoryUsage.rss() }), 50);
  try {
    for (let i = 0; i < analyses; i++) {
      const native = i % 2 === 1;
      const body = native ? { record: REC25, actionIndex: 7, request: { source: 'native', limits: { deals: 20000, threads: 2, memMiB: 2048, evSamples: 2000, evSeed: 7 } } } : { record: REC20, actionIndex: 7, request: { source: 'precomputed' } };
      const t0 = Date.now(), p = await request(st.port, 'POST', '/api/analysis/analyze', body, st.token);
      const j = p.status === 202 ? await waitJob(st.port, p.json.jobId, 300000, st.token) : null;
      const mu = process.memoryUsage();
      out.jobs.push({ i, kind: native ? 'native' : 'precomputed', status: j && j.json ? j.json.status : 'http ' + p.status, ms: Date.now() - t0, tMs: Date.now() - tStart, rssMiB: r2(mu.rss / MiB), heapUsedMiB: r2(mu.heapUsed / MiB), externalMiB: r2(mu.external / MiB), cacheHit: !!(j && j.json && j.json.result && j.json.result.source && j.json.result.source.detail && j.json.result.source.detail.cacheHit) });
    }
  } finally { clearInterval(timer); await svc.stop(); fs.rmSync(wb, { recursive: true, force: true }); }
  const J = out.jobs, warm = J.filter((x) => x.i >= 10), half = J.filter((x) => x.i >= Math.floor(analyses / 2));
  const fit = (rows, xk, yk) => { const l = leastSquares(rows.map((r) => r[xk]), rows.map((r) => r[yk])); return { n: l.n, slope: l.slope === null ? null : Number(l.slope.toPrecision(4)), r2: l.r2 === null ? null : r4(l.r2) }; };
  for (const r of J) r.tMin = r.tMs / 60000;
  out.statuses = J.reduce((m, x) => { m[x.kind + ':' + x.status] = (m[x.kind + ':' + x.status] || 0) + 1; return m; }, {});
  out.rssBeforeServiceMiB = r1(rssAtStart / MiB); out.peakRssMiB = r1(Math.max(...samples.map((s) => s.rss)) / MiB); out.samples = samples.length; out.wallSeconds = r1((Date.now() - tStart) / 1000);
  out.rssFirstMiB = J[0] ? J[0].rssMiB : null; out.rssLastMiB = J.length ? J[J.length - 1].rssMiB : null;
  out.slopes = {
    all: { rssMiBPerAnalysis: fit(J, 'i', 'rssMiB'), rssMiBPerMinute: fit(J, 'tMin', 'rssMiB'), heapMiBPerAnalysis: fit(J, 'i', 'heapUsedMiB'), heapMiBPerMinute: fit(J, 'tMin', 'heapUsedMiB') },
    afterWarmup10: { rssMiBPerAnalysis: fit(warm, 'i', 'rssMiB'), rssMiBPerMinute: fit(warm, 'tMin', 'rssMiB'), heapMiBPerAnalysis: fit(warm, 'i', 'heapUsedMiB'), heapMiBPerMinute: fit(warm, 'tMin', 'heapUsedMiB') },
    secondHalf: { from: Math.floor(analyses / 2), rssMiBPerAnalysis: fit(half, 'i', 'rssMiB'), rssMiBPerMinute: fit(half, 'tMin', 'rssMiB'), heapMiBPerAnalysis: fit(half, 'i', 'heapUsedMiB'), heapMiBPerMinute: fit(half, 'tMin', 'heapUsedMiB') },
  };
  out.rssCheckpointsMiB = J.filter((x) => x.i % Math.max(1, Math.floor(analyses / 10)) === 0 || x.i === J.length - 1).map((x) => ({ i: x.i, rssMiB: x.rssMiB, heapUsedMiB: x.heapUsedMiB }));
  out.trainings = J.filter((x) => x.kind === 'native' && !x.cacheHit).length; out.cacheHits = J.filter((x) => x.cacheHit).length;
  out.jobMs = { precomputed: stats(J.filter((x) => x.kind === 'precomputed').map((x) => x.ms)), native: stats(J.filter((x) => x.kind === 'native').map((x) => x.ms)) };
  out.workDirRemoved = !fs.existsSync(wb);
  log('service peak ' + out.peakRssMiB + ' MiB, slope ' + JSON.stringify(out.slopes.all.rssMiBPerAnalysis));
  return out;
}

function renderPerfMarkdown(p) {
  const m = p.machine, out = ['# Solver performance - EightMax Test Workbench 0.37.0 Milestone 6.4 (OFFLINE replay analysis)', ''];
  out.push('Measured by `' + TOOL + ' perf` on **' + m.description + '**: ' + m.cpuModel + ', ' + m.logicalCpus + ' logical CPUs, ' + m.ramMiB + ' MiB RAM (' + m.memAvailableMiBAtStart + ' MiB available at the start), ' + m.platform + ' ' + m.release + ', Node ' + m.node + '. Load average at start ' + m.loadAverageAtStart.join(' / ') + ', at end ' + (m.loadAverageAtEnd || []).join(' / ') + '.');
  if (!p.solver || !p.solver.ok) { out.push('', 'NOT RUN: no solver program (' + (p.solver && p.solver.code) + ').'); return out.join('\n') + '\n'; }
  out.push('Solver: EightMax 5.35, `' + p.solver.buildIdLine + '`, program ' + p.solver.kind + ' (`' + p.solver.locateKind + '`), SHA-256 `' + p.solver.sha256 + '` (' + p.solver.bytes.toLocaleString('en-US') + ' bytes), identity verified ' + p.solver.identityVerified + '. Limits on this shared machine: threads <= 2, memory argument 2048 MiB, every state deleted after use.', '');
  out.push('No percentage of GTO is stated; these are timings and resource figures, not accuracy claims.', '');
  out.push('## 1. Identity and GPU', '');
  out.push('| check | runs | median ms | min | max |', '|---|---|---|---|---|');
  for (const [k, v] of [['SHA-256 of the program', p.identity.sha256Ms], ['--build-id', p.identity.buildIdMs], ['verify() total', p.identity.totalMs]]) out.push('| ' + k + ' | ' + v.n + ' | ' + v.median + ' | ' + v.min + ' | ' + v.max + ' |');
  out.push('', p.gpu.statement + ' (`--cuda-info` ' + p.gpu.ms + ' ms: `' + JSON.stringify(p.gpu.cudaInfo).slice(0, 300) + '`)', '');
  out.push('## 2. Training time per deal budget (first-integration spot)', '');
  out.push('Spot: `' + p.spot.file + '` action ' + p.spot.actionIndex + ' - ' + p.spot.decision + '; ' + p.spot.n + ' live seats, node path ' + JSON.stringify(p.spot.path) + ', ' + p.spot.abstraction + ' abstraction. Spec SHA-256: default `' + p.spot.specSha256.default.slice(0, 16) + '...`, deal stream `' + p.spot.specSha256.deal8.slice(0, 16) + '...`, light menus `' + p.spot.specSha256.light.slice(0, 16) + '...`. Memory argument 2048 MiB.', '');
  out.push('| run | deals | threads requested | threads USED (mwcli) | updates by threads | mwcli wall s | bridge ms | deals/s | peak RSS MiB (mwcli) | table MiB | rows | states | state MB | state SHA-256 | completed |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const t of p.training) out.push('| ' + t.label.replace(/, [0-9,]+ deals, threads \d$/, '') + ' | ' + t.deals.toLocaleString('en-US') + ' | ' + t.threadsRequested + ' | ' + (t.threadsUsed === undefined ? '-' : t.threadsUsed) + ' | `' + JSON.stringify(t.updatesByThreads || null) + '` | ' + (t.mwcliWallSeconds === undefined ? '-' : r2(t.mwcliWallSeconds)) + ' | ' + t.bridgeMs + ' | ' + (t.dealsPerSecond || '-') + ' | ' + (t.peakRssMiB || '-') + ' | ' + (t.tableMiB || '-') + ' | ' + (t.rows || '-') + ' | ' + (t.states || '-') + ' | ' + (t.stateBytes ? r1(t.stateBytes / 1e6) : '-') + ' | ' + (t.stateSha256 ? '`' + t.stateSha256.slice(0, 16) + '...`' : '-') + ' | ' + (t.ok ? 'yes' : 'NO: `' + t.code + '`' + (t.limitReached ? ' (table limit reached after ' + (t.trainingDeals || '?').toLocaleString('en-US') + ' deals)' : '')) + ' |');
  out.push('', '**Threads.** ' + p.threading.statement, '');
  out.push('- shared stream: state identical at threads 1 and 2: ' + p.threading.shared.sameState + '.', '- deal stream (batch 8): state identical at threads 1 and 2: ' + p.threading.deal8.sameState + '; speed-up 1 -> 2 threads ' + p.threading.deal8.speedup + 'x.', '- shared vs deal stream give the same state: ' + p.threading.sharedVsDealSameState + ' (different strategy samples).', '');
  out.push('## 3. Node and EV query time', '');
  out.push('| state | node runs | node median ms (min-max) | node outputs identical | EV runs | EV median ms (min-max) | EV status | EV method | EV bits identical |', '|---|---|---|---|---|---|---|---|---|');
  for (const q of p.queries) out.push('| ' + q.deals.toLocaleString('en-US') + ' deals (' + r1(q.stateBytes / 1e6) + ' MB) | ' + q.node.runs + ' | ' + q.node.ms.median + ' (' + q.node.ms.min + '-' + q.node.ms.max + ') | ' + (q.node.outputSha256.length === 1) + ' | ' + q.ev.runs + ' | ' + q.ev.ms.median + ' (' + q.ev.ms.min + '-' + q.ev.ms.max + ') | ' + q.ev.status.join(',') + ' | ' + q.ev.method + ' | ' + (q.ev.evBits.length === 1) + ' |');
  out.push('', 'EV request: ' + (p.queries[0] ? '`' + JSON.stringify(p.queries[0].ev.request) + '`' : '-') + '. Node and EV query times include loading the state file.', '');
  out.push('## 4. Chart load and lookup time', '');
  out.push('Load (' + p.chart.load.files + ' files hashed and evaluated in a vm context): ' + p.chart.load.wallMs + ' ms wall (' + p.chart.load.loadMs + ' ms reported by the loader), RSS ' + p.chart.load.rssBeforeMiB + ' -> ' + p.chart.load.rssAfterMiB + ' MiB; ' + p.chart.rssBeforeLookupsMiB + ' MiB after building the test decisions, ' + p.chart.rssAfterLookupsMiB + ' MiB after the lookups (the first lookup of a chart depth builds and keeps that depth\'s tree).', '');
  out.push('| decision | result | first lookup ms (builds the tree of that depth) | repeated lookups | median ms | p95 ms | max ms |', '|---|---|---|---|---|---|---|');
  for (const l of p.chart.lookups) out.push('| `' + l.cell + '` | ' + (l.exact ? '`' + l.chartId + '`' : 'refused `' + l.code + '`') + ' | ' + l.firstMs + ' | ' + l.repeatMs.n + ' | ' + l.repeatMs.median + ' | ' + l.repeatMs.p95 + ' | ' + l.repeatMs.max + ' |');
  out.push('', '## 5. Repeated-calculation stability', '');
  const s = p.stability;
  out.push('The same analysis ' + s.runs.length + ' times (' + s.analysis + '): identical spec / state / node output / EV request / EV bits / action frequencies in every run: **' + s.identical + '** (distinct values: `' + JSON.stringify(s.distinct) + '`).');
  if (s.reference) out.push('Reference hashes: spec `' + s.reference.specSha256 + '`, state `' + s.reference.stateSha256 + '`, node output `' + s.reference.nodeOutputSha256 + '`, EV bits `' + JSON.stringify(s.reference.evBits) + '`. Analysis time median ' + s.totalMs.median + ' ms (min ' + s.totalMs.min + ', max ' + s.totalMs.max + ').');
  out.push('', '## 6. Analysis service: peak RSS and memory growth', '');
  const v = p.service;
  out.push(v.process + '. ' + v.analyses + ' analyses, ' + v.plan + '. Statuses: `' + JSON.stringify(v.statuses) + '`; native trainings ' + v.trainings + ', cache hits ' + v.cacheHits + '. Wall ' + v.wallSeconds + ' s, ' + v.samples + ' RSS samples (every 50 ms).', '');
  out.push('- Measured right after the identity check, before any training, chart lookup or other analyzer of this tool ran in the process (RSS ' + v.rssBeforeServiceMiB + ' MiB before the service started). Peak RSS (sampled): **' + v.peakRssMiB + ' MiB**; RSS after the first analysis ' + v.rssFirstMiB + ' MiB, after the last ' + v.rssLastMiB + ' MiB. mwcli runs in its own process (its peak RSS is in section 2).');
  const f = (x) => (x.slope === null ? '-' : x.slope + ' (r2 ' + x.r2 + ', n ' + x.n + ')');
  out.push('- Least squares, all analyses: RSS ' + f(v.slopes.all.rssMiBPerAnalysis) + ' MiB per analysis, ' + f(v.slopes.all.rssMiBPerMinute) + ' MiB per minute; heap ' + f(v.slopes.all.heapMiBPerAnalysis) + ' MiB per analysis, ' + f(v.slopes.all.heapMiBPerMinute) + ' MiB per minute.');
  out.push('- After the first 10 analyses (warm-up): RSS ' + f(v.slopes.afterWarmup10.rssMiBPerAnalysis) + ' MiB per analysis, ' + f(v.slopes.afterWarmup10.rssMiBPerMinute) + ' MiB per minute; heap ' + f(v.slopes.afterWarmup10.heapMiBPerAnalysis) + ' MiB per analysis, ' + f(v.slopes.afterWarmup10.heapMiBPerMinute) + ' MiB per minute.');
  out.push('- Second half (analyses ' + v.slopes.secondHalf.from + ' to ' + (v.analyses - 1) + '): RSS ' + f(v.slopes.secondHalf.rssMiBPerAnalysis) + ' MiB per analysis, ' + f(v.slopes.secondHalf.rssMiBPerMinute) + ' MiB per minute; heap ' + f(v.slopes.secondHalf.heapMiBPerAnalysis) + ' MiB per analysis, ' + f(v.slopes.secondHalf.heapMiBPerMinute) + ' MiB per minute.');
  out.push('- RSS / heap (MiB) after analysis: ' + v.rssCheckpointsMiB.map((x) => x.i + ': ' + x.rssMiB + ' / ' + x.heapUsedMiB).join(', ') + '.');
  out.push('- For context only: the Workbench\'s earlier memory-growth limit for its own long runs is < 2 MB per minute (notes F 7.1); the service keeps up to 20 finished jobs with their results in memory by design.');
  out.push('- Job time: precomputed median ' + v.jobMs.precomputed.median + ' ms, native median ' + v.jobMs.native.median + ' ms (max ' + v.jobMs.native.max + ' ms, the first one trains).', '');
  out.push('## 7. For comparison: ' + PC_RECORDS.label, '');
  out.push('Machine: ' + PC_RECORDS.machine + '. ' + PC_RECORDS.note + ' These rows are copied from the solver\'s own records (notes F section 5); they were not measured in Milestone 6.4 and the studies differ from the first-integration spot.', '');
  out.push('| study | threads | 5.27 deals/s | 5.34 deals/s |', '|---|---|---|---|');
  for (const x of PC_RECORDS.trainingDealsPerSecond) out.push('| ' + x.study + ' | ' + x.threads + ' | ' + x.b527.toLocaleString('en-US') + ' | ' + x.b534.toLocaleString('en-US') + ' |');
  out.push('', 'Thread scaling (s per update, small study): 5.27 ' + JSON.stringify(PC_RECORDS.threadScalingSecondsPerUpdate.b527) + '; 5.34 ' + JSON.stringify(PC_RECORDS.threadScalingSecondsPerUpdate.b534) + '. Memory: automatic budget ' + PC_RECORDS.memory.automaticBudgetMiB + ' MiB; control study peak ' + PC_RECORDS.memory.controlStudyPeakMiB.b527 + ' / ' + PC_RECORDS.memory.controlStudyPeakMiB.b534 + ' MiB. GPU: ' + PC_RECORDS.gpu, '');
  if (p.notRun.length) out.push('## Not run', '', ...p.notRun.map((x) => '- ' + x), '');
  const winProgram = !!(p.solver && /^windows/.test(String(p.solver.kind)));
  out.push('Not measured here: ' + (winProgram ? '' : 'the Windows mwcli.exe, ') + 'the user\'s PC (i7-13700F), the GPU, the Defender behaviour. Work base removed after the run: ' + p.workBaseRemoved + '.', '');
  return out.join('\n') + '\n';
}

// ------------------------------------------------------------------------------------------------------------------- CLI
function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) { const x = argv[i]; if (x.startsWith('--')) { const k = x.slice(2); if (['quick', 'quiet'].includes(k)) a[k] = true; else a[k] = argv[++i]; } else a._.push(x); }
  return a;
}
async function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  const a = parseArgs(argv || []), log = a.quiet ? () => {} : (t) => err(t + '\n');
  // the Milestone 6.4 test runner (tools/m64-0370-tests.cjs, option W) calls this tool as `--out D`: the fault matrix and the measurements
  const verb = a._[0] === undefined && a.out !== undefined ? 'all' : a._[0];
  if (!['perf', 'faults', 'all'].includes(verb)) { err('usage: node ' + TOOL + ' perf [--quick] [--service-analyses N (200)] [--stability-runs N] [--report-dir D] [--examples-dir D] [--machine-note T] | faults [--report-dir D] | all [--report-dir D] | --out D (= all into D)\n'); return 2; }
  const num = (k, d) => (a[k] === undefined ? d : Number(a[k]));
  for (const k of ['service-analyses', 'stability-runs']) if (a[k] !== undefined && !(Number.isSafeInteger(num(k, 0)) && num(k, 0) > 0)) { err('--' + k + ' needs a whole number\n'); return 2; }
  const reportDir = path.resolve(a['report-dir'] || a.out || path.join(ROOT, 'reports', '0.37.0-m64'));
  fs.mkdirSync(reportDir, { recursive: true });
  let code = 0, faultLine = null;
  if (verb === 'faults' || verb === 'all') {
    const fm = await runFaultMatrix({ log }), machine = machineInfo(a['machine-note']);
    fs.writeFileSync(path.join(reportDir, 'faults.json'), reportJson(Object.assign({ format: 'eightmax-workbench-solver-faults', version: 1, createdBy: { workbench: '0.37.0-m6.4', tool: TOOL }, machine }, fm)));
    fs.writeFileSync(path.join(reportDir, 'faults.md'), renderFaultsMarkdown(fm, machine));
    faultLine = fm.ran + ' ran, ' + fm.skipped + ' skipped, failed ' + fm.failed.length + (fm.failed.length ? ' (' + fm.failed.join(', ') + ')' : '');
    out('faults: ' + faultLine + '\n');
    if (fm.failed.length) code = 1;
    if (verb === 'faults') return code;
  }
  const rep = await runPerf({ serviceAnalyses: num('service-analyses', 200), stabilityRuns: num('stability-runs', 10), quick: !!a.quick, machineNote: a['machine-note'], log });
  fs.writeFileSync(path.join(reportDir, 'performance.json'), reportJson(rep));
  fs.writeFileSync(path.join(reportDir, 'performance.md'), renderPerfMarkdown(rep));
  if (a['examples-dir']) {
    const ex = path.resolve(a['examples-dir']); fs.mkdirSync(ex, { recursive: true });
    const sum = { format: 'eightmax-workbench-solver-performance-summary', version: 1, tool: TOOL, machine: rep.machine, solver: rep.solver, gpuUsed: rep.gpu ? rep.gpu.gpuUsed : null,
      training: (rep.training || []).map((t) => ({ label: t.label, deals: t.deals, threadsRequested: t.threadsRequested, threadsUsed: t.threadsUsed, mwcliWallSeconds: t.mwcliWallSeconds, peakRssMiB: t.peakRssMiB, stateSha256: t.stateSha256, ok: t.ok, code: t.code })),
      stability: rep.stability ? { identical: rep.stability.identical, reference: rep.stability.reference } : null, servicePeakRssMiB: rep.service ? rep.service.peakRssMiB : null, serviceSlopes: rep.service ? rep.service.slopes : null };
    fs.writeFileSync(path.join(ex, 'performance-summary.json'), reportJson(sum));
  }
  const measured = !!(rep.solver && rep.solver.ok), stable = !!(rep.stability && rep.stability.identical === true);
  out('performance: ' + (measured ? 'measured; stability identical ' + stable : 'not run (' + (rep.solver && rep.solver.code) + ')') + '\n');
  if (!measured || !stable) code = 1;
  if (verb === 'all') out('RESULT: ' + (code ? 'FAIL' : 'PASS') + ' solver performance and reliability - faults ' + faultLine + '; performance ' + (measured ? 'measured, repeated calculation identical ' + stable : 'NOT RUN (' + (rep.solver && rep.solver.code) + ')') + '; reports in ' + reportDir + '\n');
  return code;
}

module.exports = Object.freeze({ TOOL, machineInfo, stats, leastSquares, FAULT_CASES, runFaultCase, runFaultMatrix, renderFaultsMarkdown, runPerf, renderPerfMarkdown, PC_RECORDS, scanProcesses, appSnapshot, appArtefacts, realLinuxProgram, realProgram, hidePaths, reportJson, chartRoot, main });

if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
