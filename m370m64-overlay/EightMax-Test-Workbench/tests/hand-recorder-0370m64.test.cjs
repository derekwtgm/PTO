'use strict';
// Milestone 6.4: the hand recorder (src/hand-recorder.js) only observes: the same seed plays the same hands with and without it
// (independent tournament hands, a tournament session with levels, a cash session with straddle, rake and cash events). Also the
// recorder's own behaviour (exceptions, detach, hands settled inside startHand, unfinished hands) and the command-line tool
// tools/record-hands-0370m64.cjs: determinism, refused scenario steps (exit 2) and the rebuild of full hands from a dealer oracle
// produced headless with the stand-in table window (tests/stand-in-table-window-0370m63.cjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const src = (m) => require(path.join(ROOT, 'src', m));
const ST = src('sim-tournament.js'), SC = src('sim-cash.js'), TS = src('tournament-structure.js');
const RH = src('recorded-hand.js'), HR = src('hand-replay.js'), REC = src('hand-recorder.js');
const TOOL_PATH = path.join(ROOT, 'tools', 'record-hands-0370m64.cjs');
const TOOL = require(TOOL_PATH);
const SAMPLE = path.join(ROOT, 'examples', 'solver-analysis', 'hands', 'sample-8max-25bb-independent-mixed-seed21-50.jsonl');

// ------------------------------------------------------------------ simulator runs with and without the recorder
const snap = (t) => JSON.stringify({ hand: t.hand, status: t.status, dealer: t.dealer, sb: t.sb, bb: t.bb, actor: t.actor, street: t.street, pot: t.pot(), currentBet: t.currentBet,
  stacks: t.players.map((p) => p.stack), bets: t.players.map((p) => p.bet), folded: t.players.map((p) => !!p.folded), cards: t.players.map((p) => p.cards.slice()),
  board: t.board.slice(), rng: t.rng.state >>> 0, awards: (t.awards || []).slice() });

function run(kind, withRecorder) {
  let t, policy, next, act = () => {}, ses = null;
  if (kind === 'independent') {
    t = ST.newTable(1, 41, TOOL.tournamentSetup({ format: 'tournament-8max', stacks: [500, 2500, 1000, 7500, 2500, 300, 10000, 2500] }), { persistentStacks: false });
    policy = new ST.ScriptedPolicy(41, 'aggressive'); next = () => t.startHand();
  } else if (kind === 'session') {
    ses = new ST.TournamentSession({ setup: TOOL.tournamentSetup({ format: 'tournament-6max', preset: 'turbo-hands' }), seed: 42, policy: new ST.ScriptedPolicy(42, 'passive') });
    t = ses.t; policy = ses.policy; next = () => { ses.advance(ST.SIM_TIME.dealMs); return ses.nextHand(); }; act = () => ses.advance(ST.SIM_TIME.actionMs);
  } else {
    const s = new SC.CashSession({ setup: TOOL.cashSetup({ format: 'cash-8max', straddle: 200, rake: 5, rakeCap: 300 }), seed: 43, id: 1, events: true });
    t = s.t; policy = new ST.ScriptedPolicy(43, 'mixed'); next = () => (s.nextHand() ? 'started' : 'waiting');
  }
  const R = withRecorder ? REC.attach(t, { tableSeed: 41, level: () => 1 }) : null;
  const trace = [], decisions = [];
  let hands = 0;
  for (let guard = 0; guard < 200000 && hands < 120; guard++) {
    if (t.status === 'playing') { const d = policy.decide(t); decisions.push(d.type + ':' + d.amount); t.execute(t.request(d.type, d.amount, 1), 1); act(); trace.push(snap(t)); continue; }
    const r = next(); trace.push(snap(t));
    if (r === false || r === 'waiting' || (ses && ses.complete)) break;
    if (r === 'break') { ses.advance(Math.max(1, ses.breakRemainingMs)); continue; }
    hands++;
  }
  if (R) R.detach();
  return { trace, decisions, hands, R, t };
}

