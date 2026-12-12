// EightMax 5.34: the chart check of pf-5.31-fs-v1 for the user's PC (plan-5.34.json part3_launcher), started by
// "Run 5.34 chart check on this PC.bat".
//   node pc534c.js <work-dir> <zip> [quick]
// Part 1: the 164 fresh reference flops (refset-5.34-v1) of each of the 7 corrected pots at the ranges of R1 (1,148 solves);
// part 2: UTG Raise 2, BB Call 1 at its R1 ranges, set 1, set 2 and the same reference flops (292 solves). 1,440 in all.
// Resumable: every finished flop solve is kept (written to .tmp and renamed); a rerun goes on where it stopped and a solve
// that was cut off is solved again. At most 6 solves at a time and never more than the thread limit (each solve is one
// Node.js process on one thread): J = max(1, min(6, N)), N = EIGHTMAX_THREADS (tools/threadlimit-lib.ps1). One pot is
// finished before the next starts. The first estimate comes from the Stage A seconds of the PC that sent them
// (tools/kit534c/times.json); after the first 6 solves a measured estimate follows every solve.
// It writes ONE results zip whenever it stops (and every 30 minutes and after every pot), with the raw result of every solve.
// "quick" (the hosted Windows check, Wine and -Quick): the first 6 jobs of pot 1, a report marked NOT COMPLETE.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const [work, zip, mode] = process.argv.slice(2), quick = mode === 'quick', kitDir = path.join(__dirname, 'kit534c');
if (!work || !zip) { console.error('usage: node pc534c.js <work-dir> <zip> [quick]'); process.exit(2); }
const A = require('./pf532a.js'), C = require('./pf534.js');
fs.mkdirSync(work, { recursive: true });
const log = (s) => { const line = new Date().toISOString().slice(0, 19).replace('T', ' ') + '  ' + s; console.log(line); fs.appendFileSync(path.join(work, 'progress.log'), line + '\n'); };
const LIMIT = +process.env.EIGHTMAX_THREADS || os.cpus().length, JOBS = Math.max(1, Math.min(6, LIMIT));
let zipping = false;
const pack = (why) => { if (zipping) return; zipping = true; try { const n = A.writeZip(zip, work); log('results zip written (' + why + '): ' + zip + ', ' + n + ' files'); } catch (e) { console.error('could not write the results zip: ' + e.message); } zipping = false; };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) { try { process.on(sig, () => { A.killAll(); log('stopped (' + sig + ')'); pack('stopped'); process.exit(130); }); } catch (e) { /* not on this platform */ } }
(async () => {
  log('EightMax 5.34 chart check in ' + work + (quick ? ' (QUICK TRIAL: not a result)' : '') + ', Node.js ' + process.version);
  const K = C.loadKit(kitDir);
  log('kit checked (SHA-256 of ' + Object.keys(require(path.join(kitDir, 'manifest.json'))).join(', ') + '); reference flops ' + K.refflops.identifier + ' (' + K.refflops.flops.length + '), ' + K.pots.length + ' pots at the ranges of R1');
  log('thread limit ' + LIMIT + (process.env.EIGHTMAX_THREADS ? '' : ' (all logical processors: no limit set)') + ': ' + JOBS + ' flop solve(s) at a time, one thread each');
  const pots = quick ? K.pots.slice(0, 1) : K.pots, plan = pots.map(pot => { const jobs = C.potJobs(K, pot); return { pot, jobs: quick ? jobs.slice(0, 6) : jobs, dir: C.potDir(work, pot) }; });
  const isDone = (x, j) => fs.existsSync(path.join(x.dir, j.id + '.json'));
  const est = (pot) => K.times.pots[pot.order].seconds;
  const leftSec = () => plan.reduce((a, x) => a + x.jobs.filter(j => !isDone(x, j)).length * est(x.pot), 0);
  const total = plan.reduce((a, x) => a + x.jobs.length, 0), left0 = plan.reduce((a, x) => a + x.jobs.filter(j => !isDone(x, j)).length, 0);
  log(total + ' flop solves in all, ' + (total - left0) + ' finished already');
  if (!quick) log('estimate before measuring this run: about ' + (leftSec() / JOBS * K.times.wallFactor / 3600).toFixed(1) + ' hours (from this PC\'s Stage A seconds of the same pots at the ranges of chart E; the ranges of R1 and the flops differ, so this is an estimate)');
  const t0 = Date.now(), timed = []; let finished = 0, lastZip = Date.now();
  for (const x of plan) {
    const todo = x.jobs.filter(j => !isDone(x, j));
    if (!todo.length) continue;
    log('pot ' + x.pot.order + ' of ' + K.pots.length + ' (part ' + x.pot.part + '): ' + x.pot.text + ' (' + (100 * x.pot.shareOfDealsR1).toFixed(1) + '% of deals in R1), ' + todo.length + ' of ' + x.jobs.length + ' solves to do');
    await A.pool(x.dir, todo, JOBS, (j, r) => {
      finished++; timed.push({ pot: x.pot, seconds: r.seconds });
      let e = '';
      if (timed.length >= 6) {
        const wall = (Date.now() - t0) / 1000, estDone = timed.reduce((a, t) => a + est(t.pot), 0), unit = wall / estDone;   // wall seconds here per estimated second
        const h = (leftSec() * unit / 3600).toFixed(1);
        if (timed.length === 6) log('the first 6 solves took ' + (wall / 60).toFixed(1) + ' min: measured estimate for the rest about ' + h + ' hours'); else e = '; about ' + h + ' h left';
      }
      log('  pot ' + x.pot.order + ' ' + j.id + ' ' + r.hands.join('x') + ' hands, ' + r.iterations + ' it, ' + r.exploitabilityPctPot.toFixed(3) + '% pot, ' + r.seconds.toFixed(0) + ' s   [' + finished + ' this run' + e + ']');
      if (Date.now() - lastZip > 30 * 60000) { lastZip = Date.now(); pack('every 30 minutes'); }
    });
    log('pot ' + x.pot.order + ' finished');
    if (!quick) { C.report(work, kitDir, false, () => {}); pack('pot ' + x.pot.order + ' finished'); }
  }
  log('report:');
  const out = C.report(work, kitDir, quick, log);
  pack('finished');
  log('FINISHED' + (quick ? ' (quick trial)' : '') + '. ' + out.status);
})().catch(e => { log('FAILED: ' + (e.stack || e)); try { C.report(work, kitDir, quick, () => {}); } catch (e2) { /* the report needs the kit */ } A.killAll(); pack('stopped by an error'); process.exit(1); });
