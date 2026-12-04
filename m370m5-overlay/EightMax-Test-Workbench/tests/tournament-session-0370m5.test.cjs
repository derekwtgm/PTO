'use strict';
/* 0.37.0 Milestone 5: tournament table (ante types, stakes between hands, settlement), session (levels, breaks, clock, pause / resume,
 * eliminations, places, prizes, save / load / restart), the independent audit's tournament mode, the ledger's big-blind ante, the dealer. */
const test = require('node:test'), assert = require('node:assert/strict');
const ST = require('../src/sim-tournament.js'), TS = require('../src/tournament-structure.js'), AU = require('../src/sim-audit.js'), LG = require('../src/hand-ledger.js'), EM = require('../src/engine.js'), FD = require('../src/fixture-dealer.js');
const setupOf = (format, pid, extra = {}) => ST.setupFromOptions({ format, structure: TS.structureFromOptions({ preset: pid, ...(extra.so || {}) }), ...(extra.payouts ? { payouts: extra.payouts } : {}), ...(extra.stacks ? { stacks: extra.stacks } : {}) }).setup;
/** Play the session to the end (or `until` hands) with the scripted policy on the simulated clock; returns the session. */
function play(ses, pol, until = Infinity, step = (s) => s.advance(6000)) {
  let guard = 0;
  while (guard++ < 200000) {
    const t = ses.t;
    if (t.status !== 'playing') { if (t.hand >= until) return ses; const r = ses.nextHand(); if (r === 'complete') return ses; if (r === 'break') { ses.advance(Math.max(1, ses.breakRemainingMs)); continue; } if (r === 'paused') return ses; ses.advance(12000); continue; }
    const d = pol.decide(t); t.execute(t.request(d.type, d.amount, 1), 1); step(ses);
  }
  throw new Error('no end');
}

test('the default structure deals and settles exactly like the Milestone 2 table (same cards, same forced bets, same results)', () => {
  for (const format of ST.SIMULATOR_FORMATS) for (const seed of [1, 2, 3, 4, 5]) {
    const { setup } = ST.setupFromOptions({ format }); assert.equal(setup.structure.progression, 'fixed');
    const a = ST.newTable(1, seed, setup), b = new EM.Table(1, seed, setup.seats, { persistentStacks: true, blinds: setup.blinds }); b.setNextStacks(setup.stacks); b.dealer = a.dealer;
    const pa = new ST.ScriptedPolicy(seed), pb = new ST.ScriptedPolicy(seed);
    for (let h = 0; h < 40; h++) {
      if (a.startHand() === false) { assert.equal(b.startHand(), false); break; } b.startHand();
      assert.deepEqual(a.players.map((p) => [p.cards, p.total]), b.players.map((p) => [p.cards, p.total]), 'hand ' + a.hand);
      let ok = true; while (a.status === 'playing') { const d = pa.decide(a), e = pb.decide(b); assert.deepEqual(d, e); a.execute(a.request(d.type, d.amount, 1), 1); try { b.execute(b.request(e.type, e.amount, 1), 1); } catch (x) { ok = false; break; } }
      if (!ok) break;   // the M2 table stopped on the carried settlement defect (tested below); the M5 table settles it
      assert.deepEqual(a.players.map((p) => p.stack), b.players.map((p) => p.stack), 'stacks after hand ' + a.hand);
    }
  }
});

test('carried defect repaired: a level paid only by folded players (small blind folds above two short all-ins) is dead money, not a stopped table', () => {
  const run = (t) => { t.setNextStacks([40, 1000, 30]); t.dealer = 2; t.startHand(); while (t.status === 'playing') t.execute(t.request(t.actor === 0 ? 'call' : 'fold', 0, 1), 1); return t; };
  assert.throws(() => run(new EM.Table(1, 5, 3, { persistentStacks: true, blinds: { sb: 50, bb: 100, ante: 0 } })), /Pot has no eligible player/, 'the shared engine settlement (unchanged) still throws');
  const t = new ST.TournamentTable(1, 5, 3, { blinds: { sb: 50, bb: 100, ante: 0 } }), au = AU.attach(t, {}); run(t);
  assert.equal(t.awards.reduce((a, b) => a + b, 0), 120); assert.equal(t.awards[1], 0, 'the folded small blind gets nothing back'); assert.equal(t.deadLevelRepairs, 1);
  assert.equal(au.problemCount, 0, 'the independent rules engine (hand-ledger.js) agrees');
});