for (const kind of ['independent', 'session', 'cash']) {
  test('the recorder does not change the simulator: ' + kind + ' (same seed, with and without the recorder)', () => {
    const a = run(kind, false), b = run(kind, true);
    assert.ok(a.hands >= 10, 'hands played: ' + a.hands);
    assert.equal(b.hands, a.hands);
    assert.equal(b.decisions.length, a.decisions.length);
    assert.deepEqual(b.decisions, a.decisions);
    assert.deepEqual(b.trace, a.trace);
    const R = b.R;
    assert.deepEqual(R.errors, []);
    assert.equal(R.replayFailures, 0);
    assert.ok(R.records.length >= a.hands - 1 && R.records.length <= a.hands, 'records ' + R.records.length + ' of ' + a.hands);
    assert.equal(R.records.reduce((n, r) => n + r.actions.length, 0) + (R.current ? R.current.actions.length : 0), a.decisions.length, 'every action recorded');
    for (const rec of R.records) {
      assert.deepEqual(RH.validate(rec), { ok: true, errors: [] }, 'hand ' + rec.hand);
      assert.equal(rec.replayCheck.ok, true);
      assert.equal(rec.game.classification, kind === 'cash' ? 'cash' : 'tournament');
    }
    if (kind === 'cash') { assert.ok(R.records.some((r) => r.straddleSeat >= 0)); assert.ok(R.records.some((r) => r.result.rake > 0)); }
    if (kind === 'session') { assert.ok(new Set(R.records.map((r) => r.game.bb)).size > 1, 'the blinds rise during the session'); assert.ok(R.records.every((r) => r.game.anteType === 'big-blind')); }
  });
}

test('module: frozen exports, browser-safe source', () => {
  assert.ok(Object.isFrozen(REC));
  assert.deepEqual(Object.keys(REC).sort(), ['attach', 'formatOf', 'stacksBeforeHand']);
  const text = fs.readFileSync(path.join(ROOT, 'src', 'hand-recorder.js'), 'utf8');
  assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(text), 'ASCII source');
  for (const bad of ['child_process', 'spawn(', "require('fs')", 'writeFile', 'fetch(', "require('http')", "require('net')", 'Math.random', 'Date.now']) assert.ok(!text.includes(bad), 'pure module: ' + bad);
  assert.ok(text.includes('root.WorkbenchHandRecorder'));
});

test('a refused action throws exactly as without the recorder and is not recorded', () => {
  const make = () => { const t = ST.newTable(1, 7, TOOL.tournamentSetup({ format: 'tournament-8max' })); t.startHand(); return t; };
  const plain = make(), t = ST.newTable(1, 7, TOOL.tournamentSetup({ format: 'tournament-8max' }));
  const R = REC.attach(t, {}); t.startHand();
  const msg = (tb, f) => { try { f(tb); return null; } catch (e) { return e.message; } };
  for (const f of [(x) => x.execute(x.request('raise', 150, 1), 1), (x) => x.execute(x.request('check', 0, 1), 1), (x) => x.execute({ type: 'fold' }, 1)]) {
    const m1 = msg(plain, f), m2 = msg(t, f);
    assert.ok(m1, 'the simulator refuses it'); assert.equal(m2, m1);
  }
  assert.equal(R.current.actions.length, 0); assert.deepEqual(R.errors, []);
  assert.equal(snap(t), snap(plain));
  t.execute(t.request('fold', 0, 1), 1); plain.execute(plain.request('fold', 0, 1), 1);
  assert.equal(R.current.actions.length, 1); assert.equal(snap(t), snap(plain));
  R.detach();
});

test('detach restores the table methods (also under sim-audit); a later wrapper is left in place', () => {
  const t = ST.newTable(1, 7, TOOL.tournamentSetup({ format: 'tournament-6max' }));
  assert.ok(!Object.prototype.hasOwnProperty.call(t, 'startHand'));
  const R = REC.attach(t, {});
  assert.ok(Object.prototype.hasOwnProperty.call(t, 'startHand') && Object.prototype.hasOwnProperty.call(t, 'execute'));
  assert.equal(R.detach(), true); assert.equal(R.detach(), false);
  assert.ok(!Object.prototype.hasOwnProperty.call(t, 'startHand') && !Object.prototype.hasOwnProperty.call(t, 'execute'));
  const a = ST.newTable(1, 7, TOOL.tournamentSetup({ format: 'tournament-6max' }), { audit: true });
  const auditStart = a.startHand, auditExec = a.execute;
  const R2 = REC.attach(a, {}); assert.notEqual(a.startHand, auditStart);
  R2.detach(); assert.equal(a.startHand, auditStart); assert.equal(a.execute, auditExec);
  const b = ST.newTable(1, 7, TOOL.tournamentSetup({ format: 'tournament-6max' }));
  const R3 = REC.attach(b, {}); const mine = b.startHand; const outer = function () { return mine.apply(b, arguments); }; b.startHand = outer;
  R3.detach(); assert.equal(b.startHand, outer, 'a wrapper put on top later is not removed');
});

