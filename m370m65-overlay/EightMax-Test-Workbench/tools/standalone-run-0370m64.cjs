'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: STANDALONE SOLVER RUN - the first-integration decision solved WITHOUT any Workbench module.
 *
 * Independent path of the first integration test (tools/first-integration-0370m64.cjs compares it with the Workbench analysis):
 *   1. the spec and the node request come ONLY from the independent Python reference tools/standalone-spec-0370m64.py (Python 3,
 *      standard library), or (--spec-from committed, or auto when no Python 3 is found) its committed output for the first-integration
 *      decision in examples/solver-analysis/first-integration/;
 *   2. the EV request is written here from the node request (hero hand = the node request's offset);
 *   3. mwcli is started DIRECTLY (child_process, argument array, no shell): --build-id, training (fixed deals, the spec's seeds),
 *      --node, --ev; its raw stdout is saved byte for byte.
 * This file requires Node built-ins only (no src/, no analysis/ module; the first integration test checks it).
 *
 *   node tools/standalone-run-0370m64.cjs --record FILE.jsonl --hand H --action K --out DIR
 *        [--mwcli PATH] [--python python3] [--spec-from auto|python|committed] [--deals 500000] [--threads 2] [--mem-mib 2048]
 *        [--ev-samples 20000] [--ev-seed 7] [--ev-method auto|exact|sampled] [--ev-time-limit-ms 600000] [--timeout-s 1800] [--keep-state]
 * The program: --mwcli, else EIGHTMAX_M64_MWCLI, else (Windows) solvers/eightmax-5.35/mwcli.exe. Its SHA-256 must be one of the two
 * pinned EightMax 5.35 builds (Windows release mwcli.exe, Linux build of the 5.35 source) or it is not started.
 * DIR receives: build-id.txt, spec.json, node-request.json, ev-request.json, python-summary.json, train.json, node.json, ev.json (raw
 * mwcli stdout), *.stderr.txt, summary.json. The state file (hundreds of MB) is deleted unless --keep-state.
 * Exit codes: 0 ok, 1 a step failed (summary.json says which), 2 usage. */
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');

const APP = path.resolve(__dirname, '..');
const BUILD_LINE = 'EightMaxBuild=2e68f567199245a4';
const PINNED = { '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841': 'EightMax 5.35 mwcli.exe (Windows release)',
  '28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58': 'EightMax 5.35 mwcli (Linux build of the 5.35 source)' };
const COMMITTED = path.join(APP, 'examples', 'solver-analysis', 'first-integration');

function usage(msg) { process.stderr.write(JSON.stringify({ ok: false, error: 'usage', message: msg }) + '\n'); process.exit(2); }
function args(argv) {
  const o = { record: null, hand: null, action: null, out: null, mwcli: null, python: null, specFrom: 'auto', deals: 500000, threads: 2, memMiB: 2048, evSamples: 20000, evSeed: 7,
    evMethod: 'auto', evTimeLimitMs: 600000, timeoutS: 1800, keepState: false };
  const num = (k, v) => { if (!/^\d+$/.test(String(v))) usage(k + ' needs a whole number'); return Number(v); };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = () => { if (i + 1 >= argv.length) usage(k + ' needs a value'); return argv[++i]; };
    if (k === '--record') o.record = path.resolve(v()); else if (k === '--hand') o.hand = num(k, v()); else if (k === '--action') o.action = num(k, v());
    else if (k === '--out') o.out = path.resolve(v()); else if (k === '--mwcli') o.mwcli = path.resolve(v()); else if (k === '--python') o.python = v();
    else if (k === '--spec-from') o.specFrom = v(); else if (k === '--deals') o.deals = num(k, v()); else if (k === '--threads') o.threads = num(k, v());
    else if (k === '--mem-mib') o.memMiB = num(k, v()); else if (k === '--ev-samples') o.evSamples = num(k, v()); else if (k === '--ev-seed') o.evSeed = num(k, v());
    else if (k === '--ev-method') o.evMethod = v(); else if (k === '--ev-time-limit-ms') o.evTimeLimitMs = num(k, v()); else if (k === '--timeout-s') o.timeoutS = num(k, v());
    else if (k === '--keep-state') o.keepState = true;
    else usage('unknown option ' + k);
  }
  if (!o.out) usage('--out DIR is required');
  if (!['auto', 'python', 'committed'].includes(o.specFrom)) usage('--spec-from is auto, python or committed');
  if (o.specFrom !== 'committed' && (!o.record || o.hand === null || o.action === null)) usage('--record, --hand and --action are required (or --spec-from committed)');
  if (!['auto', 'exact', 'sampled'].includes(o.evMethod)) usage('--ev-method is auto, exact or sampled');
  const rel = path.relative(APP, o.out);
  if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) usage('refused: --out must be outside the application folder');
  return o;
}

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
function shaFile(f) {
  const h = crypto.createHash('sha256'), fd = fs.openSync(f, 'r'), buf = Buffer.alloc(8 * 1024 * 1024); let n, bytes = 0;
  try { while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) { h.update(buf.subarray(0, n)); bytes += n; } } finally { fs.closeSync(fd); }
  return { sha256: h.digest('hex'), bytes };
}
const hr = () => Number(process.hrtime.bigint()) / 1e6;
const ms2 = (x) => Math.round(x * 100) / 100;