test('big-blind ante: blind first, then the ante from what is left; dead money in the main pot; short and all-in big blinds; heads-up', () => {
  const T = (stacks, ante = 100) => { const t = new ST.TournamentTable(1, 9, stacks.length, { blinds: { sb: 50, bb: 100, ante }, anteType: 'big-blind' }); const au = AU.attach(t, { anteType: 'big-blind' }); t.setNextStacks(stacks); t.dealer = stacks.length - 1; t.startHand(); return { t, au }; };
  let { t } = T([1000, 1000, 1000, 1000]); assert.deepEqual([t.dealer, t.sb, t.bb], [0, 1, 2]);
  assert.deepEqual(t.players.map((p) => p.total), [0, 50, 200, 0]); assert.equal(t.pot(), 250); assert.equal(t.currentBet, 100, 'the ante is not part of the bet to call'); assert.equal(t.players[2].bet, 100); assert.equal(t.bbAntePaid, 100);
  ({ t } = T([1000, 1000, 150, 1000])); assert.equal(t.players[2].total, 150); assert.equal(t.bbAntePaid, 50, 'a short big blind pays the blind in full, then 50 of the ante');
  ({ t } = T([1000, 1000, 60, 1000])); assert.equal(t.players[2].total, 60); assert.equal(t.bbAntePaid, 0, 'all-in for part of the blind: no ante'); assert.equal(t.currentBet, 100);
  ({ t } = T([1000, 1000])); assert.deepEqual([t.dealer, t.sb, t.bb], [0, 0, 1], 'heads-up: the button posts the small blind'); assert.equal(t.players[1].total, 200, 'the other player: big blind and big-blind ante'); assert.equal(t.players[0].total, 50);
  // everybody folds to the big blind: it wins its own ante back with the pot (dead money goes to the winner of the main pot)
  let r = T([1000, 1000, 1000, 1000]); while (r.t.status === 'playing') r.t.execute(r.t.request('fold', 0, 1), 1); assert.deepEqual(r.t.players.map((p) => p.stack), [1000, 950, 1050, 1000]); assert.equal(r.au.problemCount, 0);
  // a limped pot: 50 + 100 + the dead 100 ante + two calls of 100 = 400 chips awarded, exactly as the rules engine settles it
  r = T([300, 1000, 5000, 1000]); r.t.execute(r.t.request('call', 0, 1), 1); r.t.execute(r.t.request('fold', 0, 1), 1);   // seat 3 calls 100, seat 0 folds
  while (r.t.status === 'playing') { const l = r.t.legal(); r.t.execute(r.t.request(l.canCheck ? 'check' : 'call', 0, 1), 1); }
  assert.equal(r.au.problemCount, 0, JSON.stringify(r.au.problems)); assert.equal(r.t.awards.reduce((a, b) => a + b, 0), 400);
  // ledger and simulator agree on the pots for many random BB-ante tournaments (also in the campaign)
  for (let seed = 1; seed <= 30; seed++) { const s = setupOf(seed % 2 ? 'tournament-6max' : 'tournament-8max', 'hyper-turbo-time'), x = ST.runTournament({ setup: s, seed }); assert.equal(x.audit.problems, 0); assert.ok(x.audit.stats.bbAnteHands > 0); }
});