test('a hand settled inside startHand (both players all-in from the forced bets) is recorded and replays', () => {
  const setup = ST.setupFromOptions({ format: 'tournament-6max', stacks: [0, 0, 0, 0, 60, 110], sb: 50, bb: 100, ante: 10, dealerSeat: 4, structure: TS.structureFromOptions({ preset: 'fixed-25bb' }) }).setup;
  const t = ST.newTable(1, 4, setup), R = REC.attach(t, {});
  t.startHand();
  assert.equal(t.status, 'complete'); assert.equal(R.records.length, 1); assert.deepEqual(R.errors, []);
  const rec = R.records[0];
  assert.deepEqual(rec.players.slice(4).map((p) => [p.antePaid, p.blindPaid, p.stackAfterPosts]), [[10, 50, 0], [10, 100, 0]]);
  assert.equal(rec.openingPot, 170); assert.equal(rec.firstActor, -1); assert.deepEqual(rec.actions, []);
  assert.equal(rec.board.length, 5); assert.equal(rec.result.showdown, true);
  assert.equal(rec.result.finalStacks.reduce((a, b) => a + b, 0), 170);
  assert.deepEqual(rec.replayCheck, { ok: true, problems: [] }); assert.equal(RH.validate(rec).ok, true);
  assert.deepEqual(HR.decisionPoints(rec), []);
  R.detach();
});

test('options: onRecord, keep:false, replay:false, a failing onRecord is kept in errors; unfinished snapshot does not touch the table', () => {
  const t = ST.newTable(1, 11, TOOL.tournamentSetup({ format: 'tournament-6max' }), { persistentStacks: false }), pol = new ST.ScriptedPolicy(11, 'mixed');
  const seen = [];
  const R = REC.attach(t, { keep: false, replay: false, onRecord: (r) => { seen.push(r); if (seen.length === 2) throw new Error('listener failed'); },
    tournamentContext: () => ({ payouts: [600, 400], playersLeft: 6, otherStacks: [] }), level: () => 3, tableSeed: 11, policy: 'test policy' });
  t.startHand();
  const before = snap(t), pd = R.pendingDecision(), un = R.snapshotUnfinished();
  assert.equal(snap(t), before, 'reading the pending decision changes nothing');
  assert.equal(pd.seat, t.actor); assert.deepEqual(un.pendingDecision, pd); assert.equal(un.result, null);
  assert.equal(un.replayCheck, undefined, 'replay:false');
  assert.equal(RH.validate(un).ok, true);
  let hands = 1;
  for (let g = 0; g < 100000 && hands <= 4; g++) { if (t.status === 'playing') { const d = pol.decide(t); t.execute(t.request(d.type, d.amount, 1), 1); } else { t.startHand(); hands++; } }
  assert.equal(R.records.length, 0, 'keep:false');
  assert.ok(seen.length >= 4); assert.equal(R.hands, seen.length);
  assert.equal(R.errors.length, 1); assert.equal(R.errors[0].where, 'onRecord'); assert.match(R.errors[0].message, /listener failed/);
  for (const r of seen) { assert.equal(r.replayCheck, undefined); assert.equal(r.game.level, 3); assert.deepEqual(r.tournamentContext.payouts, [600, 400]); assert.equal(r.source.policy, 'test policy'); }
  assert.deepEqual(R.summary(), { hands: seen.length, kept: 0, replayFailures: 0, errors: 1, firstErrors: R.errors.slice(0, 5) });
  R.detach();
  assert.equal(REC.formatOf(t), 'tournament-6max');
});

// ------------------------------------------------------------------ the command-line tool
test('tool: the same arguments give a byte-identical file (50-hand example)', () => {
  const args = ['--mode', 'tournament', '--format', 'tournament-8max', '--independent', '--seed', '21', '--hands', '50', '--style', 'mixed'];
  const a = TOOL.main(args), b = TOOL.main(args);
  assert.equal(a.code, 0); assert.equal(a.stdout, b.stdout);
  assert.equal(a.stdout, fs.readFileSync(SAMPLE, 'utf8'));
  const s = JSON.parse(a.stderr);
  assert.equal(s.hands, 50); assert.equal(s.replayOk, '50/50'); assert.equal(s.recorderErrors, 0); assert.equal(s.auditUnexpected, 0);
  assert.equal(s.sha256, crypto.createHash('sha256').update(a.stdout).digest('hex'));
});

