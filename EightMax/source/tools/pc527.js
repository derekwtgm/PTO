// EightMax 5.27: the run for the user's PC (plan-5.27.json items 12 and 14), resumable: every finished step is kept.
//   node pc527.js <work-dir> <mwcli> [quick]
//   calibrate  rg-hu-flop, seed 5201, both arms, 2,000,000 deals with each trainer, nothing else running: the seconds a
//              deal of each trainer on this PC (item 14, R14_3 compares the trainers at equal time on one machine)
//   item 14    the rbes trainer, seeds 5201-5205, rungs 10M, 40M, 140M and 440M deals (each continues the previous state),
//              NashConv of R in the raked game, of P translated into it, of P in its own game (method exact-hu)
//   item 11    (after item 12) the limped pot 'SB Limp, BB Check' of chart6-100-g1 on the 16 flops of EM.flopSubset(16),
//              ONE flop solve at a time (a solve of this pot reached 7 GB on the development machine; two at a time were
//              killed by its 14.3 GB memory limit, amendment 4): the measurement (the development machine did not finish it)
//   item 12    'BTN Raise 2.5, BB Call' of the 5.20 chart chart6-100-g1 (kit527/refs.json): rule P0, then the 164 flops
//              of plan-5.26.json (kit527/flops.json) solved 6 at a time with the C5 tree and the 5.20 stop rule, fits A and
//              B, and rule R12_1 on the 64 held-out flops
// Item 14 runs 5 seeds at a time (one thread each) beside the 6 flop solves of item 12.
// "quick" (the hosted Windows check): calibration with 200,000 deals, one seed to 1M deals, rule P0 and one flop solve.
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const [work, mw, mode] = process.argv.slice(2), quick = mode === 'quick', kit = path.join(__dirname, 'kit527');
if (!work || !mw) { console.error('usage: node pc527.js <work-dir> <mwcli> [quick]'); process.exit(2); }
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
const pf = require('./pf527.js'), p526 = require('./pf526.js'), games = require('./games517.js');
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1));
fs.mkdirSync(work, { recursive: true });
const log = (s) => { const line = new Date().toISOString().slice(0, 19).replace('T', ' ') + '  ' + s; console.log(line); fs.appendFileSync(path.join(work, 'progress.log'), line + '\n'); };
const step = async (name, fn) => { const m = path.join(work, 'steps', name + '.done'); if (fs.existsSync(m)) return; log('start ' + name); const t0 = Date.now(); await fn(); fs.mkdirSync(path.dirname(m), { recursive: true }); fs.writeFileSync(m, String((Date.now() - t0) / 1000)); log('done  ' + name + ' (' + ((Date.now() - t0) / 60000).toFixed(1) + ' min)'); };
const run = (args) => new Promise((res, rej) => cp.execFile(mw, args.map(String), { maxBuffer: 1 << 28, env: { ...process.env, EIGHTMAX_THREAD_CHOICE: 'fixed' } }, (e, so, se) => (e ? rej(new Error('mwcli ' + args.join(' ') + ': ' + (se || e.message))) : res(so))));