test('hand-ledger big-blind ante: forced bets, dead money in the main pot, version-4 checkpoints; individual-ante ledgers unchanged', () => {
  const L = new LG.HandLedger({ seats: 4, button: 0, stacks: [1000, 1000, 1000, 1000], sb: 50, bb: 100, ante: 100, anteType: 'big-blind' });
  assert.deepEqual(L.p.map((q) => q.total), [0, 50, 200, 0]); assert.equal(L.deadAnte, 100); assert.equal(L.pot, 250);
  const j = L.toJSON(); assert.equal(j.version, 4); assert.equal(j.anteType, 'big-blind'); assert.deepEqual(LG.HandLedger.fromJSON(j).toJSON(), j);
  const I = new LG.HandLedger({ seats: 4, button: 0, stacks: [1000, 1000, 1000, 1000], sb: 50, bb: 100, ante: 10 }); assert.equal(I.toJSON().version, 1); assert.equal(I.pot, 190);
  assert.throws(() => new LG.HandLedger({ seats: 2, button: 0, stacks: [5, 5], anteType: 'straddle' }), /Ante type/);
  const fb = LG.forcedBets({ seats: 3, button: 0, stacks: [500, 500, 150], sb: 50, bb: 100, ante: 100, anteType: 'big-blind' }); assert.deepEqual(fb.antes, [0, 0, 50]); assert.equal(fb.openingPot, 200);
});

test('stakes change only between hands; the hand keeps the level it started with although the clock passes the level end', () => {
  const t = new ST.TournamentTable(1, 1, 6, { blinds: { sb: 50, bb: 100, ante: 10 } }); t.setNextStacks(Array(6).fill(1000)); t.startHand();
  assert.throws(() => t.setStakes({ sb: 100, bb: 200, ante: 20 }), /between hands/);
  const ses = new ST.TournamentSession({ setup: setupOf('tournament-6max', 'turbo-time'), seed: 4, policy: new ST.ScriptedPolicy(4) });
  assert.equal(ses.nextHand(), 'started'); const at = { ...ses.t.blinds }; ses.advance(400000);   // past the 300 s level end, mid-hand
  while (ses.t.status === 'playing') { const d = ses.policy.decide(ses.t); ses.t.execute(ses.t.request(d.type, d.amount, 1), 1); assert.deepEqual(ses.t.blinds, at); }
  if (ses.nextHand() === 'started') { assert.deepEqual(ses.t.blinds, { sb: 100, bb: 200, ante: 25 }); assert.equal(ses.level().number, 2); }
});

test('time and hands progression, breaks (no hand is dealt during a break), the clock stops while paused', () => {
  // hands: 8 hands a level, a 30 s break after level 4 (turbo-hands)
  const s = new ST.TournamentSession({ setup: setupOf('tournament-8max', 'turbo-hands', { so: { startingStack: 100000 } }), seed: 2, policy: new ST.ScriptedPolicy(2, 'passive') });
  const levels = []; let breaks = 0;
  for (let g = 0; g < 200000 && s.t.hand < 40; g++) {
    if (s.t.status !== 'playing') { const r = s.nextHand(); if (r === 'break') { breaks++; assert.equal(s.t.status, 'complete'); const before = s.t.hand; s.advance(10000); assert.equal(s.nextHand(), 'break', 'still on break'); assert.equal(s.t.hand, before); s.advance(30000); continue; } if (r === 'complete') break; levels.push(s.level().number); continue; }
    const d = s.policy.decide(s.t); s.t.execute(s.t.request(d.type, d.amount, 1), 1); s.advance(5000);
  }
  assert.deepEqual(levels.slice(0, 33), [...Array(8).fill(1), ...Array(8).fill(2), ...Array(8).fill(3), ...Array(8).fill(4), 5]); assert.equal(breaks, 1); assert.equal(s.audit.problemCount, 0);
  // time: real clock with a fake now(); pause stops it, resume restarts it
  let now = 1000; const r = new ST.TournamentSession({ setup: setupOf('tournament-6max', 'standard-time'), seed: 3, clock: 'real', now: () => now });
  assert.equal(r.nextHand(), 'started'); now += 5000; assert.equal(r.clock(), 5000); r.pause(); now += 3600000; assert.equal(r.clock(), 5000, 'paused: the tournament clock stands still');
  assert.equal(r.info().paused, true); r.resume(); now += 1000; assert.equal(r.clock(), 6000);
  // a hand that ends inside a break segment: the next hand waits for the break's end
  const b = new ST.TournamentSession({ setup: setupOf('tournament-6max', 'standard-time', { so: { startingStack: 100000 } }), seed: 5, policy: new ST.ScriptedPolicy(5, 'passive') });
  b.nextHand(); while (b.t.status === 'playing') { const d = b.policy.decide(b.t); b.t.execute(b.t.request(d.type, d.amount, 1), 1); } b.advance(2400000 + 1000 - b.clock());
  assert.equal(b.nextHand(), 'break'); assert.equal(b.info().onBreak, true); assert.ok(b.breakRemainingMs > 0 && b.breakRemainingMs <= 300000); b.advance(b.breakRemainingMs); assert.equal(b.nextHand(), 'started'); assert.equal(b.level().number, 5);
  // pause blocks new hands
  b.pause(); assert.equal(b.t.legal(), null, 'no action is possible while paused'); b.resume();
  while (b.t.status === 'playing') { const d = b.policy.decide(b.t); b.t.execute(b.t.request(d.type, d.amount, 1), 1); } b.pause(); assert.equal(b.nextHand(), 'paused'); b.resume(); assert.equal(b.nextHand(), 'started');
});

