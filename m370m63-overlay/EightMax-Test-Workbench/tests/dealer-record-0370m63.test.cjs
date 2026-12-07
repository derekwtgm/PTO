'use strict';
// 0.37.0 Milestone 6.3: the oracle cross-check reads the WHOLE record of the simulator's dealer.
// Development run 47893586525 (m63-c6-1x120, one cash table for 120 minutes, the development tree before the whole-log repair) failed
// three checks with the cross-check showing confirmed 3,000 / dealer accepted 5,000: the Workbench keeps a table's newest 3,000 log
// entries (repaired: tests/action-log-0370m63.test.cjs) AND the simulator's dealer keeps a window's newest 5,000 accepted actions
// (src/fixture-dealer.js, a memory bound older than Milestone 5, unchanged). A window that plays for more than about 80 minutes accepts
// more than 5,000 actions; with only the dealer's newest 5,000 the check would set the Workbench's earliest confirmed actions against
// nothing (counted as confirmed but not applied) or against a later action of the same seat (a wrong action). The dealer now counts what it
// lets go; the dealers of the test fixtures keep it, and the full summary returns the whole record. Records let go WITHOUT being kept
// leave a gap, and the confirmed actions in it are still counted as confirmed but not applied: a gap never passes.
const test = require('node:test'), assert = require('node:assert/strict'), cp = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const FD = require('../src/fixture-dealer.js'), CC = require('../tools/cross-check-0370m6.cjs');
const ROOT = path.join(__dirname, '..'), HARNESS = path.join(ROOT, 'tools', 'gameplay-acceptance-0362m3.cjs'), FIXTURE = path.join(ROOT, 'tools', 'test-table-035.cjs');

/** A dealer without windows (the clock is the test's), driven through the window's own action messages until it accepted n actions. */
function playTo(d, n, tick) {
  d.w = 800; d.h = 500; d.start();
  for (let guard = 0; d.counts.accepted < n && guard < n * 50; guard++) {
    if (d.playing) { const l = d.legal(); d.onAction({ control: l.check ? 'check' : l.call ? 'call' : 'fold', wager: '', rev: d.rev }); tick(); }
    else { clearTimeout(d.timer); d.start(); }
  }
  assert.equal(d.counts.accepted, n, 'the dealer accepted ' + n + ' actions');
}

test('M6.3: the dealer keeps a window\'s newest 5,000 accepted actions and 2,000 clock actions (unchanged); what it lets go is counted', () => {
  let clock = 0; const mk = (o) => new FD.TableDealer({ table: 1, seed: 11, send: () => {}, now: () => clock, handGapMs: 1e9, ...o });
  const d0 = mk({}); assert.deepEqual(d0.keepLimit, { accepted: 5000, timeouts: 2000 }, 'the memory bounds are unchanged'); assert.equal(d0.kept, null, 'nothing is kept unless the owner asks');
  const s0 = d0.summary(true); assert.equal(s0.acceptedDropped, 0); assert.equal(s0.timeoutsDropped, 0); assert.equal('acceptedKept' in s0, false); d0.dispose();
  for (const v of [0, -1, 2.5, '30', null, undefined, Infinity]) { const d = mk({ acceptedKeep: v }); assert.equal(d.keepLimit.accepted, 5000, 'acceptedKeep ' + String(v) + ' -> the default'); d.dispose(); }
  // without keepDropped (the simulator a person starts): the newest N only, the rest counted
  const d = mk({ acceptedKeep: 20 }); playTo(d, 75, () => { clock += 1000; });
  const s = d.summary(true), q = d.summary(false);
  assert.equal(s.accepted.length, 20); assert.equal(s.acceptedDropped, 55); assert.equal('acceptedKept' in s, false);
  assert.deepEqual(s.accepted, d.accepted, 'the full summary is the dealer\'s own list'); assert.notEqual(s.accepted, d.accepted, 'a copy');
  assert.equal(q.accepted.length, 20, 'the short summary is unchanged (the newest 200 at most)'); assert.equal(q.acceptedDropped, 55);
  d.dispose();
});