// 5.28 (plan-5.28.json item 5): the thread limit of the launcher (EIGHTMAX_THREADS, set by tools\threadlimit-lib.ps1).
// Item 14 runs min(5, max(1, floor(N / 2))) seeds at a time (one thread each) and item 12 min(6, max(1, N - those))
// flop solves at a time (one thread each): together at most N, or 2 when N is 1. N = 12 or more gives the 5 and 6 of 5.27.
const LIMIT = +process.env.EIGHTMAX_THREADS || require('os').cpus().length;
const LANES = Math.min(5, Math.max(1, Math.floor(LIMIT / 2))), SOLVES = Math.min(6, Math.max(1, LIMIT - LANES));
async function pool(items, n, fn) { let k = 0; const worker = async () => { while (k < items.length) { const x = items[k++]; await fn(x); } }; await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker)); }
// ---------------- item 14 ----------------
const RQ = { method: 'exact-hu', threads: 1, timeLimitMs: 3600000, memoryMiB: 4096, fallback: 'uniform' };
function specs(dir, seed, trainer) {
  const spec = games.spec('rg-hu-flop', 'exact', seed), { studyId, ...plain0 } = spec, x = trainer === 'rbes' ? { estimator: 'rbes' } : {};
  const plain = { ...plain0, trainingStreams: 'philox64', ...x };
  W(path.join(dir, 'p.json'), plain);
  W(path.join(dir, 'a.json'), { ...plain, protocol: 5, baseProtocol: spec.protocol, cash: { model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 1 } } });
  W(path.join(dir, 'rq.json'), RQ);
}
async function rungs(seed, trainer, list) {
  const dir = path.join(work, 'c14', seed + '-' + trainer); fs.mkdirSync(dir, { recursive: true }); specs(dir, seed, trainer);
  const f = (n) => path.join(dir, n), sumF = f('summary.json'), sum = fs.existsSync(sumF) ? J(sumF) : { seed, trainer, rungs: [] };
  let prev = 0;
  for (const b of list) {
    if (sum.rungs.some(r => r.deals === b * 1e6)) { prev = b; continue; }
    const step1 = Math.round((b - prev) * 1e6), inP = prev ? [f('p-' + prev + '.state')] : [], inA = prev ? [f('a-' + prev + '.state')] : [];
    let t = Date.now(); await run([f('p.json'), step1, 1, f('p-' + b + '.state'), 4096, ...inP]); const sP = (Date.now() - t) / 1000;
    t = Date.now(); await run([f('a.json'), step1, 1, f('a-' + b + '.state'), 4096, ...inA]); const sA = (Date.now() - t) / 1000;
    const ra = JSON.parse(await run(['--gain', f('a.json'), f('a-' + b + '.state'), f('rq.json'), 4096]));
    await run(['--translate', f('p.json'), f('p-' + b + '.state'), f('a.json'), f('pa.state'), 'nearest', 3072]);
    const rpa = JSON.parse(await run(['--gain', f('a.json'), f('pa.state'), f('rq.json'), 4096]));
    const rpp = JSON.parse(await run(['--gain', f('p.json'), f('p-' + b + '.state'), f('rq.json'), 4096]));
    sum.rungs.push({ deals: b * 1e6, rakedInA: ra.nashConv, plainInA: rpa.nashConv, plainInP: rpp.nashConv, secondsR: sA, secondsP: sP });
    W(sumF, sum);
    if (prev) { fs.rmSync(f('p-' + prev + '.state'), { force: true }); fs.rmSync(f('a-' + prev + '.state'), { force: true }); }
    fs.rmSync(f('pa.state'), { force: true });
    log('item 14 seed ' + seed + ' ' + trainer + ' ' + b + 'M: raked ' + ra.nashConv.toFixed(5) + ', plain in raked ' + rpa.nashConv.toFixed(5) + ', plain ' + rpp.nashConv.toFixed(5) + ' (' + ((sA + sP) / 60).toFixed(1) + ' min training)');
    prev = b;
  }
}
async function calibrate(deals) {
  const out = {};
  for (const tr of ['default', 'rbes']) {
    const dir = path.join(work, 'c14', 'calibrate-' + tr); fs.mkdirSync(dir, { recursive: true }); specs(dir, 5201, tr); out[tr] = {};
    for (const arm of ['p', 'a']) { const t = Date.now(); await run([path.join(dir, arm + '.json'), deals, 1, path.join(dir, arm + '.state'), 4096]); out[tr][arm] = (Date.now() - t) / 1000 / deals; fs.rmSync(path.join(dir, arm + '.state'), { force: true }); }
  }
  W(path.join(work, 'c14', 'calibration.json'), { deals, secondsPerDeal: out, note: 'one thread, nothing else running' });
  log('calibration: seconds per million deals ' + JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { p: +(v.p * 1e6).toFixed(2), a: +(v.a * 1e6).toFixed(2) }]))));
}

// ---------------- item 12 ----------------
async function cash() {
  const dir = path.join(work, 'c12'); fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(path.join(kit, 'refs.json'), path.join(dir, 'refs.json'));
  const flops = path.join(kit, 'flops.json');
  await step('c12-P0', () => p526.check(dir));
  if (quick) { await step('c12-one-flop', () => pf.cashsolve(dir, flops, ['A'], 1, 1)); return; }
  await step('c12-solve', () => pf.cashsolve(dir, flops, ['A', 'B', 'H'], SOLVES));
  await step('c12-compare', () => { pf.cashfit(dir, flops, 'A'); pf.cashfit(dir, flops, 'B'); pf.cashcompare(dir, flops); });
}

(async () => {
  log('EightMax 5.27 PC run in ' + work + (quick ? ' (quick)' : '') + ', mwcli ' + mw);
  log('thread limit ' + LIMIT + (process.env.EIGHTMAX_THREADS ? '' : ' (all logical processors: no limit set)') + ': item 14 ' + LANES + ' seed(s) at a time, item 12 ' + SOLVES + ' flop solve(s) at a time');
  await step('c14-calibrate', () => calibrate(quick ? 200000 : 2000000));
  const seeds = quick ? [5201] : [5201, 5202, 5203, 5204, 5205], list = quick ? [0.5, 1] : [10, 40, 140, 440];
  const c14 = step('c14-rbes', () => pool(seeds, LANES, s => rungs(s, 'rbes', list)));
  const c12 = cash().then(() => quick ? null : step('c11-limped', () => new Promise((res, rej) => {
    const out = path.join(work, 'c11-limped'); fs.mkdirSync(out, { recursive: true });
    const chart = path.join(__dirname, '../../validation/5.20/c5/chart6-100-g1.json');
    const p = cp.spawn(process.execPath, [path.join(__dirname, 'pf520.js'), 'flopstudy', chart, 'SB Limp, BB Check', '16', out, '--jobs', '1'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const lf = path.join(out, 'run.log'); let part = '';
    p.stdout.on('data', d => { fs.appendFileSync(lf, d); part += d; const lines = part.split('\n'); part = lines.pop(); for (const l of lines) if (/^\s+f\d{3} /.test(l)) log('item 11 limped pot, flop ' + l.trim() + ' (16 flops, one at a time)'); });   // 5.28: progress in the window
    p.stderr.on('data', d => fs.appendFileSync(lf, d));
    p.on('close', (c) => (c === 0 ? res() : rej(new Error('the limped-pot study failed (exit ' + c + '); see ' + lf))));
  })));
  const res = await Promise.allSettled([c14, c12]);
  for (const r of res) if (r.status === 'rejected') throw r.reason;
  log('FINISHED');
})().catch(e => { log('FAILED: ' + (e.stack || e)); process.exit(1); });