test('tool: scenario steps the table cannot play are refused with exit 2', () => {
  const base = { format: 'tournament-8max', stackBB: 25, seed: 5, button: 0 };
  const refused = [
    [{ ...base, line: [{ pos: 'BTN', type: 'raise', toBB: 2.5 }] }, /UTG \(seat 3\) is to act, not BTN/],
    [{ ...base, fillFolds: true, line: [{ pos: 'CO', type: 'raise', toBB: 1.5 }] }, /a raise is to 2 BB \.\. 24\.9 BB/],
    [{ ...base, fillFolds: true, line: [{ pos: 'CO', type: 'raise', toBB: 30 }] }, /a raise is to/],
    [{ ...base, line: [{ pos: 'UTG', type: 'check' }] }, /cannot check facing 1 BB/],
    [{ ...base, fillFolds: true, line: [{ pos: 'SB', type: 'call' }, { pos: 'BB', type: 'fold' }] }, /folding when checking is free/],
    [{ ...base, fillFolds: true, line: [{ pos: 'SB', type: 'call' }, { pos: 'BB', type: 'call' }] }, /nothing to call/],
    [{ ...base, fillFolds: true, line: [{ pos: 'BB', type: 'check' }] }, /the hand is already over/],
    [{ ...base, format: 'tournament-6max', line: [{ pos: 'MP', type: 'fold' }] }, /no such player at this table/],
    [{ ...base, stacks: [310, 2500, 2500, 2500, 2500, 2500, 2500, 2500], fillFolds: true,
      line: [{ pos: 'CO', type: 'raise', toBB: 2.5 }, { pos: 'BTN', type: 'allin' }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'call' }, { pos: 'CO', type: 'raise', toBB: 8 }] }, /raising is not open/],
    [{ ...base, line: [{ pos: 'UTG', type: 'raise', toBB: 2.555 }] }, /not a whole number of chips/],
    [{ ...base, straddle: 200, line: [] }, /cash-game setting/],
    [{ ...base, colour: 'red', line: [] }, /Unknown scenario field "colour"/],
    [{ ...base, line: [{ pos: 'UTG', type: 'raise' }] }, /a raise gives toBB/],
    [{ ...base, line: [{ pos: 'UTG', type: 'call', decision: true }, { pos: 'UTG+1', type: 'call', decision: true }] }, /At most one step/],
  ];
  for (const [script, re] of refused) {
    const r = TOOL.main(['--scenario', JSON.stringify(script)]);
    assert.equal(r.code, 2, JSON.stringify(script.line) + ' -> ' + r.stderr);
    assert.equal(r.stdout, '');
    const e = JSON.parse(r.stderr);
    assert.equal(e.ok, false); assert.equal(e.error, 'scenario-refused'); assert.match(e.message, re);
  }
  // the process itself: exit code 2, nothing on stdout, nothing written
  const out = path.join(os.tmpdir(), 'm64-refused-' + process.pid + '.jsonl');
  const p = spawnSync(process.execPath, [TOOL_PATH, '--scenario', JSON.stringify(refused[0][0]), '--out', out], { encoding: 'utf8', timeout: 60000 });
  assert.equal(p.status, 2); assert.equal(p.stdout, ''); assert.equal(JSON.parse(p.stderr).error, 'scenario-refused'); assert.equal(fs.existsSync(out), false);
  // usage errors
  for (const argv of [['--mode', 'poker'], ['--mode', 'cash', '--format', 'tournament-8max'], ['--from-oracle', SAMPLE], ['--hands']]) {
    const r = TOOL.main(argv); assert.equal(r.code, 2, argv.join(' ')); assert.equal(JSON.parse(r.stderr).error, 'usage');
  }
});

test('tool: then:"stop" leaves the hand unfinished with the pending decision', () => {
  const r = TOOL.main(['--scenario', JSON.stringify({ format: 'tournament-8max', stackBB: 25, seed: 5, button: 0, fillFolds: true, line: [{ pos: 'CO', type: 'raise', toBB: 2.5 }, { pos: 'BTN', type: 'fold' }, { pos: 'SB', type: 'fold' }], then: 'stop' }), '--show-decision']);
  assert.equal(r.code, 0, r.stderr);
  const p = RH.parseJsonl(r.stdout); assert.equal(p.errors.length, 0);
  const rec = p.records[0], s = JSON.parse(r.stderr);
  assert.equal(rec.result, null); assert.equal(rec.pendingDecision.position, 'BB'); assert.equal(rec.source.scenario.heroActionIndex, 7);
  assert.equal(s.finished, false); assert.equal(s.decisionPoint.ok, true); assert.equal(s.decisionPoint.bb.pot, 4.8); assert.equal(s.decisionPoint.recordedAction, null);
});

