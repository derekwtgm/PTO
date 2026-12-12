// EightMax 5.29: the three-way check for the user's PC (plan-5.29.json items 7, 8 and 9), resumable: every finished
// flop is kept and a rerun goes on where it stopped.
//   node pc529.js <work-dir> <mwcli> [quick]
//   prep    the specs of the eight pots of plan item 7 on their 32 flops (kit529/flops.json: set F for the fit pots,
//           set H for the held-out pots), from the shipped 5.18 charts
//   solve   256 flop solves of method three-5.29-v1 with amendment 1 of the plan (100,000,000 sampled deals, a saved
//           half at 50,000,000, per-deal action streams; per-hand values of the first seat to act at 1,000 samples),
//           J = max(1, min(6, floor(N / 2))) at a time with floor(N / J) threads each (N: the thread limit,
//           tools/threadlimit-lib.ps1); with per-deal streams a solve trains on its threads and its result does not
//           depend on how many it has
//   report  P29, C7, F8, H8, S9 and the SB range change (pf529.js report): three-report-5.29.json, three-range-change.json,
//           summary.txt
// "quick" (the hosted Windows check and -Quick): pot 1 on one flop at 200,000 deals, 200 samples, and the report of
// the six-max 25 bb chart only. A quick run is a trial of the program, never a result.
'use strict';
const fs = require('fs'), path = require('path');
const [work, mw, mode] = process.argv.slice(2), quick = mode === 'quick', kit = path.join(__dirname, 'kit529');
if (!work || !mw) { console.error('usage: node pc529.js <work-dir> <mwcli> [quick]'); process.exit(2); }
const pf = require('./pf529.js');
fs.mkdirSync(work, { recursive: true });
const log = (s) => { const line = new Date().toISOString().slice(0, 19).replace('T', ' ') + '  ' + s; console.log(line); fs.appendFileSync(path.join(work, 'progress.log'), line + '\n'); };
const step = async (name, fn) => { const m = path.join(work, 'steps', name + '.done'); if (fs.existsSync(m)) return; log('start ' + name); const t0 = Date.now(); await fn(); fs.mkdirSync(path.dirname(m), { recursive: true }); fs.writeFileSync(m, String((Date.now() - t0) / 1000)); log('done  ' + name + ' (' + ((Date.now() - t0) / 60000).toFixed(1) + ' min)'); };
const LIMIT = +process.env.EIGHTMAX_THREADS || require('os').cpus().length;
const JOBS = Math.max(1, Math.min(6, Math.floor(LIMIT / 2))), THREADS = Math.max(1, Math.floor(LIMIT / JOBS));
// the runtime estimate before the first flop starts from a measurement on the user's PC: in 5.26 its three-way solves of
// the same engine (100,000,000 deals of a flop on one thread, then the values) took about 24 minutes a flop, three at a
// time (release-5.26/pc-results). With per-deal streams 2 threads train about 1.7 times as fast as one (development
// machine, CONVERGENCE-5.29.md amendment 1). The upper end allows twice that; the measured estimate follows every flop.
const PC526_SECONDS_PER_FLOP_1T = 1440, TWO_THREAD_SPEEDUP = 1.7;
(async () => {
  log('EightMax 5.29 PC run in ' + work + (quick ? ' (quick trial: not a result)' : '') + ', mwcli ' + mw);
  log('thread limit ' + LIMIT + (process.env.EIGHTMAX_THREADS ? '' : ' (all logical processors: no limit set)') + ': ' + JOBS + ' flop solve(s) at a time with ' + THREADS + ' thread(s) each');
  fs.copyFileSync(path.join(kit, 'flops.json'), path.join(work, 'flops.json'));
  await step('prep', () => pf.prep(work, path.join(work, 'flops.json'), quick));
  const todo = pf.POTS.reduce((a, p) => { const d = path.join(work, 'pot-' + p.p), mf = path.join(d, 'meta.json'); if (!fs.existsSync(mf)) return a; return a + JSON.parse(fs.readFileSync(mf, 'utf8')).flops.filter((_, f) => !fs.existsSync(path.join(d, 'ev-' + f + '-full.json'))).length; }, 0);
  if (!quick && todo) { const lo = todo * PC526_SECONDS_PER_FLOP_1T / (THREADS >= 2 ? TWO_THREAD_SPEEDUP : 1) / JOBS / 3600, hi = 2 * lo; log('runtime estimate for the ' + todo + ' flop solves left: about ' + lo.toFixed(1) + ' to ' + hi.toFixed(1) + ' hours (from the 5.26 three-way solves on the PC that sent its results: about 24 minutes a flop on one thread; not yet measured for this run; the measured estimate follows every finished flop)'); }
  await step('solve', () => pf.run(work, mw, { deals: quick ? 200000 : pf.DEALS, jobs: JOBS, threads: THREADS, samples: quick ? 200 : pf.SAMPLES, log }));
  await step('report', () => { const o = pf.report(work, quick, log); log('C7 ' + o.C7.verdict + '; S9 ' + o.S9.verdict); });
  log('FINISHED');
})().catch(e => { log('FAILED: ' + (e.stack || e)); process.exit(1); });
