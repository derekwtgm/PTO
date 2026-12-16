#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package M): GPU BENCHMARK with agreement checks (OFFLINE analysis only).
 *
 *   node tools/gpu-bench-0370m65.cjs --out DIR [--engine536 PATH] [--engine535 PATH] [--engines 5.36,5.35] [--eq-cases 24] [--eq-threads N]
 *        [--brhu-cases all|name,name] [--opencl-cpu] [--gpustress PATH] [--gpustress-threads N] [--no-gpustress] [--machine-note T]
 *
 * What the EightMax programs can compute on a GPU (read from the 5.35/5.36 source and docs; capabilities.features.gpu):
 *   A. `mwcli --equity` (CUDA): exact all-in equity by board enumeration, device cpu | gpu | both ("both" = hybrid check: the CUDA result
 *      and the CPU result side by side, gpuMatchesCpu). Agreement: per hand, the integer share units (840 / winners per board) must be
 *      equal BITWISE between CPU 1 thread, CPU N threads, CUDA, and an independent enumeration in JavaScript (tools/reference-games-0370m65.cjs
 *      eval7, no engine code) for every case with a flop, turn or river board.
 *   B. `mwcli --gain` method exact-hu with brDevice gpu | both (OpenCL, algorithm brhu-5.17-v1): the exact heads-up best response. Cases:
 *      the 12 studies of the solver's selftest517 (tests/fixtures/m65/perf/brhu, copied from validation/5.17/windows/brhu) trained with
 *      their recorded deals at 1 thread (state SHA-256 = reference.json), then exact-hu on the CPU at 1 thread, on the OpenCL device and
 *      with brDevice both. Agreement: policy value, best-response value and gain of both seats and NashConv BITWISE equal to the CPU and to
 *      the bits recorded on Linux (reference.json); with both, every device item repeated on the CPU (output `gpu`: itemsRepeatedOnCpu, itemsWithOtherBits 0).
 *      --opencl-cpu sets EM_BRHU_ALLOW_CPU_DEVICE=1 so that a CPU OpenCL implementation (pocl) is accepted: that run is labelled
 *      'OpenCL on CPU (pocl), not a GPU' and proves the OpenCL code path and its agreement, never GPU speed.
 *   C. gpustress (CUDA EV-engine stress of the solver: cpu reference, gpu / hybrid / auto workers, concurrent jobs, cancel, re-probe):
 *      run when the program is found next to mwcli or given by --gpustress; its own exit status and checks are recorded.
 *   D. NOT RUN by design: the GPU paths of the EightMax desktop host (HTTP server: /api/equity, the legacy heads-up solver's OpenCL river
 *      kernel, the /api/mw/gpu-status route) - this tool never starts a program that listens on a port. eqtime is not a GPU program (its
 *      own header: "It uses no GPU"). GPU training: capabilities.features.gpu.training is false in 5.36 (recorded; see the assessment in
 *      docs/PERFORMANCE-0.37.0-M6.5.md).
 *   E. CPU-only: a training with requestedDevice cpu completes and reports no GPU buffer (gpuBufferPeakBytes 0).
 * Writes gpu-bench.json and gpu-bench.md. Exit 0: every agreement check that ran held, the CPU-only check passed and no device path was
 * NOT RUN; 1: a check failed or a device path was NOT RUN (CUDA or OpenCL missing is reported, never counted as a pass); 2: usage.
 * Every engine run goes through analysis/mwcli-bridge.cjs. No GTO percentage anywhere. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const PC = require('./perf-common-0370m65.cjs'), MB = require('../analysis/mwcli-bridge.cjs');

const TOOL = 'tools/gpu-bench-0370m65.cjs', FORMAT = 'eightmax-workbench-gpu-bench';
const ROOT = PC.ROOT, BRHU_DIR = path.join(ROOT, 'tests', 'fixtures', 'm65', 'perf', 'brhu');
const DEFAULTS = Object.freeze({ eqCases: 24 });
const OPENCL_CPU_LABEL = 'OpenCL on CPU (pocl), not a GPU';
const POCL_ONE_THREAD = Object.freeze({ POCL_CPU_MAX_CU_COUNT: '1', POCL_MAX_PTHREAD_COUNT: '1', POCL_MAX_CPU_CU_COUNT: '1' });
const { r2, sha256 } = PC;

