'use strict';
// 0.37.0 Milestone 6.3: the oracle cross-check reads the WHOLE table log of a long-lived window.
// Development run 47888449702 (m63-c6-1x60, one cash table for 60 minutes) failed "no missed state transition" with [126, 0]: one
// window lived 51 minutes and logged 3,126 actions (3,123 confirmed). The Workbench keeps a table's newest 3,000 log entries (a memory
// bound older than Milestone 5, unchanged), and the harness cross-check read only those, so it counted the dealer's first 126 actions of
// that window as applied but not confirmed. Now the Workbench counts the entries it lets go and hands them to an observer; every harness
// table keeps a compact copy and the cross-check reads the kept entries, then the table's own. A table that let entries go WITHOUT the
// harness keeping them leaves a gap, and the dealer's actions in the gap are still counted as missed transitions: a gap never passes.
const test = require('node:test'), assert = require('node:assert/strict'), cp = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const SC = require('../src/simulator-controls.js'), SP = require('../src/simulator-profiles.js'), SCH = require('../src/input-scheduler.js'), XA = require('../src/execution-adapters.js'), LC = require('../src/window-lifecycle.js');
const CC = require('../tools/cross-check-0370m6.cjs');
const { lifecycleHost, TOKEN, SHA } = require('./lifecycle-host-fixture.cjs'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROOT = path.join(__dirname, '..'), HARNESS = path.join(ROOT, 'tools', 'gameplay-acceptance-0362m3.cjs');

function rig(host, extra) {
  const api = new SC.HostApi({ token: TOKEN, fetch: host.fetch }), session = SC.hostSession(api), sched = new SCH.InputScheduler({ maxQueue: 8, onCancel: () => session.request('cancel-all') });
  const auth = SC.authorizations({ environment: 'action-log-test', approvedBy: 'unit test', exeFileName: 'EightMaxTestTable.exe', exeSha256: SHA }), profile = SP.fixtureProfile({ exeSha256: SHA });
  const rec = new XA.DiagnosticsRecorder({ max: 5000 });
  const tables = [...host.tables.values()].map((t) => new SC.SimulatorTable({ id: t.id, window: { hwnd: t.hwnd, pid: t.pid, title: 'EightMax Test Table ' + String(t.id).padStart(2, '0'), client: t.client },
    identity: LC.identityOf({ hwnd: t.hwnd, pid: t.pid, processStart: t.processStart, className: t.className, exe: t.exe, client: t.client, dpiScale: 1 }, { exeSha256: SHA }),
    profile, api, session, scheduler: sched, qaAuthorization: auth.qa, recorder: rec, allowScripted: true, seed: 5, timing: { postClickSettleMs: 0 }, ...(extra || {}),
    options: { decisionWindowMs: 10000, pollMs: 5, idlePollMs: 5, postActionTimeoutMs: 800, stopOnPause: false, retryBaseMs: 40, retryMaxMs: 320, identityCheckMs: 5000 } }));
  return { tables, sched };
}
async function runUntil(t, pred, ms) { const end = performance.now() + ms; while (!t.stopped && performance.now() < end && !pred()) { const r = await t.step(); if (r.kind === 'lost' || r.kind === 'paused') break; if (r.kind !== 'acted') await sleep(5); } }

test('M6.3: the Workbench keeps a table\'s newest log entries (3,000 by default, unchanged); the entries it lets go are counted and handed to the observer, oldest first', async () => {
  assert.equal(SC.LOG_KEEP, 3000, 'the memory bound of a table log is unchanged');
  const dropped = [], host = lifecycleHost(1), b = rig(host, { logKeep: 25, onLogDrop: (e, tab) => { assert.equal(tab, t); dropped.push(e); } }), [t] = b.tables, all = [], push = Array.prototype.push;
  t.log.push = function (...es) { push.apply(all, es); return push.apply(this, es); };   // every entry, in the order the table logged it
  try {
    assert.equal(t.logKeep, 25); assert.equal(t.logDropped, 0);
    await runUntil(t, () => t.logDropped >= 15, 60000);
    assert.ok(t.logDropped >= 15, 'the table let entries go: ' + t.logDropped);
    assert.equal(t.log.length, 25, 'the table keeps its newest 25 entries');
    assert.equal(t.logDropped, all.length - 25, 'every entry beyond the bound was counted');
    assert.equal(dropped.length, t.logDropped, 'the observer saw every entry the table let go');
    dropped.forEach((e, i) => assert.equal(e, all[i], 'dropped entry ' + i + ' is the table\'s entry ' + i + ' (oldest first)'));
    t.log.forEach((e, i) => assert.equal(e, all[t.logDropped + i], 'kept entry ' + i + ' is the newest'));
    assert.deepEqual(t.report().actionLog, { kept: 25, dropped: t.logDropped, bound: 25 }, 'the diagnostics report the bound and the count');
    // a whole log, oldest first, made of the harness's compact copies and the table's own entries
    const kept = dropped.map(CC.compactLogEntry), whole = kept.concat(t.log);
    assert.equal(whole.length, all.length); whole.forEach((e, i) => { for (const k of ['t', 'hand', 'seat', 'street', 'status']) assert.equal(e[k], all[i][k], 'entry ' + i + ' ' + k); });
  } finally { t.stop('test end'); t.dispose(); host.close && host.close(); }
});

test('M6.3: an observer that fails changes nothing; a bound outside 20..2999 means the Workbench default (3,000)', async () => {
  const host = lifecycleHost(1), b = rig(host, { logKeep: 20, onLogDrop: () => { throw new Error('observer failed'); } }), [t] = b.tables;
  try {
    await runUntil(t, () => t.logDropped >= 5, 60000);
    assert.ok(t.logDropped >= 5, 'the table went on and let entries go: ' + t.logDropped); assert.equal(t.log.length, 20);
  } finally { t.stop('test end'); t.dispose(); host.close && host.close(); }
  for (const v of [5, 19, 3000, 5000, '30', 30.5, null, undefined]) {
    const h = lifecycleHost(1), [x] = rig(h, { logKeep: v }).tables;
    assert.equal(x.logKeep, 3000, 'logKeep ' + JSON.stringify(v) + ' -> the default'); assert.equal(x.onLogDrop, null); x.dispose(); h.close && h.close();
  }
});

// the Windows case: one window, 3,126 actions the dealer applied, all confirmed by the Workbench; the table kept the newest 3,000
const STREETS = ['preflop', 'flop', 'turn', 'river'];
function windowCase(n, o = {}) {
  const acc = [], all = [];
  for (let i = 0; i < n; i++) {
    const hand = 1 + Math.floor(i / 15), seat = i % 6, street = STREETS[Math.floor((i % 15) / 4) % 4], type = ['call', 'check', 'fold', 'raise'][i % 4], amount = type === 'raise' ? 200 + 50 * (i % 7) : undefined;
    acc.push({ hand, seat, street, type, ...(amount !== undefined ? { amount } : {}) });
    const action = { type, ...(amount !== undefined ? { amount } : {}) };
    const e = { t: 1000 + i * 950, hand, seat, street, status: 'confirmed', outcome: 'confirmed', inputClass: 'confirmed', action, input: new SC.PackedJson(JSON.stringify({ actualMs: 300, trace: { downAt: i, upAt: i + 80 } })), timeline: { d: [1, 2, 3] }, journal: { count: i + 1, refused: 0 }, confirmedBy: 'state+journal' };
    if (o.flag === i) { e.status = 'uncertain'; e.outcome = 'unconfirmed'; e.inputClass = 'uncertain'; e.reason = 'no confirmation before the stop'; e.intended = { type, ...(amount !== undefined ? { amount } : {}) }; delete e.action; }
    if (o.unconfirmedByWorkbench !== i) all.push(e);   // the Workbench never logged it at all (an action it did not take)
  }
  const keep = o.keep === undefined ? 3000 : o.keep, cut = Math.max(0, all.length - keep), t = { log: all.slice(cut), logDropped: cut };
  if (o.kept !== false) t.droppedLog = all.slice(0, cut).slice(0, o.keptCount === undefined ? cut : o.keptCount).map(CC.compactLogEntry);
  return { t, orc: { accepted: acc, counts: {}, timeouts: [] }, all };
}

test('M6.3: the cross-check reads the whole log - 3,126 actions of one window, the newest 3,000 in the table, 126 kept by the harness: nothing missed', () => {
  const { t, orc } = windowCase(3126), x = CC.crossCheck(t, orc);
  assert.equal(t.log.length, 3000); assert.equal(t.logDropped, 126);
  assert.deepEqual([x.appliedNotConfirmed, x.confirmedNotApplied, x.wrongActions], [0, 0, 0], JSON.stringify(x).slice(0, 600));
  assert.equal(x.confirmed, 3126); assert.equal(x.matchedInOrder, 3126);
  assert.deepEqual(x.actionLog, { entries: 3126, droppedByTable: 126, kept: 126, gap: 0 });
  // the same result as a table that never let anything go
  const whole = windowCase(3126, { keep: 1e9 }), y = CC.crossCheck(whole.t, whole.orc);
  assert.deepEqual({ ...x, actionLog: undefined }, { ...y, actionLog: undefined });
});

test('M6.3: a gap is never passed - entries the table let go and the harness did not keep are counted as missed transitions, as before', () => {
  const none = windowCase(3126, { kept: false }), x = CC.crossCheck(none.t, none.orc);
  assert.equal(x.appliedNotConfirmed, 126, 'the Windows failure is reproduced exactly when nothing was kept'); assert.equal(x.actionLog.gap, 126);
  const part = windowCase(3126, { keptCount: 100 }), y = CC.crossCheck(part.t, part.orc);
  assert.equal(y.actionLog.gap, 26); assert.ok(y.appliedNotConfirmed >= 26, 'a partial gap still fails: ' + y.appliedNotConfirmed);
});

test('M6.3: inside the kept entries the check stays exact - an applied action the Workbench did not confirm is found; a flagged one is set against it', () => {
  const miss = windowCase(3126, { unconfirmedByWorkbench: 40 }), x = CC.crossCheck(miss.t, miss.orc);
  assert.equal(miss.t.logDropped, 125); assert.equal(x.actionLog.gap, 0);
  assert.equal(x.appliedNotConfirmed, 1, 'the dealer applied action 40 and the Workbench has no record of it');
  const flag = windowCase(3126, { flag: 40 }), y = CC.crossCheck(flag.t, flag.orc);
  assert.equal(y.actionLog.kept, 126); assert.deepEqual([y.appliedNotConfirmed, y.appliedFlagged, y.uncertainOrUnconfirmed, y.wrongActions], [0, 1, 1, 0], 'the flagged action in the kept part explains what the dealer applied');
  // a flagged action of ANOTHER type than the one applied is a wrong action, also in the kept part
  const wrong = windowCase(3126, { flag: 41 }); wrong.t.droppedLog[41].intended = { type: 'fold' };
  const z = CC.crossCheck(wrong.t, wrong.orc); assert.equal(z.wrongActions, 1, JSON.stringify(z.wrong));
});

test('M6.3: what the harness keeps of an entry - exactly the fields the checks read, no driver reply, timeline or journal', () => {
  const e = { t: 5, hand: 7, seat: 2, street: 'turn', status: 'confirmed', outcome: 'confirmed', inputClass: 'confirmed', action: { type: 'raise', amount: 650, control: 'raise', extra: 1 }, intended: { type: 'raise', amount: 650 },
    input: new SC.PackedJson(JSON.stringify({ actualMs: 312, trace: new Array(40).fill({ x: 1 }) })), timeline: { d: new Array(30).fill(4) }, journal: { count: 9, refused: 0 }, confirmedBy: 'state+journal', reason: 'confirmed by the table state', generation: 3 };
  const c = CC.compactLogEntry(e);
  assert.deepEqual(c, { t: 5, hand: 7, seat: 2, street: 'turn', status: 'confirmed', outcome: 'confirmed', inputClass: 'confirmed', action: { type: 'raise', amount: 650 }, intended: { type: 'raise', amount: 650 }, kept: true });
  assert.ok(JSON.stringify(c).length < 260, 'compact: ' + JSON.stringify(c).length + ' characters');
  const u = CC.compactLogEntry({ t: 1, hand: 2, seat: 0, street: 'flop', status: 'uncertain', inputClass: 'uncertain', intended: { type: 'call' }, reason: 'x'.repeat(500) });
  assert.equal(u.reason.length, 240, 'the reason of an entry that was not confirmed is kept (shortened)'); assert.equal(u.action, undefined); assert.deepEqual(u.intended, { type: 'call' });
  const m = CC.compactLogEntry({ t: 1, hand: 2, seat: 0, status: 'confirmed', reason: 'press-misdirected: the press reached table 3' }); assert.ok(/press-misdirected/.test(m.reason), 'a misdirected press is still counted');
  // the harness tables keep it: the observer stores the compact entries on the table, oldest first
  const tab = {}; CC.keepDroppedLogEntry(e, tab); CC.keepDroppedLogEntry({ ...e, t: 6 }, tab); assert.deepEqual(tab.droppedLog.map((x) => x.t), [5, 6]);
  assert.deepEqual(CC.fullLog({ log: [{ t: 7 }], droppedLog: tab.droppedLog }).map((x) => x.t), [5, 6, 7]); assert.equal(CC.logGap({ log: [], logDropped: 3, droppedLog: tab.droppedLog }), 1);
});

test('M6.3: every harness table gets the observer (tools/lifecycle-acceptance-0362m2.cjs table()); --log-keep accepts 20..2999 only', () => {
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'lifecycle-acceptance-0362m2.cjs'), 'utf8'), f = src.slice(src.indexOf('function table(env, w, r, sched, rec'), src.indexOf('async function until('));
  assert.match(f, /onLogDrop: CC\.keepDroppedLogEntry/, 'the table factory installs the observer for every harness table');
  for (const v of ['5', '3000', 'abc']) {
    const r = cp.spawnSync(process.execPath, [HARNESS, '--fake', '--suite', 'cash', '--format', 'cash-6max', '--tables', '1', '--log-keep', v, '--out', path.join(os.tmpdir(), 'never-written.json')], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 2, '--log-keep ' + v + ' is refused'); assert.match(r.stderr, /--log-keep must be a whole number from 20 to 2999/);
  }
});