test('session tracking: level, time left, elapsed, players left, average stack, depth in BB, hands, eliminations, places and prizes', () => {
  const s = new ST.TournamentSession({ setup: setupOf('tournament-8max', 'turbo-time', { payouts: TS.payoutPreset('top-3', 900) }), seed: 11, policy: new ST.ScriptedPolicy(11) });
  play(s, s.policy, 3); const i = s.info();
  assert.equal(i.level, 1); assert.equal(i.levels, 12); assert.ok(i.levelRemainingMs >= 0 && i.levelRemainingMs <= 300000, 'time left in the level (0 = the level changes before the next hand)'); assert.equal(i.elapsedMs, s.clock()); assert.equal(i.handsPlayed, 3);
  assert.equal(i.averageStack * i.playersLeft, 24000); assert.equal(i.prizePool, 900); assert.equal(i.paidPlaces, 3); assert.equal(i.stacksInBigBlinds.length, 8);
  play(s, s.policy); const r = s.report();
  assert.equal(r.complete, true); assert.equal(r.finishers.length, 8); assert.deepEqual(r.finishers.map((f) => f.place).filter((p, k, a) => a.indexOf(p) === k).length <= 8, true);
  assert.equal(r.paidOut, 900); assert.deepEqual(r.finishers.filter((f) => f.place === 1).length, 1); assert.equal(r.audit.problems, 0); assert.equal(r.audit.stats.prizesChecked, 1); assert.equal(r.audit.stats.placesChecked, 1);
  assert.equal(s.nextHand(), 'complete');
});

test('save / load: an interrupted tournament (save, load, continue) ends exactly as the uninterrupted one; restart replays it from hand 1', () => {
  for (const pid of ['standard-time', 'turbo-hands', 'hyper-turbo-time', 'fixed-25bb']) for (const format of ST.SIMULATOR_FORMATS) {
    const setup = setupOf(format, pid, { payouts: TS.payoutPreset('top-2', 500) }), a = ST.runTournament({ setup, seed: 21 });
    for (const at of [1, 4]) { if (at >= a.hands) continue; const b = ST.runTournament({ setup, seed: 21, saveAtHand: at }); assert.equal(b.loads, 1);
      assert.deepEqual([b.hands, b.actions, b.finalStacks, b.session.finishers, b.session.elapsedMs, b.session.paidOut], [a.hands, a.actions, a.finalStacks, a.session.finishers, a.session.elapsedMs, a.session.paidOut], pid + ' ' + format + ' save at ' + at); assert.equal(b.audit.problems, 0); }
  }
  const s = new ST.TournamentSession({ setup: setupOf('tournament-6max', 'turbo-time'), seed: 8, policy: new ST.ScriptedPolicy(8) }); play(s, s.policy, 5);
  const r = s.restart(); assert.equal(r.t.hand, 0); assert.equal(r.clock(), 0); assert.deepEqual(r.finishers, []);
  const fresh = new ST.TournamentSession({ setup: s.setup, seed: 8, policy: new ST.ScriptedPolicy(8) }); play(r, r.policy, 5); play(fresh, fresh.policy, 5);
  assert.deepEqual(r.t.players.map((p) => p.stack), fresh.t.players.map((p) => p.stack));
});