// ------------------------------------------------------------------------------------------------------------------- equity cases
/** Deterministic cases (LCG seed 65): players 2..6, boards 0/3/4/5 (preflop only with 2..3 players, to keep enumeration short). */
function equityCases(n) {
  let s = 65 >>> 0; const rnd = (k) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s % k; };
  const out = [];
  for (let i = 0; i < n; i++) {
    const boardLen = [0, 3, 4, 5][i % 4], players = boardLen === 0 ? 2 + (i % 2) : 2 + (i % 5);
    const deck = Array.from({ length: 52 }, (x, k) => k);
    const draw = () => deck.splice(rnd(deck.length), 1)[0];
    const hands = Array.from({ length: players }, () => [draw(), draw()]), board = Array.from({ length: boardLen }, draw);
    out.push({ id: 'eq' + String(i + 1).padStart(2, '0'), hands, board });
  }
  return out;
}
/** Independent enumeration (JavaScript, tools/reference-games eval7): share units per hand (840 / winners per board) and the board count. */
function jsEquity(c) {
  const RG = require('./reference-games-0370m65.cjs');
  const used = new Set(c.hands.flat().concat(c.board)), deck = Array.from({ length: 52 }, (x, k) => k).filter((k) => !used.has(k)), need = 5 - c.board.length;
  const units = new Array(c.hands.length).fill(0); let boards = 0;
  const rec = (start, b) => {
    if (b.length === 5) { boards++; const sc = c.hands.map((h) => RG.eval7(h.concat(b))); const best = Math.max(...sc), w = sc.filter((x) => x === best).length; sc.forEach((x, p) => { if (x === best) units[p] += 840 / w; }); return; }
    for (let k = start; k < deck.length; k++) { b.push(deck[k]); rec(k + 1, b); b.pop(); }
  };
  rec(0, c.board.slice());
  return { units, boards, need };
}

