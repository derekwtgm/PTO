#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 5: a TOURNAMENT SESSION in a REAL simulator window (Windows only).
 *
 *   node tools/tournament-session-windows-0370m5.cjs [--format tournament-6max] [--structure turbo-hands] [--level-hands 3] [--starting-stack 10000]
 *        [--payout top-3] [--prize-pool 1000] [--max-minutes 8] [--out FILE] [--work DIR]
 *
 * 1. Starts tools/test-table-035.cjs with one table of the format, progressive blinds and payouts, --autoplay (the dealer plays every
 *    seat with the scripted test policy; no input is sent, the mouse is not moved).
 * 2. Pauses the tournament: no hand is dealt while paused. Resumes it: hands continue.
 * 3. Saves it (between hands), stops the simulator PROCESS, then starts a NEW simulator process with --resume-from the saved file and
 *    plays the tournament to the end: the resumed hand number, the level of the next hand and the players left continue the SAVE FILE;
 *    at least one hand is played after the restart (a save that came after the deciding hand repeats step 1-3 with the next seed,
 *    at most 3 seeds; every attempt is in the report); the finishing places and the
 *    prizes add up; the independent audit (src/sim-audit.js) found no problem before or after the restart.
 * 4. A corrupted copy and a copy of another version of the save are refused (--check-setup: nothing is opened).
 * Results: one JSON report (default reports/0.37.0-m5-tournament-session-windows.json). Exit 0 = every check passed.
 */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; };
const FORMAT = arg('format', 'tournament-6max'), STRUCT = arg('structure', 'turbo-hands'), LEVEL_HANDS = arg('level-hands', '3');
// 100 BB: at 30 BB with 3-hand levels a tournament often ended by the save, so the resumed part played nothing (CI run 47343820342)
const STACK = Number(arg('starting-stack', '10000'));
let SEED = 5;   // the first process is repeated with seed 6, then 7, only if its save came after the deciding hand (see below)
const PAYOUT = arg('payout', 'top-3'), POOL = Number(arg('prize-pool', '1000')), MAX_MS = Number(arg('max-minutes', '8')) * 60000;
const OUT = arg('out', path.join(ROOT, 'reports', '0.37.0-m5-tournament-session-windows.json'));
const WORK = arg('work', path.join(ROOT, 'reports', 'm5-tournament-session-work'));
const EXE = path.join(ROOT, 'desktop', 'bin', 'EightMaxTestTable.exe');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [], ck = (name, pass, detail) => { checks.push({ name, pass: !!pass, detail }); console.log('  [' + (pass ? 'PASS' : 'FAIL') + '] ' + name + (detail === undefined ? '' : ' - ' + JSON.stringify(detail).slice(0, 300))); return !!pass; };
const tableArgs = (extra) => [path.join(ROOT, 'tools', 'test-table-035.cjs'), '--tables', '1', '--format', FORMAT, '--structure', STRUCT, '--progression', 'hands', '--level-hands', LEVEL_HANDS, '--starting-stack', String(STACK),
  '--payout', PAYOUT, '--prize-pool', String(POOL), '--autoplay', '--bot-think-ms', '150', '--hand-gap', '400', '--seed', String(SEED), '--exe', EXE, ...extra];

