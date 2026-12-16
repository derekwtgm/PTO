'use strict';
// EightMax 5.37 package T (m66-design 8.1 item 3): the existing GPU self-tests and CPU vs GPU equity agreement.
// Device probes (doc.probes; NOT checks, never counted as a pass: they only say whether a device is present):
//   cuda-info      mwcli --cuda-info: is a CUDA device usable
//   opencl-info    mwcli --opencl-info: is an OpenCL GPU with double precision usable
// Agreement checks (doc.checks):
//   cuda-equity    mwcli --equity, device "both", the five cases of source/tools/validate_hardware.ps1 (heads-up, 3-, 6-,
//                  8-way preflop, 4-way flop): the GPU result must match the CPU result (gpuMatchesCpu, exact integer
//                  share units); the CPU equities are reported in every case
//   opencl-brhu    mwcli --selftest517 <validation/5.17/windows/brhu> <studies> <work> gpu: the exact heads-up best
//                  response on the OpenCL device against the CPU, bit for bit (checks G1 to G6)
//   gpu-test       EightMax --gpu-test (the desktop program's GPU river engine against its CPU engine; exit 2 = no GPU)
// Classes: PASS (a GPU ran and agreed), FAIL (a GPU ran and disagreed, a program failed, or the OpenCL device was
// usable but checks were skipped or untested), BLOCKED (no usable GPU of that kind: nothing about a GPU was tested;
// hosted CI runners have no GPU), NOT RUN (EightMax not given). Only PASS is a pass. A probe without output is a FAIL
// check "probes".
// Verdict: FAIL if any check FAIL; PASS if every check PASS; else BLOCKED if any BLOCKED; else NOT RUN.
// usage: node gpu-537.cjs --mwcli MWCLI [--eightmax EIGHTMAX] --out OUT.json --work DIR [--threads N]
// Exit status: 0 PASS, 1 FAIL, 3 BLOCKED or NOT RUN, 2 usage error.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const L = require('./lib-537.cjs');
const argv = process.argv.slice(2);
const ROOT = path.resolve(__dirname, '../../..');
const M = L.arg(argv, 'mwcli') && path.resolve(L.arg(argv, 'mwcli')), E = L.arg(argv, 'eightmax') && path.resolve(L.arg(argv, 'eightmax'));
const OUT = L.arg(argv, 'out') && path.resolve(L.arg(argv, 'out'));
const WORK = path.resolve(L.arg(argv, 'work', fs.mkdtempSync(path.join(os.tmpdir(), 'gpu537-'))));
if (!M || !OUT) { console.error('usage: node gpu-537.cjs --mwcli MWCLI [--eightmax EIGHTMAX] --out OUT.json --work DIR'); process.exit(2); }
const THREADS = Number(L.arg(argv, 'threads', Math.min(2, os.cpus().length)));
fs.mkdirSync(WORK, { recursive: true });
const run = (prog, args, timeout = 900000) => cp.spawnSync(prog, args.map(String), { cwd: WORK, encoding: 'utf8', maxBuffer: 1 << 26, timeout });
const say = (s) => process.stdout.write(s + '\n');
const doc = { format: 'eightmax-537-gpu', version: 2, tool: 'validation/5.37/T/gpu-537.cjs', design: 'm66-design 8.1 item 3', program: L.program(M), eightmax: E ? L.program(E) : null,
  machine: L.machine(M), probes: {}, checks: {}, started: new Date().toISOString() };
const set = (k, v) => { doc.checks[k] = v; say(`${k}: ${v.class}${v.reason ? ' (' + v.reason + ')' : ''}`); };
// device probes
const ci = run(M, ['--cuda-info']), cuda = L.lastJson(ci.stdout);
const oi = run(M, ['--opencl-info']), ocl = L.lastJson(oi.stdout);
const probe = (k, v) => { doc.probes[k] = v; say(`probe ${k}: ${v.result}`); };
probe('cuda-info', cuda ? { result: cuda.available ? 'device present' : 'no usable CUDA device: ' + cuda.reason, output: cuda } : { result: 'probe failed: no JSON output (exit ' + ci.status + ')' });
probe('opencl-info', ocl ? { result: ocl.usable ? 'device present' : 'no usable OpenCL GPU: ' + ocl.why, output: ocl } : { result: 'probe failed: no JSON output (exit ' + oi.status + ')' });
if (!cuda || !ocl) set('probes', { class: 'FAIL', reason: [!cuda && 'cuda-info', !ocl && 'opencl-info'].filter(Boolean).join(', ') + ' printed no JSON' });
// CUDA equity agreement (validate_hardware.ps1 cases)
const cases = [
  { name: 'heads-up preflop AA vs KK', hands: [[48, 49], [44, 45]], board: [] },
  { name: '3-way preflop', hands: [[48, 49], [44, 45], [40, 36]], board: [] },
  { name: '6-way preflop', hands: [[48, 49], [44, 45], [40, 36], [0, 5], [1, 9], [2, 30]], board: [] },
  { name: '8-way preflop', hands: [[48, 49], [44, 45], [40, 36], [0, 5], [1, 9], [2, 30], [3, 31], [20, 24]], board: [] },
  { name: '4-way flop', hands: [[48, 49], [44, 45], [40, 36], [0, 5]], board: [46, 30, 13] },
];
const eq = [];
for (const c of cases) {
  const f = path.join(WORK, 'equity.json'); fs.writeFileSync(f, JSON.stringify({ hands: c.hands, board: c.board, device: 'both', threads: THREADS, gpuMiB: 512 }));
  const r = run(M, ['--equity', f]), j = L.lastJson(r.stdout);
  eq.push(j ? { case: c.name, exit: r.status, boards: j.boards, cpuSeconds: j.cpuSeconds, cpuThreads: j.cpuThreads, equity: j.equity, shareUnits: j.shareUnits, gpuUsed: j.gpuUsed, gpuSeconds: j.gpuUsed ? j.gpuSeconds : null, gpuMatchesCpu: j.gpuMatchesCpu ?? null, gpuFallbackReason: j.gpuFallbackReason || null }
    : { case: c.name, exit: r.status, error: (r.stderr || '').slice(0, 300) });
}
const eqErr = eq.filter((e) => e.exit !== 0), eqGpu = eq.filter((e) => e.gpuUsed);
set('cuda-equity', { class: eqErr.length ? 'FAIL' : !eqGpu.length ? 'BLOCKED' : eqGpu.every((e) => e.gpuMatchesCpu === true) && eqGpu.length === eq.length ? 'PASS' : 'FAIL',
  reason: eqErr.length ? eqErr.length + ' equity runs failed' : !eqGpu.length ? 'the GPU was not used in any case (' + (eq[0] && eq[0].gpuFallbackReason) + '); CPU equities computed' : null,
  agreement: eqGpu.length ? eqGpu.map((e) => ({ case: e.case, gpuMatchesCpu: e.gpuMatchesCpu, speedup: e.gpuSeconds > 0 ? e.cpuSeconds / e.gpuSeconds : null })) : null, cases: eq });