// ------------------------------------------------------------------------------------------------------------------- parts
async function devices(eng, openclCpu) {
  const cu = await eng.bridge.run(['--cuda-info'], { timeoutMs: 60000 }), oc = await eng.bridge.run(['--opencl-info'], { timeoutMs: 120000 });
  const parse = (r) => { if (!r.ok) return { error: r.code }; const p = MB.parseStrict(r.stdout); return p.ok ? p.value : { error: 'unparsable' }; };
  const out = { cuda: parse(cu), opencl: parse(oc) };
  if (openclCpu) { const o2 = await eng.bridge.run(['--opencl-info'], { timeoutMs: 120000, env: Object.assign({ EM_BRHU_ALLOW_CPU_DEVICE: '1' }, POCL_ONE_THREAD) }); out.openclAllowCpu = parse(o2); }
  return out;
}
async function equityPart(ctx, eng, o) {
  const cases = equityCases(o.eqCases), T = o.eqThreads, rows = [];
  for (const c of cases) {
    const row = { case: c.id, players: c.hands.length, board: c.board, hands: c.hands, runs: {} };
    for (const [k, dev, th] of [['cpu1', 'cpu', 1], ['cpuN', 'cpu', T], ['cuda', 'gpu', T], ['hybrid', 'both', T]]) {
      const dir = fs.mkdtempSync(path.join(ctx.workBase, 'eq-')), f = path.join(dir, 'eq.json');
      fs.writeFileSync(f, JSON.stringify({ hands: c.hands, board: c.board, device: dev, threads: th }));
      const r = await eng.bridge.run(['--equity', f], { timeoutMs: 600000, cwd: dir }); fs.rmSync(dir, { recursive: true, force: true });
      const p = r.ok ? MB.parseStrict(r.stdout) : null, v = p && p.ok ? p.value : null;
      row.runs[k] = v ? { ok: true, device: dev, threads: th, boards: v.boards, shareUnits: v.shareUnits, cpuSeconds: v.cpuSeconds, gpuSeconds: v.gpuSeconds, gpuUsed: v.gpuUsed === true, gpuMatchesCpu: v.gpuMatchesCpu, fallback: v.gpuFallbackReason || null, ms: r2(r.ms) }
        : { ok: false, code: r.code, message: String(r.message || '').slice(0, 200) };
    }
    if (c.board.length >= 3) { const j = jsEquity(c); row.runs.js = { ok: true, device: 'JavaScript enumeration (no engine code)', boards: j.boards, shareUnits: j.units }; }
    const ref = row.runs.cpu1, compared = [], diffs = [];
    for (const [k, v] of Object.entries(row.runs)) {
      if (k === 'cpu1' || !v.ok) continue;
      if ((k === 'cuda' || k === 'hybrid') && !v.gpuUsed) continue;   // CUDA not used: nothing of the GPU to compare
      compared.push(k);
      if (!ref.ok || v.boards !== ref.boards || JSON.stringify(v.shareUnits) !== JSON.stringify(ref.shareUnits)) diffs.push(k);
    }
    row.compared = compared; row.agree = ref.ok && diffs.length === 0; row.differences = diffs;
    row.cudaUsed = !!(row.runs.cuda.ok && row.runs.cuda.gpuUsed); row.cudaFallback = row.runs.cuda.ok ? row.runs.cuda.fallback : row.runs.cuda.code;
    rows.push(row);
  }
  return { what: 'mwcli --equity: CPU 1 thread (reference), CPU ' + T + ' threads, CUDA (device gpu), hybrid (device both), and a JavaScript enumeration for boards with 3..5 cards', agreementRule: 'per hand: integer share units bitwise equal (and the board count)', rows,
    cudaUsedCases: rows.filter((r) => r.cudaUsed).length, allAgree: rows.every((r) => r.agree), jsCompared: rows.filter((r) => r.compared.includes('js')).length };
}
function bitsOf(out) { if (!out || !Array.isArray(out.seats)) return null; return { seats: out.seats.map((s) => [s.policyValueBits, s.bestResponseValueBits, s.gainBits]), nashConvBits: out.nashConvBits || (Number.isFinite(out.nashConv) ? MB.bitsOf(out.nashConv) : null) }; }
async function brhuPart(ctx, eng, o) {
  const ref = JSON.parse(fs.readFileSync(path.join(BRHU_DIR, 'reference.json'), 'utf8'));
  const names = o.brhuCases && o.brhuCases !== 'all' ? o.brhuCases.split(',') : ref.cases.map((c) => c.name);
  // pocl on the CPU: one compute unit and one worker thread (the CPU OpenCL device must not use more CPUs than the run is allowed)
  const env = o.openclCpu ? Object.assign({ EM_BRHU_ALLOW_CPU_DEVICE: '1' }, POCL_ONE_THREAD) : {};
  const rows = [];
  for (const c of ref.cases.filter((x) => names.includes(x.name))) {
    const specText = fs.readFileSync(path.join(BRHU_DIR, c.spec), 'utf8'), dir = fs.mkdtempSync(path.join(ctx.workBase, 'br-')), sp = path.join(dir, 'spec.json'), st = path.join(dir, 's.state');
    fs.writeFileSync(sp, specText);
    const row = { case: c.name, deals: c.deals, rows: c.rows, items: c.items };
    const t = await eng.bridge.run([sp, String(c.deals), '1', st, '1024'], { timeoutMs: 1800000, cwd: dir, env: { EIGHTMAX_THREAD_CHOICE: 'fixed' } });
    if (!t.ok || !fs.existsSync(st)) { row.ok = false; row.code = t.code; rows.push(row); fs.rmSync(dir, { recursive: true, force: true }); continue; }
    row.stateSha256 = (await MB.sha256File(st)).sha256; row.stateMatchesReference = row.stateSha256 === c.stateSha256;
    const refBits = { seats: c.seats.map((s) => [s.policyValueBits, s.bestResponseValueBits, s.gainBits]), nashConvBits: c.nashConvBits };
    for (const [k, extra] of [['cpu', {}], ['opencl', { brDevice: 'gpu' }], ['both', { brDevice: 'both' }]]) {
      const req = Object.assign({ method: 'exact-hu', threads: 1 }, extra), rf = path.join(dir, k + '.req.json'); fs.writeFileSync(rf, JSON.stringify(req));
      const r = await eng.bridge.run(['--gain', sp, st, rf, '2048'], { timeoutMs: 1800000, cwd: dir, env });
      const p = r.ok ? MB.parseStrict(r.stdout) : null, v = p && p.ok ? p.value : null;
      if (!v) { row[k] = { ok: false, code: r.code, message: String(r.message || '').slice(0, 240) }; continue; }
      // the device block of the output (mwcli --gain exact-hu: `gpu` {device, isGpu, items, batches, itemsRepeatedOnCpu, itemsWithOtherBits})
      const b = bitsOf(v), eh = v.exactHu || {}, g = v.gpu && typeof v.gpu === 'object' ? v.gpu : null;
      row[k] = { ok: true, brDevice: v.brDevice, ms: r2(r.ms), elapsedMs: v.elapsedMs, bits: b, sameAsReference: JSON.stringify(b) === JSON.stringify(refBits),
        device: g ? g.device : null, isGpu: g ? g.isGpu === true : null, deviceItems: g ? g.items : 0, deviceBatches: g ? g.batches : 0, itemsRepeatedOnCpu: g ? g.itemsRepeatedOnCpu : null, itemsWithOtherBits: g ? g.itemsWithOtherBits : null,
        exactHu: Object.fromEntries(Object.entries(eh).filter(([kk, vv]) => typeof vv !== 'object')) };
    }
    row.cpuAgreesWithReference = !!(row.cpu && row.cpu.ok && row.cpu.sameAsReference);
    // the device must really have computed items (deviceItems > 0), its bits must equal the CPU's; with both, every item repeated on the CPU
    // must have the same bits (itemsWithOtherBits 0)
    row.openclRanOnDevice = !!(row.opencl && row.opencl.ok && row.opencl.deviceItems > 0);
    row.openclAgrees = row.openclRanOnDevice ? JSON.stringify(row.opencl.bits) === JSON.stringify(row.cpu && row.cpu.bits) : null;
    row.bothAgrees = row.both && row.both.ok && row.both.deviceItems > 0 ? JSON.stringify(row.both.bits) === JSON.stringify(row.cpu && row.cpu.bits) && row.both.itemsWithOtherBits === 0 : null;
    rows.push(row); fs.rmSync(dir, { recursive: true, force: true });
  }
  const ran = rows.filter((r) => r.openclRanOnDevice);
  return { what: 'mwcli --gain exact-hu (brhu-5.17-v1) on the CPU, the OpenCL device (brDevice gpu) and both', label: o.openclCpu ? OPENCL_CPU_LABEL : 'OpenCL GPU', agreementRule: 'policy value, best-response value and gain of both seats and NashConv bitwise equal (CPU = reference.json bits recorded on Linux; device = CPU)',
    rows, agreementBasis: 'aggregate bits compared by this tool (per seat policy value, best-response value, gain bits; NashConv bits); per-item agreement only from the engine\'s brDevice both report (itemsRepeatedOnCpu, itemsWithOtherBits)', openclRan: ran.length, openclAllAgree: ran.length ? ran.every((r) => r.openclAgrees === true && (r.bothAgrees !== false)) : null, cpuAllAgreeWithReference: rows.every((r) => r.cpuAgreesWithReference && r.stateMatchesReference) };
}
async function gpustressPart(ctx, eng, o) {
  const prog = o.gpustress || (['gpustress', 'gpustress.exe'].map((n) => path.join(path.dirname(eng.program), n)).find((p) => fs.existsSync(p)));
  if (!prog) return { ran: false, notRun: 'gpustress not found next to mwcli (' + path.dirname(eng.program) + ') and no --gpustress given' };
  const idn = await PC.identify(prog, ctx.workBase);
  const spec = path.join(BRHU_DIR, 'rg-hu-turn-compact.spec.json'), dir = fs.mkdtempSync(path.join(ctx.workBase, 'gs-')), st = path.join(dir, 's.state');
  const t = await eng.bridge.run([spec, '200000', '1', st, '512'], { timeoutMs: 600000, cwd: dir });
  if (!t.ok) { fs.rmSync(dir, { recursive: true, force: true }); return { ran: false, notRun: 'training the gpustress study failed: ' + t.code }; }
  const br = MB.create({ program: prog, workBase: ctx.workBase, appRoot: ROOT });
  const gsT = o.gpustressThreads || Math.min(8, os.cpus().length);
  const r = await br.run([spec, st, '2', String(gsT)], { timeoutMs: 1800000, cwd: dir });
  fs.rmSync(dir, { recursive: true, force: true });
  const p = r.stdout ? MB.parseStrict(r.stdout) : null;
  return { ran: true, program: prog, sha256: idn.sha256, build: idn.build, maxThreads: gsT, exitCode: r.exitCode, ok: r.ok, code: r.code, ms: r2(r.ms), output: p && p.ok ? p.value : null, stderr: String(r.stderr || '').slice(0, 400) };
}
async function cpuOnlyPart(ctx, eng) {
  const T = require('../src/solver-translate-535.js'), RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js');
  const rec = fs.readFileSync(path.join(ROOT, 'examples', 'solver-analysis', 'hands', 'first-integration-bb-vs-co-open-2.5.jsonl'), 'utf8').split('\n').filter(Boolean)[0];
  const t = T.translate(HR.decisionPoint(RH.parseJsonl(rec).records[0], 7), {});
  const r = await eng.bridge.train({ specText: JSON.stringify(t.spec) }, { deals: 20000, threads: 1, memMiB: 1024, timeoutMs: 600000 });
  const i = r.info || {};
  return { ok: !!(r.ok && i.requestedDevice === 'cpu' && i.gpuBufferPeakBytes === 0), spec: 'first-integration, 20,000 deals, 1 thread, spec device ' + t.spec.device, requestedDevice: i.requestedDevice, devicePath: i.devicePath, gpuBufferPeakBytes: i.gpuBufferPeakBytes, stateSha256: r.stateSha256 || null, code: r.ok ? null : r.code };
}

