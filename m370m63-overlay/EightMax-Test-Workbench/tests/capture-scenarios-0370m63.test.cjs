'use strict';
// 0.37.0 Milestone 6.3, priority 3: SCREEN CAPTURE RELIABILITY AND STATE RECONSTRUCTION in whole gameplay scenarios, on the simulated host
// (tools/gameplay-acceptance-0362m3.cjs --fake: the same Workbench, capture, confirmation and acceptance code as the Windows runs, with the
// simulator's windows simulated; logic only - the Windows runs are the evidence for real windows). Each scenario plays with every fault
// the harness injects (a window closed and reopened, an emergency stop, minimise, move / resize, focus loss, a host outage that cuts
// captures in flight) and must pass every acceptance check, including the independent rules audit of every hand. On top of that:
//   - every frame carried the frame stamp; no frame was torn, damaged or without its stamp; captures travelled raw, none fell back
//   - every confirmation agreed between the table state and the action journal; no input the Workbench did not send; nothing refused
//   - every captured frame went back to the frame pool when the tables stopped (no leak through a fault or a hand transition)
//   - the scenario exercised what it is for: eliminations (tournament), seat changes and side pots (cash), hand transitions (both)
// And once with the Milestone 6.2 transport (--capture png): the stamp and the journal work the same on PNG frames.
const test = require('node:test'), assert = require('node:assert/strict'), cp = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const TOOL = path.join(__dirname, '..', 'tools', 'gameplay-acceptance-0362m3.cjs');

function play(args, label) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'em63sc-')), label + '.json');
  const r = cp.spawnSync(process.execPath, [TOOL, '--fake', ...args, '--faults', 'all', '--out', out], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 600000, env: { ...process.env, EIGHTMAX_PIPELINE: 'optimized' } });
  assert.ok(fs.existsSync(out), label + ': no result file (exit ' + r.status + ')\n' + (r.stdout || '').slice(-3000) + (r.stderr || '').slice(-2000));
  const doc = JSON.parse(fs.readFileSync(out, 'utf8')), sc = doc.scenarios[0], failed = sc.checks.filter((c) => !c.pass && !c.warning);
  assert.deepEqual(failed.map((c) => c.name), [], label + ': failed checks (result kept in ' + out + ') ' + JSON.stringify(failed.map((c) => [c.name, c.detail])).slice(0, 3000));
  assert.equal(r.status, 0, label + ': exit ' + r.status);
  fs.rmSync(path.dirname(out), { recursive: true, force: true });   // kept only when the scenario failed
  return { doc, sc, m: sc.metrics || {}, check: (re) => sc.checks.find((c) => re.test(c.name)) };
}
function m63Holds(x, label, o = {}) {
  const m = x.m.m63; assert.ok(m, label + ': the run reports its Milestone 6.3 figures');
  assert.equal(m.frameStamp.seen, true, label + ': frames carried the stamp');
  assert.deepEqual([m.frameStamp.tornFrames, m.frameStamp.damaged, m.frameStamp.missing], [0, 0, 0], label + ': no torn, damaged or missing stamp');
  assert.equal(m.stateJournalDisagreements, 0, label + ': state and journal never disagreed'); assert.equal(m.unaccountedInputs, 0, label + ': no input the Workbench did not send');
  assert.deepEqual([m.journalMismatches, m.journalDuplicates, m.journalUnclear], [0, 0, 0], label);
  const total = Object.values(m.confirmedBy).reduce((a, b) => a + b, 0); assert.ok(total > 50, label + ': confirmations ' + total);
  // an action a fault left unconfirmed: the first later frame's journal says applied or not applied (or the window was replaced) - never unclear
  const le = m.lateEvidence || {}; assert.deepEqual(Object.keys(le).filter((k) => !['applied', 'not-applied', 'window-replaced'].includes(k)), [], label + ': late evidence ' + JSON.stringify(le));
  if (o.raw !== false) { assert.equal(m.transport.raw, true, label + ': raw frames'); assert.deepEqual(m.transport.fallbacks, [], label + ': no fallback to PNG'); assert.ok(m.transport.rawFrames > total, label + ': raw frames ' + m.transport.rawFrames); }
  else assert.equal(m.transport.raw, false, label + ': PNG frames as in Milestone 6.2');
  const pool = x.check(/returned to the frame pool/); assert.ok(pool && pool.pass, label + ': ' + JSON.stringify(pool && pool.detail));
  if (o.raw !== false) assert.ok(pool.detail.acquired > 0 && pool.detail.acquired === pool.detail.released, label + ': every pooled frame released ' + JSON.stringify(pool.detail));
}

test('M6.3 scenario: tournament six-max with eliminations and every fault - stamp on every frame, journal-confirmed actions, no frame leaked', { timeout: 600000 }, () => {
  const x = play(['--suite', 'stability', '--format', 'tournament-6max', '--tables', '1', '--seconds', '75'], 't6-stability');
  m63Holds(x, 't6-stability');
  const audit = x.check(/independent rules audit/); assert.ok(audit && audit.pass && audit.detail.handsAudited > 10, JSON.stringify(audit && audit.detail));
  assert.ok(x.m.tournamentsCompleted >= 1, 'short-stack tournaments played to a winner: ' + JSON.stringify([x.m.tournamentsStarted, x.m.tournamentsCompleted]));
  assert.ok(Number(x.m.eliminationsSeen) > 0 || (x.m.eliminationsSeen && Object.values(x.m.eliminationsSeen).some((v) => v > 0)), 'eliminations were seen on the screen: ' + JSON.stringify(x.m.eliminationsSeen));
});

test('M6.3 scenario: cash eight-max on two tables - seat changes and side pots between and inside hands, every fault, no frame leaked', { timeout: 600000 }, () => {
  const x = play(['--suite', 'cash', '--format', 'cash-8max', '--tables', '2', '--hands', '10', '--max-minutes', '1.5', '--full-duration'], 'c8-cash');
  m63Holds(x, 'c8-cash');
  const seats = x.check(/seat changes between hands/), rules = x.check(/cash rules were exercised/);
  const d = seats.detail; assert.ok(d.joins + d.leaves + d.sitOuts + d.sitIns + d.rebuysAuto + d.topUps > 0, 'seat changes happened: ' + JSON.stringify(d));
  assert.ok(rules.pass && rules.detail.sidePotHands > 0, 'side pots were played: ' + JSON.stringify(rules.detail));
  const recon = x.check(/no hand-reconstruction failure/); assert.ok(recon.pass && recon.detail.reconstructionFailures === 0, JSON.stringify(recon.detail));
});

test('M6.3 scenario: the Milestone 6.2 transport (--capture png) with the stamp - the same confirmations, frames not pooled', { timeout: 600000 }, () => {
  // 1.5 minutes: the fault rotation spreads its six faults over the run (one every run / 7 s, at least 10 s), so one minute reaches only five
  const x = play(['--suite', 'cash', '--format', 'cash-6max', '--tables', '1', '--hands', '6', '--max-minutes', '1.5', '--full-duration', '--capture', 'png'], 'c6-png');
  m63Holds(x, 'c6-png', { raw: false });
});