/** One simulator process: JSON lines on stdout, requests with ids. */
function simulator(extra, oracleDir) {
  fs.mkdirSync(oracleDir, { recursive: true });
  const child = cp.spawn(process.execPath, tableArgs(['--oracle-dir', oracleDir, ...extra]), { stdio: ['pipe', 'pipe', 'pipe'] });
  const waiters = [], lines = []; let buf = '', err = '', seq = 0, exited = null;
  child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8'); child.stderr.on('data', (d) => { err += d; });
  child.stdout.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k); buf = buf.slice(k + 1); let m; try { m = JSON.parse(l); } catch (e) { continue; } lines.push(m); for (const w of waiters.slice()) if (w.test(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); } } });
  child.on('exit', (code) => { exited = code; for (const w of waiters.splice(0)) w.reject(new Error('simulator exited (' + code + '): ' + err.slice(-400))); });
  child.stdin.on('error', () => { /* gone */ });
  const waitFor = (test, ms = 60000) => new Promise((resolve, reject) => { const hit = lines.find(test); if (hit) return resolve(hit); if (exited !== null) return reject(new Error('simulator exited: ' + err.slice(-400))); const w = { test, resolve, reject }; waiters.push(w); setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) { waiters.splice(i, 1); reject(new Error('timed out waiting')); } }, ms); });
  const request = (m, test) => { const id = 'r' + (++seq); child.stdin.write(JSON.stringify({ ...m, id }) + '\n'); return waitFor((x) => x.id === id && (!test || test(x)), 30000); };
  const summary = async () => (await request({ cmd: 'summary' }, (x) => x.type === 'summary')).tables[0];
  const stop = async () => { if (exited !== null) return; try { child.stdin.write(JSON.stringify({ cmd: 'stop' }) + '\n'); } catch (e) { /* gone */ } for (let i = 0; i < 40 && exited === null; i++) await sleep(250); if (exited === null) child.kill(); };
  return { child, waitFor, request, summary, stop, stderr: () => err };
}
async function until(sim, pred, ms) { const t0 = Date.now(); let s = null; while (Date.now() - t0 < ms) { s = await sim.summary(); if (pred(s)) return s; await sleep(500); } return s; }
function checkSetup(extra) {
  const r = cp.spawnSync(process.execPath, [...tableArgs(extra), '--check-setup'], { encoding: 'utf8', timeout: 60000 });
  const line = (r.stdout || '').split('\n').map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).find((m) => m && m.type === 'setup-check');
  return { status: r.status, check: line || null };
}