async function runBench(opts) {
  const o = Object.assign({ eqCases: DEFAULTS.eqCases, eqThreads: Math.min(8, os.cpus().length) }, opts || {}), log = o.log || (() => {});
  const rep = { format: FORMAT, version: 1, createdBy: { workbench: require('../src/solver-analysis-result.js').WORKBENCH_CURRENT, tool: TOOL }, offlineOnly: true, gtoClaim: false, accuracyVerified: false, createdAt: new Date().toISOString(),   // 0.37.0 Milestone 6.6: the running Workbench (was the literal 0.37.0-m6.5)
    machine: PC.machineInfo(o.machineNote), conditionsAtStart: await PC.conditions(1000), parameters: { eqCases: o.eqCases, eqThreads: o.eqThreads, openclCpu: !!o.openclCpu, poclEnv: o.openclCpu ? POCL_ONE_THREAD : null, brhuCases: o.brhuCases || 'all', gpustressThreads: o.gpustressThreads || Math.min(8, os.cpus().length) },
    engines: [], perEngine: [], notRunByDesign: ['GPU paths of the EightMax desktop host (HTTP server): never started by this tool (no program that listens on a port)', 'eqtime: not a GPU program (its header: it uses no GPU)'],
    notRun: [], checks: [] };
  const workBase = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-gpu-')); PC.removeOnExit(workBase); const ctx = { workBase };
  try {
    const engs = await PC.locateEngines({ engines: o.engines || '5.36,5.35', engine536: o.engine536, engine535: o.engine535, workBase, env: o.env });
    for (const e of engs) { rep.engines.push(Object.assign({}, e)); if (e.ok) e.bridge = MB.create({ program: e.program, workBase, appRoot: ROOT }); else rep.notRun.push('EightMax ' + e.id + ': ' + e.code); }
    for (const eng of engs.filter((e) => e.ok)) {
      const pe = { engine: eng.id, build: eng.build };
      pe.devices = await devices(eng, o.openclCpu); log(eng.id + ' devices: cuda ' + JSON.stringify(pe.devices.cuda.available) + ', opencl usable ' + pe.devices.opencl.usable + (o.openclCpu ? ', with pocl ' + (pe.devices.openclAllowCpu && pe.devices.openclAllowCpu.usable) : ''));
      pe.cpuOnly = await cpuOnlyPart(ctx, eng); log(eng.id + ' cpu-only training: ' + pe.cpuOnly.ok);
      pe.equity = await equityPart(ctx, eng, o); log(eng.id + ' equity: ' + pe.equity.rows.length + ' cases, all agree ' + pe.equity.allAgree + ', CUDA used in ' + pe.equity.cudaUsedCases);
      pe.brhu = await brhuPart(ctx, eng, o); log(eng.id + ' exact-hu: ' + pe.brhu.rows.length + ' cases, OpenCL ran ' + pe.brhu.openclRan + ', agree ' + pe.brhu.openclAllAgree + ', CPU = reference ' + pe.brhu.cpuAllAgreeWithReference);
      pe.gpustress = o.noGpustress ? { ran: false, notRun: '--no-gpustress' } : await gpustressPart(ctx, eng, o); log(eng.id + ' gpustress: ' + (pe.gpustress.ran ? 'exit ' + pe.gpustress.exitCode : pe.gpustress.notRun));
      rep.perEngine.push(pe);
      const cudaAvail = pe.devices.cuda && pe.devices.cuda.available === true;
      rep.checks.push({ check: eng.id + ': CPU-only training (device cpu) works and uses no GPU buffer', ok: pe.cpuOnly.ok });
      rep.checks.push({ check: eng.id + ': equity per hand bitwise equal on every device that ran (CPU 1 / N threads, JavaScript enumeration' + (cudaAvail ? ', CUDA, hybrid' : '') + ')', ok: pe.equity.allAgree, detail: pe.equity.rows.filter((r) => !r.agree).map((r) => r.case + ':' + r.differences.join('/')).join(' ') || pe.equity.rows.length + ' cases, ' + pe.equity.jsCompared + ' with the JavaScript enumeration' });
      if (!cudaAvail || pe.equity.cudaUsedCases === 0) { rep.notRun.push(eng.id + ': CUDA equity (' + (pe.devices.cuda.reason || 'no CUDA device') + ') - PC test'); rep.checks.push({ check: eng.id + ': CUDA equity agreement', ok: false, notRun: true, detail: pe.devices.cuda.reason || 'no CUDA device' }); }
      else rep.checks.push({ check: eng.id + ': CUDA and hybrid equity = CPU in every case', ok: pe.equity.rows.every((r) => !r.cudaUsed || (r.compared.includes('cuda') && !r.differences.includes('cuda'))) });
      rep.checks.push({ check: eng.id + ': exact-hu on the CPU = the bits recorded on Linux (reference.json), states = recorded SHA-256', ok: pe.brhu.cpuAllAgreeWithReference });
      // review finding M1-R9: this tool compares the AGGREGATE bits (per seat: policy value, best-response value, gain; NashConv); the
      // per-item comparison is the engine's own (brDevice both: every device item repeated on the CPU, itemsWithOtherBits 0)
      if (pe.brhu.openclRan) rep.checks.push({ check: eng.id + ': exact-hu OpenCL (' + pe.brhu.label + ') and both: aggregate bits (per seat policy value, best-response value, gain; NashConv) = CPU in every case, and with both the engine\'s per-item repeat on the CPU reports 0 items with other bits', ok: pe.brhu.openclAllAgree === true, detail: pe.brhu.openclRan + ' of ' + pe.brhu.rows.length + ' cases ran on the device; per hand: not compared by this tool' });
      else { rep.notRun.push(eng.id + ': OpenCL exact-hu (no usable OpenCL device' + (o.openclCpu ? '' : '; --opencl-cpu not given') + ')'); rep.checks.push({ check: eng.id + ': OpenCL exact-hu agreement', ok: false, notRun: true }); }
      if (!pe.gpustress.ran) rep.notRun.push(eng.id + ': gpustress (' + pe.gpustress.notRun + ')');
      else rep.checks.push({ check: eng.id + ': gpustress exit 0 (its own checks)' + (cudaAvail ? '' : ' - without a CUDA device: functional only'), ok: pe.gpustress.ok === true, notRun: !cudaAvail && pe.gpustress.ok !== true, detail: 'exit ' + pe.gpustress.exitCode });
    }
  } finally { fs.rmSync(workBase, { recursive: true, force: true }); rep.workBaseRemoved = !fs.existsSync(workBase); rep.conditionsAtEnd = await PC.conditions(1000); }
  rep.result = rep.checks.length && rep.checks.every((c) => c.ok) ? 'PASS' : rep.checks.some((c) => !c.ok && !c.notRun) ? 'FAIL' : 'NOT RUN (device paths missing; every check that ran passed)';
  return rep;
}