test('corrupted or incompatible saved tournaments are refused with a code and never loaded', () => {
  const s = new ST.TournamentSession({ setup: setupOf('tournament-8max', 'turbo-time', { payouts: TS.payoutPreset('top-3', 600) }), seed: 6, policy: new ST.ScriptedPolicy(6) }); play(s, s.policy, 4);
  const text = s.save(), env = JSON.parse(text), code = (t) => { try { ST.TournamentSession.load(t); return 'loaded'; } catch (e) { return e.code; } };
  assert.equal(code(text), 'loaded');
  assert.equal(code(text.slice(0, text.length - 9)), 'corrupted-state', 'truncated');
  assert.equal(code(JSON.stringify({ ...env, body: env.body.replace('"hand":4', '"hand":5') })), 'corrupted-state', 'edited body: CRC mismatch');
  assert.equal(code(JSON.stringify({ ...env, version: 2 })), 'incompatible-version'); assert.equal(code(JSON.stringify({ ...env, format: 'x' })), 'unsupported-format'); assert.equal(code('garbage'), 'corrupted-state'); assert.equal(code(''), 'corrupted-state');
  const forge = (f) => { const b = JSON.parse(env.body); f(b); const body = JSON.stringify(b); return JSON.stringify({ ...env, body, crc32: ST.crc32(body) }); };
  assert.equal(code(forge((b) => { b.table.stacks[0] += 100; })), 'corrupted-state', 'chips created (valid CRC)');
  assert.equal(code(forge((b) => { b.session.levelIndex = 99; })), 'corrupted-state', 'level outside the structure');
  assert.equal(code(forge((b) => { b.table.blinds.bb = 7; })), 'corrupted-state', 'stakes not of the saved level');
  assert.equal(code(forge((b) => { b.formatId = 'cash-8max'; })), 'incompatible-state');
  assert.equal(code(forge((b) => { b.seats = 6; })), 'incompatible-state');
  assert.equal(code(forge((b) => { b.structure.levels[0].big = 1; })), 'incompatible-state');
  assert.equal(code(forge((b) => { const k = b.table.stacks.findIndex((x) => x > 0); b.session.finishers.push({ seat: k, place: 7, tiedWith: [] }); })), 'corrupted-state', 'a player with chips recorded as finished');
  // saving during a hand is refused (the dealer defers it to the end of the hand)
  s.nextHand(); if (s.t.status === 'playing') assert.throws(() => s.save(), { code: 'save-during-hand' });
});

test('the audit detects injected tournament defects: wrong level, a hand during a break, wrong places, wrong prizes, wrong ante type', () => {
  const S = setupOf('tournament-6max', 'turbo-hands', { payouts: TS.payoutPreset('top-3', 600), so: { startingStack: 20000, levelHands: 2, breakEvery: 1, breakSeconds: 30 } }), mk = () => new ST.TournamentSession({ setup: S, seed: 12, policy: new ST.ScriptedPolicy(12, 'passive') });
  const codes = (s) => [...new Set(s.audit.problems.map((p) => p.code))];
  let s = mk(); s._setLevel = function (k) { this.levelIndex = k; this.handsInLevel = 0; }; play(s, s.policy, 20); assert.ok(codes(s).includes('blind-level'), 'stakes not raised at the level change');
  s = mk(); const nh = s.nextHand.bind(s); s.nextHand = function () { const r = nh(); if (r === 'break') { this.breakUntil = null; return nh(); } return r; }; play(s, s.policy, 40); assert.ok(codes(s).includes('break'), 'a hand dealt during the break');
  s = mk(); play(s, s.policy); assert.equal(s.audit.problemCount, 0, 'control');
  s = mk(); const hc = s._handComplete.bind(s); s._handComplete = function () { hc(); this.finishers.forEach((f) => { if (f.place === 2) f.place = 3; }); }; play(s, s.policy); assert.ok(codes(s).includes('places'));
  s = mk(); s.prizes = function () { const m = ST.TournamentSession.prototype.prizes.call(this); for (const k of m.keys()) { m.set(k, m.get(k) + 1); break; } return m; }; play(s, s.policy); assert.ok(codes(s).includes('prizes'));
  const t = new ST.TournamentTable(1, 3, 6, { blinds: { sb: 50, bb: 100, ante: 100 }, anteType: 'big-blind' }); AU.attach(t, { anteType: 'individual' }); t.setNextStacks(Array(6).fill(2000)); t.startHand();
  assert.ok(t.audit.problems.some((p) => p.code === 'forced-bets' || p.code === 'pot'), 'big-blind ante played as individual');
});