// OpenCL: --selftest517 gpu
{
  const w = path.join(WORK, 'st517'); fs.rmSync(w, { recursive: true, force: true });
  const r = run(M, ['--selftest517', path.join(ROOT, 'validation/5.17/windows/brhu'), path.join(ROOT, 'studies'), w, 'gpu'], 1800000);
  const rep = fs.existsSync(path.join(w, 'selftest517.json')) ? JSON.parse(fs.readFileSync(path.join(w, 'selftest517.json'), 'utf8')) : null;
  const sum = rep ? { passed: rep.passed, failed: rep.failed, untested: rep.untested, skipped: rep.skipped, openclUsable: rep.openclDevice && rep.openclDevice.usable } : null;
  const incomplete = rep && sum.openclUsable && (rep.skipped > 0 || rep.untested > 0);
  const cls = !rep || r.status !== 0 || rep.failed > 0 || incomplete ? 'FAIL' : sum.openclUsable ? 'PASS' : 'BLOCKED';
  set('opencl-brhu', { class: cls, reason: cls === 'BLOCKED' ? 'no usable OpenCL GPU: the GPU checks of --selftest517 were skipped (' + (rep.openclDevice && rep.openclDevice.why) + ')'
    : cls === 'FAIL' ? (incomplete && r.status === 0 && rep.failed === 0 ? `OpenCL device usable but ${rep.skipped} checks skipped and ${rep.untested} untested` : 'exit ' + r.status + (rep ? ', ' + rep.failed + ' failed' : ', no report')) : null,
    exit: r.status, summary: sum, report: rep });
  fs.rmSync(w, { recursive: true, force: true });
}
// EightMax --gpu-test
if (E) {
  const r = run(E, ['--gpu-test'], 1800000), text = (r.stdout || '') + (r.stderr || '');
  const cls = r.status === 2 && /No usable GPU/.test(text) ? 'BLOCKED' : r.status === 0 && /PASS: the GPU engine agrees/.test(text) ? 'PASS' : 'FAIL';
  set('gpu-test', { class: cls, reason: cls === 'BLOCKED' ? (text.match(/No usable GPU: [^\n]*/) || [''])[0] : cls === 'FAIL' ? 'exit ' + r.status : null, exit: r.status, output: text.trim().split('\n').map((s) => s.trim()) });
} else set('gpu-test', { class: 'NOT RUN', reason: 'no --eightmax program given' });
const classes = Object.values(doc.checks).map((c) => c.class);
doc.counts = classes.reduce((a, c) => ((a[c] = (a[c] || 0) + 1), a), {});
doc.verdict = classes.includes('FAIL') ? 'FAIL' : classes.every((c) => c === 'PASS') ? 'PASS' : classes.includes('BLOCKED') ? 'BLOCKED' : 'NOT RUN';
doc.verdictRule = 'FAIL if any check failed; PASS only if every agreement check ran on a GPU and agreed; otherwise BLOCKED (no GPU: nothing about a GPU was tested) or NOT RUN; the device probes are not checks';
doc.finished = new Date().toISOString();
fs.rmSync(path.join(WORK, 'equity.json'), { force: true });
fs.writeFileSync(OUT, L.hidePaths(JSON.stringify(doc, null, 1), [[WORK, '<work>'], [ROOT, '<em537>/src'], [os.tmpdir(), '<tmp>'], [os.homedir(), '<home>']]) + '\n');
say(JSON.stringify({ verdict: doc.verdict, counts: doc.counts }));
process.exit(doc.verdict === 'PASS' ? 0 : doc.verdict === 'FAIL' ? 1 : 3);   // 3 = BLOCKED or NOT RUN (never a pass)