test('M6.3: with keepDropped (the test fixtures) the full summary returns the WHOLE record, oldest first; the dealer\'s own list stays bounded', () => {
  let clock = 0; const d = new FD.TableDealer({ table: 1, seed: 11, send: () => {}, now: () => clock, handGapMs: 1e9, acceptedKeep: 20, keepDropped: true });
  playTo(d, 75, () => { clock += 1000; });
  const s = d.summary(true), q = d.summary(false);
  assert.equal(d.accepted.length, 20, 'the dealer\'s own list keeps its bound'); assert.equal(d.kept.accepted.length, 55);
  assert.equal(s.accepted.length, 75, 'every accepted action'); assert.equal(s.acceptedDropped, 55); assert.equal(s.acceptedKept, 55); assert.equal(s.timeoutsKept, 0);
  assert.ok(s.accepted.every((a, i, a2) => i === 0 || a.rev > a2[i - 1].rev), 'oldest first, in the order the table applied them');
  assert.deepEqual(s.accepted.slice(-20), d.accepted, 'the kept records come first, then the dealer\'s own');
  assert.equal(q.accepted.length, 20, 'the short summary is unchanged');
  // a clock action is kept the same way (the dealer's 2,000-entry list of the actions its clock took)
  d.letGo('timeouts', { hand: 1, seat: 2, street: 'preflop', type: 'fold', rev: 3 }); assert.equal(d.summary(true).timeoutsDropped, 1); assert.equal(d.summary(true).timeouts.length, 1);
  d.dispose();
});

const STREETS = ['preflop', 'flop', 'turn', 'river'];
/** One window of n actions as the Workbench logged them (whole log: the harness kept what the table let go) and as the dealer accepted them;
 *  o.dealerKeep: the dealer's own list keeps the newest N; o.fixtureKept: the fixture kept what the dealer let go (true) or not (false). */
function windowCase(n, o = {}) {
  const acc = [], log = [];
  for (let i = 0; i < n; i++) {
    const hand = 1 + Math.floor(i / 15), seat = i % 6, street = STREETS[Math.floor((i % 15) / 4) % 4], type = ['call', 'check', 'fold', 'raise'][i % 4], amount = type === 'raise' ? 200 + 50 * (i % 7) : undefined;
    acc.push({ hand, seat, street, type, ...(amount !== undefined ? { amount } : {}), rev: i + 1 });
    log.push({ t: 1000 + i * 950, hand, seat, street, status: 'confirmed', outcome: 'confirmed', inputClass: 'confirmed', action: { type, ...(amount !== undefined ? { amount } : {}) } });
  }
  const keep = o.dealerKeep || 5000, cut = Math.max(0, n - keep), kept = o.fixtureKept === false ? [] : acc.slice(0, cut);
  const orc = { accepted: kept.concat(acc.slice(cut)), acceptedDropped: cut, ...(o.fixtureKept === false ? {} : { acceptedKept: kept.length }), counts: {}, timeouts: [] };
  return { t: { log: log.slice(-3000), logDropped: Math.max(0, n - 3000), droppedLog: log.slice(0, Math.max(0, n - 3000)).map(CC.compactLogEntry) }, orc };
}

test('M6.3: the cross-check reads the whole dealer record - a window with more accepted actions than the dealer keeps passes; a gap never passes', () => {
  // 120 minutes of one cash table: 5,600 actions, the dealer keeps 5,000, the fixture kept the other 600
  const w = windowCase(5600), x = CC.crossCheck(w.t, w.orc);
  assert.deepEqual([x.confirmed, x.dealerAccepted, x.matchedInOrder, x.appliedNotConfirmed, x.confirmedNotApplied, x.wrongActions], [5600, 5600, 5600, 0, 0, 0], JSON.stringify(x).slice(0, 600));
  assert.deepEqual(x.dealerRecord, { entries: 5600, droppedByDealer: 600, kept: 600, gap: 0 });
  assert.deepEqual(x.actionLog, { entries: 5600, droppedByTable: 2600, kept: 2600, gap: 0 }, 'and the whole Workbench log');
  // the same window WITHOUT the kept records: the Workbench's first 600 confirmed actions have nothing to be matched with
  const g = windowCase(5600, { fixtureKept: false }), y = CC.crossCheck(g.t, g.orc);
  assert.deepEqual(y.dealerRecord, { entries: 5000, droppedByDealer: 600, kept: 0, gap: 600 });
  assert.equal(y.confirmedNotApplied, 600, 'counted as confirmed but not applied: the check fails'); assert.equal(y.matchedInOrder, 5000);
  // a cut inside a hand (the case of run 47893586525): never a pass either
  const h = windowCase(5590, { fixtureKept: false }), z = CC.crossCheck(h.t, h.orc);
  assert.ok(z.confirmedNotApplied + z.wrongActions + z.appliedNotConfirmed > 0, JSON.stringify([z.confirmedNotApplied, z.wrongActions, z.appliedNotConfirmed]));
  // a window within the bound is unchanged: nothing let go, nothing kept, no gap
  const s = windowCase(1200), u = CC.crossCheck(s.t, s.orc); assert.deepEqual(u.dealerRecord, { entries: 1200, droppedByDealer: 0, kept: 0, gap: 0 }); assert.equal(u.matchedInOrder, 1200);
  // an oracle without these fields (an older fixture) reads as nothing let go
  assert.deepEqual(CC.dealerRecordOf(undefined), { entries: 0, droppedByDealer: 0, kept: 0, gap: 0 }); assert.deepEqual(CC.dealerRecordOf({ accepted: [1, 2] }), { entries: 2, droppedByDealer: 0, kept: 0, gap: 0 });
});