const f = (x) => (x === null || x === undefined ? '-' : typeof x === 'number' ? x.toLocaleString('en-US', { maximumFractionDigits: 4 }) : String(x));
function renderMarkdown(rep) {
  const L = [], m = rep.machine;
  L.push('# GPU benchmark - EightMax Test Workbench ' + ((rep.createdBy && rep.createdBy.workbench) || '0.37.0') + ' (OFFLINE analysis)', '', 'Tool `' + TOOL + '`, ' + rep.createdAt + '. Machine: ' + m.description + ' - ' + m.cpuModel + ', ' + m.logicalCpus + ' logical CPUs, ' + m.platform + '. Load at start ' + f(rep.conditionsAtStart.loadAvg1) + '.', '');
  for (const pe of rep.perEngine) {
    L.push('## EightMax ' + pe.engine + ' (' + pe.build + ')', '', '- CUDA: `' + JSON.stringify(pe.devices.cuda) + '`', '- OpenCL: `' + JSON.stringify(pe.devices.opencl) + '`');
    if (pe.devices.openclAllowCpu) L.push('- OpenCL with EM_BRHU_ALLOW_CPU_DEVICE=1 (' + OPENCL_CPU_LABEL + '): `' + JSON.stringify(pe.devices.openclAllowCpu) + '`');
    L.push('- CPU-only training: ' + (pe.cpuOnly.ok ? 'PASS' : 'FAIL') + ' (' + pe.cpuOnly.spec + '; requestedDevice ' + pe.cpuOnly.requestedDevice + ', gpuBufferPeakBytes ' + pe.cpuOnly.gpuBufferPeakBytes + ', path "' + pe.cpuOnly.devicePath + '")', '');
    L.push('### Equity (' + pe.equity.agreementRule + ')', '', '| case | players | board | boards | CPU 1 thread s | CPU N threads s | CUDA used | CUDA s | hybrid | compared with | agree |', '|---|---|---|---|---|---|---|---|---|---|---|');
    for (const r of pe.equity.rows) L.push('| ' + [r.case, r.players, r.board.length, f(r.runs.cpu1.boards), f(r.runs.cpu1.cpuSeconds), f(r.runs.cpuN.cpuSeconds), r.cudaUsed, r.cudaUsed ? f(r.runs.cuda.gpuSeconds) : 'NOT RUN (' + f(r.cudaFallback) + ')', r.runs.hybrid.ok && r.runs.hybrid.gpuUsed ? 'gpuMatchesCpu ' + r.runs.hybrid.gpuMatchesCpu : 'NOT RUN', r.compared.join(', '), r.agree].join(' | ') + ' |');
    L.push('', '### Exact heads-up best response (' + pe.brhu.label + '; ' + pe.brhu.agreementRule + ')', '', '| case | deals | state = recorded | CPU ms | CPU = recorded bits | device | device ms | device items / batches | device = CPU | both: repeated on CPU / other bits | both = CPU |', '|---|---|---|---|---|---|---|---|---|---|---|');
    for (const r of pe.brhu.rows) L.push('| ' + [r.case, f(r.deals), r.stateMatchesReference, r.cpu && r.cpu.ok ? f(r.cpu.ms) : '-', r.cpuAgreesWithReference, r.opencl && r.opencl.ok ? f(r.opencl.device) + (r.opencl.isGpu ? ' (GPU)' : ' (not a GPU)') : '-', r.opencl && r.opencl.ok ? f(r.opencl.ms) : 'NOT RUN ' + f(r.opencl && r.opencl.code), r.opencl && r.opencl.ok ? f(r.opencl.deviceItems) + ' / ' + f(r.opencl.deviceBatches) : '-', f(r.openclAgrees), r.both && r.both.ok ? f(r.both.itemsRepeatedOnCpu) + ' / ' + f(r.both.itemsWithOtherBits) : '-', f(r.bothAgrees)].join(' | ') + ' |');
    L.push('', '### gpustress', '', pe.gpustress.ran ? '- program `' + pe.gpustress.program + '` (' + pe.gpustress.build + ', `' + pe.gpustress.sha256 + '`): exit ' + pe.gpustress.exitCode + ', ' + pe.gpustress.ms + ' ms; checks: `' + JSON.stringify(pe.gpustress.output && (pe.gpustress.output.checks || pe.gpustress.output.summary || null)).slice(0, 1500) + '`' : '- NOT RUN: ' + pe.gpustress.notRun, '');
  }
  L.push('## Not run by design', ''); for (const n of rep.notRunByDesign) L.push('- ' + n);
  L.push('', '## Checks', ''); for (const c of rep.checks) L.push('- ' + (c.ok ? 'PASS' : c.notRun ? 'NOT RUN' : 'FAIL') + ': ' + c.check + (c.detail ? ' (' + c.detail + ')' : ''));
  L.push('', '## Not run', ''); if (!rep.notRun.length) L.push('- nothing'); for (const n of rep.notRun) L.push('- ' + n);
  L.push('', 'Result: **' + rep.result + '**.');
  return L.join('\n') + '\n';
}