test('M6.3: a simulated one-table cash run whose table keeps only 40 entries lets most of them go - the harness keeps them all and every acceptance check passes', { timeout: 600000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em63al-')), out = path.join(dir, 'c6.json');
  const r = cp.spawnSync(process.execPath, [HARNESS, '--fake', '--suite', 'cash', '--format', 'cash-6max', '--tables', '1', '--hands', '6', '--max-minutes', '1.5', '--full-duration', '--faults', 'all', '--log-keep', '40', '--out', out], { cwd: ROOT, encoding: 'utf8', timeout: 600000, env: { ...process.env, EIGHTMAX_PIPELINE: 'optimized' } });
  assert.ok(fs.existsSync(out), 'no result file (exit ' + r.status + ')\n' + (r.stdout || '').slice(-3000) + (r.stderr || '').slice(-2000));
  const doc = JSON.parse(fs.readFileSync(out, 'utf8')), sc = doc.scenarios[0], m = sc.metrics, failed = sc.checks.filter((c) => !c.pass && !c.warning);
  assert.deepEqual(failed.map((c) => c.name), [], 'failed checks (result kept in ' + out + ') ' + JSON.stringify(failed.map((c) => [c.name, c.detail])).slice(0, 3000));
  assert.equal(r.status, 0); assert.equal(doc.logKeep, 40, 'the report records the bound');
  assert.ok(m.actionLog.droppedByTables > 300, 'the tables let entries go: ' + JSON.stringify(m.actionLog));
  assert.equal(m.actionLog.keptByHarness, m.actionLog.droppedByTables, 'the harness kept every one'); assert.equal(m.actionLog.gap, 0);
  assert.ok(m.actionLog.longestLog > 40, 'the cross-check read more than the table kept: ' + m.actionLog.longestLog);
  assert.deepEqual([m.missedStateTransitions, m.confirmedButNotApplied, m.wrongActions], [0, 0, 0]);
  fs.rmSync(dir, { recursive: true, force: true });
});