test('M6.3: every fixture dealer keeps what it lets go (Windows fixture and the simulated host); --dealer-keep accepts 20..4999 only', () => {
  const fx = fs.readFileSync(FIXTURE, 'utf8'); assert.match(fx, /new FD\.TableDealer\([^\n]*keepDropped: true/, 'the Windows fixture (tools/test-table-035.cjs) keeps the whole record');
  const host = fs.readFileSync(path.join(ROOT, 'tests', 'lifecycle-host-fixture.cjs'), 'utf8'); assert.match(host, /keepDropped: o\.keepDropped !== false/, 'and so does the simulated host, unless a test turns it off');
  const { lifecycleHost } = require('./lifecycle-host-fixture.cjs'), h = lifecycleHost(1, { dealerKeep: 25 }), t = [...h.tables.values()][0];
  assert.equal(t.dealer.keepLimit.accepted, 25); assert.notEqual(t.dealer.kept, null); for (const x of h.tables.values()) x.dealer.dispose(); if (h.close) h.close();
  for (const v of ['5', '5000', 'abc']) {
    const r = cp.spawnSync(process.execPath, [HARNESS, '--fake', '--suite', 'cash', '--format', 'cash-6max', '--tables', '1', '--dealer-keep', v, '--out', path.join(os.tmpdir(), 'never-written.json')], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 2, '--dealer-keep ' + v + ' is refused by the harness'); assert.match(r.stderr, /--dealer-keep must be a whole number from 20 to 4999/);
    const f = cp.spawnSync(process.execPath, [FIXTURE, '--tables', '1', '--dealer-keep', v], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
    assert.notEqual(f.status, 0, '--dealer-keep ' + v + ' is refused by the fixture before any window opens'); assert.match(f.stderr, /Invalid --dealer-keep/);
  }
});

test('M6.3: a simulated one-table cash run whose dealer keeps only 30 accepted actions (and whose table keeps only 40 log entries) - the fixture keeps the rest and every acceptance check passes', { timeout: 600000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em63dr-')), out = path.join(dir, 'c6.json');
  const r = cp.spawnSync(process.execPath, [HARNESS, '--fake', '--suite', 'cash', '--format', 'cash-6max', '--tables', '1', '--hands', '6', '--max-minutes', '1.5', '--full-duration', '--faults', 'all', '--log-keep', '40', '--dealer-keep', '30', '--out', out], { cwd: ROOT, encoding: 'utf8', timeout: 600000, env: { ...process.env, EIGHTMAX_PIPELINE: 'optimized' } });
  assert.ok(fs.existsSync(out), 'no result file (exit ' + r.status + ')\n' + (r.stdout || '').slice(-3000) + (r.stderr || '').slice(-2000));
  const doc = JSON.parse(fs.readFileSync(out, 'utf8')), sc = doc.scenarios[0], m = sc.metrics, failed = sc.checks.filter((c) => !c.pass && !c.warning);
  assert.deepEqual(failed.map((c) => c.name), [], 'failed checks (result kept in ' + out + ') ' + JSON.stringify(failed.map((c) => [c.name, c.detail])).slice(0, 3000));
  assert.equal(r.status, 0); assert.equal(doc.dealerKeep, 30, 'the report records the bound'); assert.equal(doc.logKeep, 40);
  assert.ok(m.dealerRecord.droppedByDealers > 100, 'the dealers let records go: ' + JSON.stringify(m.dealerRecord));
  assert.equal(m.dealerRecord.keptByFixtures, m.dealerRecord.droppedByDealers, 'the fixture kept every one'); assert.equal(m.dealerRecord.gap, 0);
  assert.ok(m.dealerRecord.longestRecord > 30, 'the cross-check read more than the dealer kept: ' + m.dealerRecord.longestRecord);
  assert.deepEqual([m.missedStateTransitions, m.confirmedButNotApplied, m.wrongActions], [0, 0, 0]);
  fs.rmSync(dir, { recursive: true, force: true });
});
