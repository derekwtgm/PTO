// EightMax 5.32: Stage A for the user's PC (plan-5.32.json part2_stageA), started by "Run 5.32 Stage A on this PC.bat".
//   node pc532a.js <work-dir> <zip> [quick]
// Resumable: every finished flop solve is kept (written to .tmp and renamed); a rerun goes on where it stopped and a
// solve that was cut off is solved again. At most 6 solves at a time and never more than the thread limit (each solve is
// one Node.js process on one thread): J = max(1, min(6, N)), N = EIGHTMAX_THREADS (tools/threadlimit-lib.ps1).
// One pot is finished before the next starts, most frequent pot first. The first 6 solves of a run are timed and an
// estimate for the rest is printed; then a measured estimate after every solve.
// It writes ONE results zip whenever it stops: at the end, on an error, when the window is closed or Ctrl+C is pressed
// (and every 30 minutes and after every pot while it runs), with the raw result of every solve.
// "quick" (the hosted Windows check, Wine and -Quick): the first 6 jobs of pot 1, a report marked NO VERDICT.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const [work, zip, mode] = process.argv.slice(2), quick = mode === 'quick', kitDir = path.join(__dirname, 'kit532a');
if (!work || !zip) { console.error('usage: node pc532a.js <work-dir> <zip> [quick]'); process.exit(2); }
const A = require('./pf532a.js');
fs.mkdirSync(work, { recursive: true });
const log = (s) => { const line = new Date().toISOString().slice(0, 19).replace('T', ' ') + '  ' + s; console.log(line); fs.appendFileSync(path.join(work, 'progress.log'), line + '\n'); };
const LIMIT = +process.env.EIGHTMAX_THREADS || os.cpus().length, JOBS = Math.max(1, Math.min(6, LIMIT));
let zipping = false;
const pack = (why) => { if (zipping) return; zipping = true; try { const n = A.writeZip(zip, work); log('results zip written (' + why + '): ' + zip + ', ' + n + ' files'); } catch (e) { console.error('could not write the results zip: ' + e.message); } zipping = false; };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) { try { process.on(sig, () => { A.killAll(); log('stopped (' + sig + ')'); pack('stopped'); process.exit(130); }); } catch (e) { /* not on this platform */ } }
(async () => {
  log('EightMax 5.32 Stage A in ' + work + (quick ? ' (QUICK TRIAL: not a result)' : '') + ', Node.js ' + process.version);
  const K = A.loadKit(kitDir);
  log('kit checked (SHA-256 of ' + Object.keys(require(path.join(kitDir, 'manifest.json'))).join(', ') + '); flop set ' + K.flopset.method + ', ' + K.pots.length + ' pots');
  log('thread limit ' + LIMIT + (process.env.EIGHTMAX_THREADS ? '' : ' (all logical processors: no limit set)') + ': ' + JOBS + ' flop solve(s) at a time, one thread each');
  const pots = quick ? K.pots.slice(0, 1) : K.pots, plan = pots.map(pot => { const jobs = A.potJobs(K, pot); return { pot, jobs: quick ? jobs.slice(0, 6) : jobs, dir: A.potDir(work, pot) }; });
  const isDone = (x, j) => fs.existsSync(path.join(x.dir, j.id + '.json'));
  const dev = (pot) => (K.devtimes.pots[pot.order] ? K.devtimes.pots[pot.order].meanSeconds : null);
  const leftOf = () => plan.map(x => ({ x, n: x.jobs.filter(j => !isDone(x, j)).length }));
  const total = plan.reduce((a, x) => a + x.jobs.length, 0);
  log(total + ' flop solves in all, ' + (total - leftOf().reduce((a, l) => a + l.n, 0)) + ' finished already');
  // the estimate before any solve: the development machine's times (3 at a time on 4 logical processors) as they are
  const devHours = (factor) => leftOf().reduce((a, l) => a + l.n * (dev(l.x.pot) || 0), 0) * factor / JOBS / 3600;
  if (Object.keys(K.devtimes.pots).length) log('estimate before measuring on this PC: about ' + devHours(1).toFixed(1) + ' hours if a solve here takes as long as on the development machine (not measured here yet)');
  const t0 = Date.now(), timed = []; let finished = 0, lastZip = Date.now(), unit = null;
  for (const x of plan) {
    const todo = x.jobs.filter(j => !isDone(x, j));
    if (!todo.length) continue;
    log('pot ' + x.pot.order + ' of ' + K.pots.length + ': ' + x.pot.text + ' (' + (100 * x.pot.shareOfDeals).toFixed(1) + '% of deals), ' + todo.length + ' of ' + x.jobs.length + ' solves to do');
    await A.pool(x.dir, todo, JOBS, (j, r) => {
      finished++; timed.push({ pot: x.pot, seconds: r.seconds });
      let est = '';
      if (timed.length === 6 || (timed.length > 6)) {
        // seconds here against the development machine's for the same pots: the factor that scales the rest
        const withDev = timed.filter(t => dev(t.pot)), factor = withDev.length ? withDev.reduce((a, t) => a + t.seconds, 0) / withDev.reduce((a, t) => a + dev(t.pot), 0) : null;
        const wall = (Date.now() - t0) / 1000, devDone = timed.reduce((a, t) => a + (dev(t.pot) || 0), 0);
        unit = devDone > 0 ? wall / devDone : null;   // wall seconds here per development-machine second, measured
        const left = leftOf().reduce((a, l) => a + l.n * (dev(l.x.pot) || 0), 0);
        if (timed.length === 6) log('the first 6 solves took ' + (wall / 60).toFixed(1) + ' min (a solve here takes ' + (factor ? factor.toFixed(2) + ' times' : '?') + ' as long as on the development machine): estimate for the rest about ' + (unit ? (left * unit / 3600).toFixed(1) : '?') + ' hours');
        else if (unit) est = '; about ' + (left * unit / 3600).toFixed(1) + ' h left';
      }
      log('  pot ' + x.pot.order + ' ' + j.id + ' ' + r.hands.join('x') + ' hands, ' + r.iterations + ' it, ' + r.exploitabilityPctPot.toFixed(3) + '% pot, ' + r.seconds.toFixed(0) + ' s   [' + finished + ' this run' + est + ']');
      if (Date.now() - lastZip > 30 * 60000) { lastZip = Date.now(); pack('every 30 minutes'); }
    });
    log('pot ' + x.pot.order + ' finished');
    if (!quick) { A.report(work, kitDir, false, () => {}); pack('pot ' + x.pot.order + ' finished'); }
  }
  log('report:');
  const out = A.report(work, kitDir, quick, log);
  pack('finished');
  log('FINISHED' + (quick ? ' (quick trial)' : '') + '. ' + out.stopRule);
})().catch(e => { log('FAILED: ' + (e.stack || e)); try { A.report(work, kitDir, quick, () => {}); } catch (e2) { /* the report needs the kit */ } A.killAll(); pack('stopped by an error'); process.exit(1); });