async function main(argv) {
  let a; try { a = PC.parseArgs(argv, ['openclCpu', 'noGpustress']); } catch (e) { process.stderr.write(e.message + '\n'); return 2; }
  if (a.report) { process.stdout.write(renderMarkdown(JSON.parse(fs.readFileSync(a.report, 'utf8')))); return 0; }
  if (!a.out) { process.stderr.write('gpu-bench: --out DIR is required\n'); return 2; }
  const out = path.resolve(a.out); if (out === ROOT || out.startsWith(ROOT + path.sep)) { process.stderr.write('--out must be outside the application folder\n'); return 2; }
  const o = { engines: a.engines, engine536: a.engine536, engine535: a.engine535, eqCases: a.eqCases ? Number(a.eqCases) : DEFAULTS.eqCases, eqThreads: a.eqThreads ? Number(a.eqThreads) : Math.min(8, os.cpus().length),
    brhuCases: a.brhuCases, openclCpu: !!a.openclCpu, gpustress: a.gpustress ? path.resolve(a.gpustress) : null, gpustressThreads: a.gpustressThreads ? Number(a.gpustressThreads) : null, noGpustress: !!a.noGpustress, machineNote: a.machineNote };
  if (!Number.isSafeInteger(o.eqCases) || o.eqCases < 1 || o.eqCases > 200 || !Number.isSafeInteger(o.eqThreads) || o.eqThreads < 1 || o.eqThreads > 256) { process.stderr.write('bad --eq-cases / --eq-threads\n'); return 2; }
  fs.mkdirSync(out, { recursive: true });
  const log = (s) => { const l = new Date().toISOString() + ' ' + s; process.stdout.write(l + '\n'); fs.appendFileSync(path.join(out, 'gpu-bench.log'), l + '\n'); };
  let rep; try { rep = await runBench(Object.assign(o, { log })); } catch (e) { log('ERROR ' + e.stack); return 2; }
  fs.writeFileSync(path.join(out, 'gpu-bench.json'), JSON.stringify(rep, null, 1)); fs.writeFileSync(path.join(out, 'gpu-bench.md'), renderMarkdown(rep));
  log('RESULT ' + rep.result); return rep.result === 'PASS' ? 0 : 1;
}
module.exports = Object.freeze({ TOOL, FORMAT, OPENCL_CPU_LABEL, equityCases, jsEquity, bitsOf, runBench, renderMarkdown, main });
if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; });
