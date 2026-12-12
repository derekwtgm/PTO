// EightMax 5.32: the three-way test for the user's PC (plan-5.32.json part3_threeway), in the form of the 5.29 kit
// (tools/pc529.js); resumable: every finished flop is kept and a rerun goes on where it stopped.
//   node pc532t.js <work-dir> <mwcli> [quick]
//   prep    the specs of the eight test pots (tools/kit532t/pots.json, picked by the plan's rule) on the 32 test flops
//           (tools/kit532t/flops.json, seed 5320001), from the shipped 5.18 charts
//   solve   256 flop solves of method three-5.29-v1 with amendment 1 of plan-5.29.json (tools/pf529.js run, unchanged:
//           100,000,000 sampled deals, a saved half at 50,000,000, per-deal action streams; per-hand values of the first
//           seat to act at 1,000 samples), J = max(1, min(6, floor(N / 2))) at a time with floor(N / J) threads each
//   report  P532 and H532 (tools/pf532t.js report): threeway-report-5.32.json, summary.txt
// "quick" (the hosted Windows check, Wine and -Quick): pot 1 on one flop at 200,000 deals, 200 samples, P532 on the
// six-max 25 bb chart only, NO VERDICT. A quick run is a trial of the program, never a result.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const [work, mw, mode] = process.argv.slice(2), quick = mode === 'quick', kit = path.join(__dirname, 'kit532t');
if (!work || !mw) { console.error('usage: node pc532t.js <work-dir> <mwcli> [quick]'); process.exit(2); }
const pf = require('./pf529.js'), pt = require('./pf532t.js');
fs.mkdirSync(work, { recursive: true });
const log = (s) => { const line = new Date().toISOString().slice(0, 19).replace('T', ' ') + '  ' + s; console.log(line); fs.appendFileSync(path.join(work, 'progress.log'), line + '\n'); };
const step = async (name, fn) => { const m = path.join(work, 'steps', name + '.done'); if (fs.existsSync(m)) return; log('start ' + name); const t0 = Date.now(); await fn(); fs.mkdirSync(path.dirname(m), { recursive: true }); fs.writeFileSync(m, String((Date.now() - t0) / 1000)); log('done  ' + name + ' (' + ((Date.now() - t0) / 60000).toFixed(1) + ' min)'); };
const LIMIT = +process.env.EIGHTMAX_THREADS || require('os').cpus().length;
const JOBS = Math.max(1, Math.min(6, Math.floor(LIMIT / 2))), THREADS = Math.max(1, Math.floor(LIMIT / JOBS));
// the estimate before the first flop: measured on the PC that sent the 5.29 results, 256 solves of the same method at
// 100M deals took 949.7 min of solving, 6 at a time with 2 threads each (22.2 min a flop); one thread is taken as 1.7
// times slower (CONVERGENCE-5.29.md amendment 1). The measured estimate follows every flop.
const PC529_MIN_PER_FLOP_6x2 = 22.2, TWO_THREAD_SPEEDUP = 1.7;
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
(async () => {
  log('EightMax 5.32 three-way test in ' + work + (quick ? ' (quick trial: not a result)' : '') + ', mwcli ' + mw);
  const man = JSON.parse(fs.readFileSync(path.join(kit, 'manifest.json'), 'utf8')), bad = Object.keys(man).filter(f => sha(path.join(kit, f)) !== man[f]);
  if (bad.length) throw new Error('the kit files do not match their SHA-256 (' + bad.join(', ') + '): extract the archive again');
  log('kit checked (SHA-256 of ' + Object.keys(man).join(', ') + '); model ' + pt.MODEL + ', shape ' + JSON.parse(fs.readFileSync(path.join(kit, 'fit.json'), 'utf8')).shape);
  log('thread limit ' + LIMIT + (process.env.EIGHTMAX_THREADS ? '' : ' (all logical processors: no limit set)') + ': ' + JOBS + ' flop solve(s) at a time with ' + THREADS + ' thread(s) each');
  for (const f of ['flops.json', 'pots.json', 'fit.json']) fs.copyFileSync(path.join(kit, f), path.join(work, 'kit-' + f));
  await step('prep', () => pt.prep(work, kit, quick));
  const todo = [1, 2, 3, 4, 5, 6, 7, 8].reduce((a, p) => { const d = path.join(work, 'pot-' + p), mf = path.join(d, 'meta.json'); if (!fs.existsSync(mf)) return a; return a + JSON.parse(fs.readFileSync(mf, 'utf8')).flops.filter((_, f) => !fs.existsSync(path.join(d, 'ev-' + f + '-full.json'))).length; }, 0);
  if (!quick && todo) { const per = PC529_MIN_PER_FLOP_6x2 * (THREADS >= 2 ? 2 / Math.min(THREADS, 2) : TWO_THREAD_SPEEDUP), lo = todo * per / JOBS / 60, hi = 1.3 * lo; log('runtime estimate for the ' + todo + ' flop solves left: about ' + lo.toFixed(1) + ' to ' + hi.toFixed(1) + ' hours (from the 5.29 three-way run on the PC that sent its results: 22.2 minutes a flop, 6 at a time with 2 threads each; not yet measured for this run; the measured estimate follows every finished flop)'); }
  await step('solve', () => pf.run(work, mw, { deals: quick ? 200000 : pf.DEALS, jobs: JOBS, threads: THREADS, samples: quick ? 200 : pf.SAMPLES, log }));
  await step('report', () => { const o = pt.report(work, kit, quick, log); log('H532 ' + o.H532.verdict + '; P532 ' + (o.P532.pass ? 'PASS' : 'FAIL')); });
  log('FINISHED');
})().catch(e => { log('FAILED: ' + (e.stack || e)); process.exit(1); });