/** Runs one program (no shell); stdout and stderr are written to files byte for byte. */
function run(file, argv, outFile, errFile, timeoutMs, cwd) {
  const t0 = hr();
  const r = cp.spawnSync(file, argv, { shell: false, windowsHide: true, cwd, timeout: timeoutMs, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const ms = ms2(hr() - t0);
  if (outFile && r.stdout) fs.writeFileSync(outFile, r.stdout);
  if (errFile && r.stderr && r.stderr.length) fs.writeFileSync(errFile, r.stderr);
  return { status: r.status, signal: r.signal, error: r.error ? String(r.error.message || r.error) : null, stdout: r.stdout || Buffer.alloc(0), stderr: r.stderr ? r.stderr.toString('utf8') : '', ms };
}

function program(o) {
  const p = o.mwcli || (process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null) || (process.platform === 'win32' ? path.join(APP, 'solvers', 'eightmax-5.35', 'mwcli.exe') : null);
  return p;
}
function pythonCandidates(o) {
  if (o.python) return [[o.python, []]];
  return process.platform === 'win32' ? [['py', ['-3']], ['python', []], ['python3', []]] : [['python3', []], ['python', []]];
}
/** 0.37.0 Milestone 6.5: why a Python candidate is NOT an installed Python, or null. On the operator PC (no Python installed) the Python
 * launcher py.exe printed "No installed Python found!" and exited 112, which Milestone 6.4 reported as a failed reference spec; the
 * Windows Store alias python.exe prints "Python was not found; run without arguments to install from the Microsoft Store" and exits 9009.
 * Both mean "Python not installed", like a program that does not exist. */
function pythonNotInstalled(r) {
  if (r.error && /ENOENT/.test(r.error)) return 'not found';
  const text = Buffer.from(r.stdout || '').toString('utf8') + '\n' + String(r.stderr || '');
  if (r.status === 112 || /No installed Python found/i.test(text)) return 'the Python launcher answered "No installed Python found!" (exit ' + r.status + ')';
  if (r.status === 9009 || /Python was not found/i.test(text)) return 'the Windows Store alias answered "Python was not found" (exit ' + r.status + ')';
  return null;
}
/** The first candidate whose --version answers Python 3; otherwise { missing } when NO candidate is installed (program not found, py.exe
 * exit 112, Store alias exit 9009), or { unusable } when a candidate IS installed but is not a working Python 3 (Python 2, another exit
 * code, a --version timeout). An unusable Python is a failure, as in Milestone 6.4 (whose reference run then failed): only --spec-from
 * committed (an explicit choice) uses the committed reference instead (0.37.0 Milestone 6.5, review finding R-5). */
function findPython(o, runner) {
  const tried = [], present = [];
  for (const [py, pre] of pythonCandidates(o)) {
    const name = py + (pre.length ? ' ' + pre.join(' ') : ''), r = runner(py, [...pre, '--version'], null, null, 20000);
    const why = pythonNotInstalled(r), out = (Buffer.from(r.stdout || '').toString('utf8') + ' ' + String(r.stderr || '')).trim();
    if (why) { tried.push(name + ': ' + why); continue; }
    if (r.status === 0 && /Python 3\./.test(out)) return { py, pre, name, version: out.slice(0, 60), tried };
    const t = name + ': present but not usable (exit ' + r.status + (r.error ? ', ' + r.error : '') + (out ? ', "' + out.slice(0, 80) + '"' : '') + ')';
    tried.push(t); present.push(t);
  }
  if (present.length) return { unusable: 'Python present but unusable (' + tried.join('; ') + ')', tried };
  return { missing: 'Python not installed (' + tried.join('; ') + ')', tried };
}

function main() {
  const o = args(process.argv.slice(2)), t0 = hr();
  fs.mkdirSync(o.out, { recursive: true });
  const S = { format: 'eightmax-workbench-standalone-run', version: 1, ok: false, tool: 'tools/standalone-run-0370m64.cjs', usesWorkbenchModules: false,
    input: { record: o.record, hand: o.hand, action: o.action, specFrom: o.specFrom }, settings: { deals: o.deals, threads: o.threads, memMiB: o.memMiB, evSamples: o.evSamples, evSeed: o.evSeed, evMethod: o.evMethod, evTimeLimitMs: o.evTimeLimitMs },
    program: null, programSha256: null, programKind: null, build: null, timings: {}, steps: [], problems: [] };
  const step = (name, ok, detail) => { S.steps.push({ name, ok: !!ok, detail: detail || '' }); if (!ok) S.problems.push(name + ': ' + (detail || 'failed')); return !!ok; };
  const finish = (code) => {
    S.timings.totalMs = ms2(hr() - t0); S.ok = code === 0 && S.problems.length === 0;
    fs.writeFileSync(path.join(o.out, 'summary.json'), JSON.stringify(S, null, 1) + '\n');
    process.stdout.write((S.ok ? 'PASS' : 'FAIL') + ' standalone EightMax 5.35 run (' + S.timings.totalMs.toFixed(0) + ' ms): ' + (S.ok ? 'state ' + S.stateSha256 + ', node output ' + S.nodeOutputSha256 : S.problems.join('; ')) + '\n');
    process.exit(S.ok ? 0 : 1);
  };
  const timeoutMs = o.timeoutS * 1000;
  // 1. the program: pinned SHA-256 before it is ever started
  const prog = program(o);
  if (!step('solver program located', prog && path.isAbsolute(prog) && fs.existsSync(prog), prog ? prog : 'no --mwcli, no EIGHTMAX_M64_MWCLI and not Windows')) finish(1);
  S.program = prog; const ph = shaFile(prog); S.programSha256 = ph.sha256; S.programKind = PINNED[ph.sha256] || null;
  if (!step('solver program SHA-256 is a pinned EightMax 5.35 build', !!S.programKind, ph.sha256)) finish(1);
  const b = run(prog, ['--build-id'], path.join(o.out, 'build-id.txt'), null, 30000);
  S.timings.buildIdMs = b.ms; S.build = b.stdout.toString('utf8').trim();
  if (!step('--build-id', b.status === 0 && S.build === BUILD_LINE, S.build || b.error || ('exit ' + b.status))) finish(1);
  // 2. spec + node request (Python reference, or the committed files)
  const specFile = path.join(o.out, 'spec.json'), nodeFile = path.join(o.out, 'node-request.json'), evFile = path.join(o.out, 'ev-request.json');
  let useCommitted = o.specFrom === 'committed';
  if (!useCommitted) {
    let done = false, last = '';
    // 0.37.0 Milestone 6.5: each candidate is asked for its version first; "No installed Python found!" (py.exe, exit 112) and the Store
    // alias (exit 9009) are "Python not installed", reported as such, and the committed reference files are used (as for a missing program)
    const found = findPython(o, run); S.pythonProbe = found.tried;
    // a Python that is installed but unusable is a failure (never silently replaced by the committed reference); --spec-from committed opts out
    if (found.unusable && !step('Python 3 available', false, found.unusable + ' (use --python PATH to name a Python 3, or --spec-from committed to use the committed reference explicitly)')) finish(1);
    if (found.missing) { last = found.missing; process.stdout.write(found.missing + ': the committed reference spec is used (Python is not needed)\n'); }
    for (const [py, pre] of found.missing ? [] : [[found.py, found.pre]]) {
      const r = run(py, [...pre, path.join(APP, 'tools', 'standalone-spec-0370m64.py'), o.record, '--hand', String(o.hand), '--action', String(o.action), '--out-spec', specFile, '--out-node', nodeFile, '--deals', String(o.deals)],
        path.join(o.out, 'python-summary.json'), path.join(o.out, 'python.stderr.txt'), 120000);
      if (r.error && /ENOENT/.test(r.error)) { last = py + ': not found'; continue; }
      S.timings.specMs = r.ms; S.python = py + (pre.length ? ' ' + pre.join(' ') : '') + ' (' + found.version + ')';
      let js = null; try { js = JSON.parse(r.stdout.toString('utf8')); } catch (e) { /* below */ }
      S.pythonSummary = js;
      if (!step('Python reference spec (tools/standalone-spec-0370m64.py)', r.status === 0 && js && js.ok === true, r.status === 0 ? '' : 'exit ' + r.status + ' ' + r.stdout.toString('utf8').slice(0, 300) + r.stderr.slice(0, 300))) finish(1);
      done = true; break;
    }
    if (!done && o.specFrom === 'python' && !step('Python 3 available', false, last + ' (use --python PATH, or --spec-from committed)')) finish(1);
    if (!done) { useCommitted = true; S.pythonMissing = last; }
  }
  if (useCommitted) {
    // the Python reference's committed output for the first-integration decision (written by it on a machine with Python)
    fs.copyFileSync(path.join(COMMITTED, 'standalone-spec.json'), specFile); fs.copyFileSync(path.join(COMMITTED, 'standalone-node-request.json'), nodeFile);
    try { S.pythonSummary = Object.assign(JSON.parse(fs.readFileSync(path.join(COMMITTED, 'standalone-python-summary.json'), 'utf8')), { fromCommittedFile: true }); } catch (e) { S.pythonSummary = null; }
    S.input.specFrom = 'committed';
    step('committed spec and node request (Python reference output) copied', true, path.relative(APP, COMMITTED) + (S.pythonMissing ? '; ' + S.pythonMissing : ''));
  } else S.input.specFrom = 'python';
  const specBytes = fs.readFileSync(specFile), nodeBytes = fs.readFileSync(nodeFile), nodeReq = JSON.parse(nodeBytes.toString('utf8'));
  S.specSha256 = sha(specBytes); S.specBytes = specBytes.length; S.canonicalSha256 = S.pythonSummary ? S.pythonSummary.canonicalSha256 : null; S.nodeRequestSha256 = sha(nodeBytes); S.nodeRequest = nodeReq;
  // 3. the EV request: the hero hand (offset) at the node, fixed seed and samples
  const evReq = { path: nodeReq.path, board: nodeReq.board, hands: [nodeReq.offset], policy: 'average', method: o.evMethod, samples: o.evSamples, seed: o.evSeed, timeLimitMs: o.evTimeLimitMs, threads: o.threads };
  const evText = JSON.stringify(evReq); fs.writeFileSync(evFile, evText); S.evRequestSha256 = sha(evText); S.evRequest = evReq;
  // 4. training: mwcli spec DEALS THREADS state MEM (fixed deals, the spec's seeds)
  const stateFile = path.join(o.out, 'study.state');
  const t = run(prog, [specFile, String(o.deals), String(o.threads), stateFile, String(o.memMiB)], path.join(o.out, 'train.json'), path.join(o.out, 'train.stderr.txt'), timeoutMs, o.out);
  S.timings.trainMs = t.ms;
  let ti = null; try { ti = JSON.parse(t.stdout.toString('utf8')); } catch (e) { /* below */ }
  if (!step('training ' + o.deals + ' deals', t.status === 0 && ti && ti.iterations === o.deals && ti.cancelled === false && !ti.limitReached, t.status === 0 ? (ti ? 'iterations ' + ti.iterations + (ti.limitReached ? ' (table limit reached)' : '') : 'output not JSON') : 'exit ' + t.status + ' ' + (t.error || t.stderr.slice(0, 300)))) finish(1);
  S.train = { iterations: ti.iterations, threadsUsed: ti.threads, rows: ti.rows, states: ti.states, tableMiB: ti.tableMiB, wallSeconds: ti.wallSeconds, processPeakRssMiB: ti.processPeakRssMiB };
  const t1 = hr(), st = shaFile(stateFile); S.timings.stateShaMs = ms2(hr() - t1); S.stateSha256 = st.sha256; S.stateBytes = st.bytes;
  fs.writeFileSync(path.join(o.out, 'state-sha256.txt'), st.sha256 + '  study.state (' + st.bytes + ' bytes)\n');
  try {
    // 5. node and EV
    const n = run(prog, ['--node', specFile, stateFile, nodeFile, String(o.memMiB)], path.join(o.out, 'node.json'), path.join(o.out, 'node.stderr.txt'), timeoutMs, o.out);
    S.timings.nodeMs = n.ms; S.nodeOutputSha256 = sha(n.stdout);
    let no = null; try { no = JSON.parse(n.stdout.toString('utf8')); } catch (e) { /* below */ }
    if (step('--node', n.status === 0 && no && no.node, n.status === 0 ? '' : 'exit ' + n.status + ' ' + n.stderr.slice(0, 300))) {
      const it = (no.hands && no.hands.items || []).find((h) => h.i === nodeReq.offset);
      S.node = { stateId: no.node.stateId, street: no.node.street, actor: no.node.actor, pot: no.node.pot, price: no.node.price, visited: no.node.visited,
        actions: no.actions.map((a) => ({ slot: a.slot, name: a.name, to: a.to })), history: no.history, heroItem: it || null };
    }
    const e = run(prog, ['--ev', specFile, stateFile, evFile, String(o.memMiB)], path.join(o.out, 'ev.json'), path.join(o.out, 'ev.stderr.txt'), timeoutMs, o.out);
    S.timings.evMs = e.ms;
    let eo = null; try { eo = JSON.parse(e.stdout.toString('utf8')); } catch (err) { /* below */ }
    if (step('--ev (must end completed)', e.status === 0 && eo && eo.status === 'completed', e.status === 0 ? (eo ? 'status ' + eo.status : 'output not JSON') : 'exit ' + e.status + ' ' + e.stderr.slice(0, 300))) {
      const h = eo.hands.find((x) => x.i === nodeReq.offset) || eo.hands[0];
      S.ev = { status: eo.status, method: h.method, ev: h.ev, evBits: h.evBits, stdErr: h.stdErr, fallbackShare: h.fallbackShare, influence: eo.coverage ? eo.coverage.influence : null,
        maxActionFallbackShare: eo.coverage ? eo.coverage.maxActionFallbackShare : null, elapsedMs: eo.elapsedMs };
      S.evBits = h.evBits;
    }
  } finally {
    if (!o.keepState) { try { fs.rmSync(stateFile, { force: true }); } catch (e) { /* reported below */ } S.stateDeleted = !fs.existsSync(stateFile); }
  }
  finish(0);
}

if (require.main === module) main();
else module.exports = { pythonNotInstalled, findPython, pythonCandidates };   // 0.37.0 Milestone 6.5: for tests/python-detect-0370m65.test.cjs