async function main() {
  const report = { format: 'eightmax-m5-tournament-session-windows', version: 1, at: new Date().toISOString(), tableFormat: FORMAT, structure: STRUCT, levelHands: Number(LEVEL_HANDS), payout: PAYOUT, prizePool: POOL, platform: process.platform, checks };
  const write = () => { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(report, null, 2)); };
  if (process.platform !== 'win32' || !fs.existsSync(EXE)) { report.result = 'NOT RUN'; report.reason = 'needs Windows and desktop/bin/EightMaxTestTable.exe'; write(); console.log('NOT RUN: ' + report.reason); return 0; }
  fs.mkdirSync(WORK, { recursive: true });
  const saveFile = path.join(WORK, 'tournament-save.json');
  // ---- first process: play, pause, resume, save. The scripted players go all-in often, so a save can (about 3 % of saves, measured
  // headless) come after the hand that decided the tournament; resuming it would play nothing. That is a precondition of this test, not
  // a result: the first process is then repeated with the next seed. Every check of every attempt is kept in the report.
  let saved = null; report.attempts = [];
  for (SEED = 5; SEED <= 7; SEED++) {
    saved = null;
    const a = simulator([], path.join(WORK, 'oracle-1-seed' + SEED));
    try {
      const ready = await a.waitFor((m) => m.type === 'ready', 90000);
      ck('the simulator window opened (' + FORMAT + ', ' + STRUCT + ', payouts ' + PAYOUT + ')', ready.tables && ready.tables.length === 1, { hwnd: ready.tables && ready.tables[0].hwnd });
      let s = await until(a, (x) => x.hands >= 4, 120000);
      ck('autoplay dealt hands in the real window', s.hands >= 4, { hands: s.hands, level: s.tournamentInfo && s.tournamentInfo.level });
      const p = await a.request({ cmd: 'pause', table: 1 }, (x) => x.cmd === 'pause');
      await sleep(800); const h0 = (await a.summary()).hands; await sleep(5000); const sp = await a.summary();
      ck('pause: no hand dealt while paused (5 s), the session reports paused', p.ok && sp.hands === h0 && sp.tournamentInfo.paused === true, { pausedAtHand: h0, handAfter5s: sp.hands, paused: sp.tournamentInfo.paused });
      const r = await a.request({ cmd: 'resume', table: 1 }, (x) => x.cmd === 'resume');
      s = await until(a, (x) => x.hands >= h0 + 2, 60000);
      ck('resume: hands continue', r.ok && s.hands >= h0 + 2 && s.tournamentInfo.paused === false, { hands: s.hands });
      s = await until(a, (x) => x.tournamentInfo && x.tournamentInfo.level >= 2, 120000);
      ck('the blind level went up in the real window before the save', s.tournamentInfo.level >= 2, { level: s.tournamentInfo.level, sb: s.tournamentInfo.sb, bb: s.tournamentInfo.bb, ante: s.tournamentInfo.ante, anteType: s.tournamentInfo.anteType });
      await a.request({ cmd: 'save', table: 1, file: saveFile }, (x) => x.cmd === 'save');
      saved = await a.waitFor((m) => m.type === 'saved', 60000);
      const at = await a.summary(); report.beforeRestart = { savedAtHand: saved.hand, summaryHand: at.hands, info: at.tournamentInfo, audit: at.audit };
      ck('save: written between hands to a versioned file', fs.existsSync(saveFile) && JSON.parse(fs.readFileSync(saveFile, 'utf8')).format === 'eightmax-tournament-state', { hand: saved.hand, bytes: saved.bytes });
      ck('independent audit before the restart: no problem', at.audit && at.audit.problems === 0, at.audit && { hands: at.audit.stats && at.audit.stats.hands, problems: at.audit.problems, levelChanges: at.audit.stats && at.audit.stats.levelChanges });
    } finally { await a.stop(); }
    if (!saved) break;
    const b0 = JSON.parse(JSON.parse(fs.readFileSync(saveFile, 'utf8')).body), left0 = b0.table.stacks.filter((x) => x > 0).length;
    report.attempts.push({ seed: SEED, savedAtHand: saved.hand, playersLeftAtSave: left0 });
    if (left0 >= 2 && !b0.table.tournamentComplete) break;
    console.log('  (the save of seed ' + SEED + ' came after the deciding hand: repeating the first process with the next seed)');
  }
  if (!saved) { report.result = 'FAIL'; write(); return 1; }
  // ---- refusals of damaged saves (no window is opened)
  const text = fs.readFileSync(saveFile, 'utf8'), obj = JSON.parse(text);
  const bad1 = path.join(WORK, 'corrupted.json'); fs.writeFileSync(bad1, JSON.stringify({ ...obj, body: obj.body.replace(/(\d)(?=\D*$)/, (d) => String((Number(d) + 1) % 10)) }));   // one digit of the body changed: the checksum no longer matches
  const bad2 = path.join(WORK, 'other-version.json'); fs.writeFileSync(bad2, JSON.stringify({ ...obj, version: 99 }));
  const c1 = checkSetup(['--resume-from', bad1]), c2 = checkSetup(['--resume-from', bad2]), c3 = checkSetup(['--resume-from', saveFile]);
  ck('a corrupted save is refused (checksum)', c1.status !== 0 && c1.check && c1.check.ok === false && /corrupted-state/.test(c1.check.error), c1.check);
  ck('a save of another version is refused', c2.status !== 0 && c2.check && c2.check.ok === false && /incompatible-version|unsupported/.test(c2.check.error), c2.check);
  ck('the intact save is accepted', c3.status === 0 && c3.check && c3.check.ok === true, c3.check && { ok: c3.check.ok, resume: c3.check.resume });
  // ---- second process: restart from the save and finish
  const b = simulator(['--resume-from', saveFile], path.join(WORK, 'oracle-2'));
  try {
    await b.waitFor((m) => m.type === 'ready', 90000);
    let s = await b.summary(); const before = report.beforeRestart;
    // Compared with the SAVE FILE itself (CI run 47343820342: the first process keeps dealing after the save, so its later summary is not the
    // saved state). The level of the next hand follows the rules: after the last hand of a level, the next hand is at the next level.
    const body = JSON.parse(obj.body), lv = body.structure.levels, li = body.session.levelIndex;
    const nextLevel = (body.structure.progression === 'hands' && li + 1 < lv.length && body.session.handsInLevel >= lv[li].hands) ? li + 2 : li + 1;
    const left = body.table.stacks.filter((x) => x > 0).length;
    report.saveBody = { hand: body.table.hand, levelIndex: li, handsInLevel: body.session.handsInLevel, nextLevel, playersLeft: left, tournamentComplete: body.table.tournamentComplete };
    ck('the save was taken while the tournament was still running (two or more players with chips)', body.table.tournamentComplete === false && left >= 2, report.saveBody);
    ck('a new simulator process resumed the saved tournament (hand, level of the next hand, players left)', s.resumedFromHand === saved.hand && s.resumedFromHand === body.table.hand && s.tournamentInfo.level === nextLevel && s.tournamentInfo.playersLeft === left, { resumedFromHand: s.resumedFromHand, level: s.tournamentInfo.level, expectedLevel: nextLevel, playersLeft: s.tournamentInfo.playersLeft, expectedPlayersLeft: left });
    s = await until(b, (x) => x.tournamentReport && x.tournamentReport.complete, MAX_MS);
    const rep = s.tournamentReport; report.afterRestart = { report: rep, audit: s.audit };
    ck('the resumed tournament was played to the end in the real window', rep.complete === true && rep.winner !== null && rep.hands > saved.hand, { savedAtHand: saved.hand, hands: rep.hands, winner: rep.winner, levelReached: rep.levelReached });
    const places = rep.finishers.map((f) => f.place).sort((x, y) => x - y);
    ck('every player has a finishing place; places 1..N (ties share a place)', rep.finishers.length === s.seats - (s.setup.stacks || []).filter((x) => x === 0).length && places[0] === 1, { places });
    ck('prizes: the simulated prize pool was paid out exactly', rep.paidOut === POOL, { prizePool: rep.prizePool, paidOut: rep.paidOut, prizes: rep.finishers.map((f) => [f.place, f.prize]) });
    ck('independent audit after the restart: no problem (levels, ' + (s.tournamentInfo.anteType || '') + ' ante, places, prizes; at least one hand after the restart)', s.audit && s.audit.problems === 0 && s.audit.stats && s.audit.stats.hands >= 1, s.audit && { hands: s.audit.stats && s.audit.stats.hands, problems: s.audit.problems, first: (s.audit.firstProblems || []).slice(0, 3), levelChanges: s.audit.stats && s.audit.stats.levelChanges, bbAnteHands: s.audit.stats && s.audit.stats.bbAnteHands, placesChecked: s.audit.stats && s.audit.stats.placesChecked, prizesChecked: s.audit.stats && s.audit.stats.prizesChecked });
  } finally { await b.stop(); }
  report.result = checks.every((c) => c.pass) ? 'PASS' : 'FAIL'; write();
  console.log('Tournament session (real window): ' + report.result + ' - ' + checks.filter((c) => c.pass).length + '/' + checks.length + ' -> ' + OUT);
  return report.result === 'PASS' ? 0 : 1;
}
main().then((c) => process.exit(c), (e) => { console.error('FAIL: ' + (e && e.stack || e)); try { checks.push({ name: 'run completed', pass: false, detail: String(e && e.message) }); fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify({ format: 'eightmax-m5-tournament-session-windows', version: 1, result: 'FAIL', error: String(e && e.stack || e), checks }, null, 2)); } catch (x) { /* ignore */ } process.exit(1); });