// ------------------------------------------------------------------ full hands from a dealer oracle (headless fixture)
function runFixture(dir, format, ms) {
  return new Promise((resolve) => {
    const args = [path.join(ROOT, 'tools', 'test-table-035.cjs'), '--tables', '1', '--width', '800', '--oracle-dir', dir, '--autoplay', '--bot-think-ms', '50', '--hand-gap', '80',
      '--seed', '3', '--exe', path.join(ROOT, 'tests', 'stand-in-table-window-0370m63.cjs'), '--format', format];
    const c = spawn(process.execPath, args, { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] });
    let err = ''; c.stdout.on('data', () => {}); c.stderr.on('data', (d) => { err += d; });
    const kill = setTimeout(() => c.kill('SIGKILL'), ms + 20000);
    setTimeout(() => { try { c.stdin.write(JSON.stringify({ cmd: 'stop' }) + '\n'); c.stdin.end(); } catch (e) { /* closed */ } }, ms);
    c.on('exit', (code) => { clearTimeout(kill); resolve({ code, err }); });
  });
}

test('tool: full hands rebuilt from headless dealer oracles (tournament and cash) match every oracle state', async () => {
  const dirT = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-oracle-t-')), dirC = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-oracle-c-'));
  try {
    const [rt, rc] = await Promise.all([runFixture(dirT, 'tournament-8max', 4000), runFixture(dirC, 'cash-6max', 4000)]);
    assert.equal(rt.code, 0, rt.err); assert.equal(rc.code, 0, rc.err);
    for (const [dir, format] of [[dirT, 'tournament-8max'], [dirC, 'cash-6max']]) {
      const file = path.join(dir, 'oracle-table-01.jsonl'), text = fs.readFileSync(file, 'utf8');
      const r = TOOL.fromOracle(text, { tableSeed: 3001, file: 'oracle-table-01.jsonl' });
      assert.equal(r.summary.format, format);
      assert.ok(r.records.length >= 1, format + ': hands rebuilt ' + r.records.length);
      assert.equal(r.summary.mismatches, 0, JSON.stringify(r.summary.firstMismatches));
      assert.ok(r.summary.statesChecked > r.records.length);
      assert.equal(r.summary.replayOk, r.records.length + '/' + r.records.length);
      for (const rec of r.records) {
        assert.equal(RH.validate(rec).ok, true); assert.equal(rec.source.oracle.file, 'oracle-table-01.jsonl'); assert.equal(rec.source.tableSeed, 3001);
        assert.ok(HR.decisionPoints(rec).every((d) => d.ok));
      }
      // the same oracle again gives the same bytes; a changed pot is reported; a wrong dealer seed is refused or reported
      assert.equal(TOOL.fromOracle(text, { tableSeed: 3001, file: 'oracle-table-01.jsonl' }).text, r.text);
      let done = false;
      const tampered = text.split('\n').map((l) => { if (done || !l.includes('"bot-action"')) return l; const e = JSON.parse(l); if (e.after && typeof e.after.pot === 'number') { e.after.pot += 5; done = true; return JSON.stringify(e); } return l; }).join('\n');
      assert.ok(done);
      assert.ok(TOOL.fromOracle(tampered, { tableSeed: 3001 }).summary.mismatches >= 1);
      if (format === 'tournament-8max') {
        let wrong; try { wrong = TOOL.fromOracle(text, { tableSeed: 3002 }).summary; } catch (e) { wrong = { refused: e.message }; }
        assert.ok(wrong.refused || wrong.mismatches > 0 || wrong.replayOk !== r.summary.replayOk || TOOL.fromOracle(text, { tableSeed: 3002 }).text !== r.text, 'a wrong seed does not pass silently');
      }
      // through the command line: exit 0
      const p = spawnSync(process.execPath, [TOOL_PATH, '--from-oracle', file, '--table-seed', '3001', '--out', path.join(dir, 'hands.jsonl')], { encoding: 'utf8', timeout: 60000 });
      assert.equal(p.status, 0, p.stderr); assert.equal(fs.readFileSync(path.join(dir, 'hands.jsonl'), 'utf8').split('\n').filter(Boolean).length, r.records.length);
    }
    assert.equal(TOOL.main(['--from-oracle', path.join(dirT, 'oracle-table-01.jsonl')]).code, 2, '--table-seed is required');
  } finally {
    fs.rmSync(dirT, { recursive: true, force: true }); fs.rmSync(dirC, { recursive: true, force: true });
  }
});