test('the dealer (simulator process) runs a tournament session: levels, breaks, pause / resume, deferred save, restart and resume from a save', () => {
  let now = 0; const S = setupOf('tournament-6max', 'turbo-hands', { payouts: TS.payoutPreset('top-2', 300), so: { levelHands: 2, breakEvery: 2, breakSeconds: 30 } }), sent = [], rec = [];
  const d = new FD.TableDealer({ table: 1, seed: 5, setup: S, now: () => now, send: (m) => sent.push(m), record: (e) => rec.push(e), handGapMs: 1 }); d.w = 800; d.h = 500;
  assert.ok(d.ts); d.start(); assert.equal(d.t.status, 'playing');
  const f = d.frame(); assert.equal(f.width, 800);
  const pol = new ST.ScriptedPolicy(5);
  assert.equal(d.pauseTournament().paused, true); assert.deepEqual(d.legal(), { fold: false, check: false, call: false, raise: false, allin: false }, 'no controls while paused');
  d.onAction({ control: 'fold', rev: d.rev }); assert.equal(rec[rec.length - 1].result, 'paused');
  assert.equal(d.resumeTournament().paused, false);
  let saved = null; const r1 = d.saveTournament((t) => { saved = t; }); assert.equal(r1.deferred, true);
  while (d.t.status === 'playing') { const a = pol.decide(d.t); d.t.execute(d.t.request(a.type, a.amount, 1), 1); now += 1000; d.scheduleNextHand(); }
  assert.ok(saved, 'the deferred save was written when the hand ended'); assert.ok(rec.some((e) => e.kind === 'saved' && e.deferred));
  for (let g = 0; g < 50000 && !d.ts.complete; g++) { if (d.t.status === 'playing') { const a = pol.decide(d.t); d.t.execute(d.t.request(a.type, a.amount, 1), 1); now += 1000; d.scheduleNextHand(); } else { now += 1000; d.start(); } }
  assert.ok(rec.some((e) => e.kind === 'level-change')); assert.ok(rec.some((e) => e.kind === 'break'), 'a break was announced'); assert.ok(rec.some((e) => e.kind === 'tournament-complete' && e.report && e.report.paidOut === 300)); assert.equal(d.audit.problemCount, 0);
  const sm = d.summary(); assert.ok(sm.tournamentReport.complete);
  const r = d.restartTournament(); assert.equal(r.ok, true); assert.ok(d.t.hand <= 1); assert.ok(rec.some((e) => e.kind === 'restarted'));
  // a new dealer continues the saved tournament
  const e = new FD.TableDealer({ table: 1, seed: 5, setup: S, resumeState: saved, now: () => now, send: () => {}, record: () => {} }); e.w = 800; e.h = 500;
  assert.equal(e.t.hand, JSON.parse(JSON.parse(saved).body).table.hand); e.start(); assert.equal(e.t.status, 'playing'); d.dispose(); e.dispose();
  // the tournament panel text
  const SIM = require('../src/sim-display.js'), p = SIM.tournamentPanelText(e.ts.info(), e.ts.report()); assert.match(p.info[0], /^LEVEL \d+\/12 /); assert.equal(p.seats.length, 6);
  const L = new Set(Object.keys(SIM.LETTERS).concat([' '])); for (const line of p.info.concat(p.seats)) for (const ch of line) assert.ok(L.has(ch), 'the panel font has ' + JSON.stringify(ch));
});
