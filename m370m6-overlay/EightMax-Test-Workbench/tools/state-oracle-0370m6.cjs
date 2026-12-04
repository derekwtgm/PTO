#!/usr/bin/env node
'use strict';
/*
 * EightMax Test Workbench 0.37.0 Milestone 6 - FRAME-BY-FRAME STATE ORACLE.
 *
 * Plays tables of the bundled simulator dealer (tournament and cash, six- and eight-max) with scripted decisions, renders every frame the
 * simulator draws, reads it through the Workbench's own production reader (SC.tableReader, OCR) and hand tracker (HS.HandStateEngine), and
 * compares EVERY ACCEPTED reading with the simulator's authoritative state (the dealer's players: stacks, bets, folded, cards; the cash
 * seat states; the hand number; the button). Readings are taken the way the Workbench can actually see a table:
 *   every   - one reading after every action (the Milestone 5 tracking test)
 *   sparse  - each reading is missed with probability --miss (multi-table capture: actions happen between two readings)
 *   late    - the first reading of the session is taken only after --late actions (the Workbench starts watching a table mid-hand)
 *   gaps    - capture outages: occasionally no reading for 3-12 actions in a row
 * Scripted decisions and offline fixtures only; no solver.
 *
 * A reading the tracker REFUSES is safe (the table pauses, nothing is sent) and is counted. A reading it ACCEPTS that disagrees with the
 * oracle is a SILENT CONTRADICTION (always a failure). Also measured: untracked hands, persistent stalls (3+ consecutive dealt hands
 * untracked), players with chips classified as eliminated, eliminations missed, stale stacks, occupancy disagreements.
 *
 * Usage: node tools/state-oracle-0370m6.cjs [--quick] [--out FILE]   (exit 0 = no silent contradiction and no persistent stall)
 */
const path = require('path'), fs = require('fs');
const R = path.join(__dirname, '..', 'src');
const ST = require(path.join(R, 'sim-tournament.js')), TS = require(path.join(R, 'tournament-structure.js')), SC = require(path.join(R, 'simulator-controls.js')), HS = require(path.join(R, 'hand-state.js')), FD = require(path.join(R, 'fixture-dealer.js')), C = require(path.join(R, 'sim-cash.js'));

function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const levelsOf = (S) => S.levels.map((l) => ({ sb: l.small, bb: l.big, ante: S.anteType === 'none' ? 0 : l.ante }));

/** Build a dealer + engine for one case. kind: tournament (structure preset) or cash (option set). */
function makeCase(c) {
  const seats = c.format.endsWith('6max') ? 6 : 8; let clock = 0; let d, eng;
  if (c.format.startsWith('tournament')) {
    const S = c.levelHands ? TS.structureFromOptions({ preset: c.preset, levelHands: c.levelHands }) : TS.preset(c.preset);
    const { setup } = ST.setupFromOptions({ format: c.format, structure: S, payouts: TS.payoutPreset('top-3', 1000), ...(c.stack ? { stack: c.stack } : {}) });
    d = new FD.TableDealer({ table: 1, seed: c.seed, setup, send: () => {}, now: () => clock });
    eng = new HS.HandStateEngine(1, { track: true, seats, expectedLayout: 'eightmax-' + seats + 'max-v2', tournament: c.mode || 'auto', anteType: S.anteType, structure: levelsOf(S) });
  } else {
    const { setup } = C.cashFromOptions({ format: c.format, ...(c.cash || C.ACCEPTANCE_PRESET) }), wr = C.workbenchRules(setup);
    d = new FD.TableDealer({ table: 1, seed: c.seed, setup, cashEvents: true, send: () => {}, now: () => clock });
    eng = new HS.HandStateEngine(1, { track: true, seats, expectedLayout: 'eightmax-' + seats + 'max-v2', tournament: 'off', cash: true, ...wr.stakes, straddle: wr.cash.straddle || undefined, rake: wr.cash.rake || undefined });
  }
  d.w = 800; d.h = 500; return { d, eng, seats, tick: (ms) => { clock += ms; } };
}

/** The simulator's truth for one seat. */
function truth(d, i) {
  const t = d.t, p = t.players[i], cash = !!d.cash, st = cash && t.seatState ? t.seatState[i] : null;
  const dealtIn = Array.isArray(p.cards) && p.cards.length > 0;
  if (cash) return { stack: p.stack, dealtIn, occupancy: dealtIn ? 'in-hand' : (st === 'empty' ? 'empty' : 'not-dealt-in'), eliminated: false };
  return { stack: p.stack, dealtIn, occupancy: dealtIn ? 'in-hand' : 'not-dealt-in', eliminated: !dealtIn && p.stack === 0 && (p.total || 0) === 0 };
}

function runCase(c) {
  const { d, eng, seats, tick } = makeCase(c), pol = new ST.ScriptedPolicy(c.seed, c.style), rnd = rng(c.seed * 7919 + 17), reader = SC.tableReader(1, seats, 800);
  const m = { case: c, frames: 0, read: 0, accepted: 0, refused: 0, ocrFailures: 0, refusalCodes: {}, silent: [], chipsButEliminated: 0, missedEliminations: 0, staleStacks: 0, occupancy: 0, handMismatch: 0, buttonMismatch: 0, hands: 0, untrackedHands: 0, maxConsecutiveUntracked: 0, persistentStalls: 0, recoveries: 0, oracleAudit: 0 };
  let actions = 0, gap = 0, untrackedRun = 0, handActs = 0, openingRead = false, handCodes = {}; const seenUntracked = new Set();
  m.untrackedDespiteOpening = 0; m.untrackedDespiteOpeningExamples = [];
  const note = (k, detail) => { if (m.silent.length < 40) m.silent.push({ hand: d.t.hand, kind: k, detail }); };
  const look = () => {
    m.frames++;
    if (c.sampling === 'late' && actions < (c.late || 12)) return;
    if (c.sampling === 'sparse' && rnd() < (c.miss || 0.5)) return;
    if (c.sampling === 'gaps') { if (gap > 0) { gap--; return; } if (rnd() < 0.04) { gap = 3 + Math.floor(rnd() * 10); return; } }
    m.read++;
    const r = reader.observe(d.frame(), { heroSeat: d.view, capturedAt: 0 }); if (!r.ok) { m.ocrFailures++; return; }
    if (handActs === 0 && d.t.status === 'playing') openingRead = true;   // 0.37.0 M6: the hand's opening position (forced bets only) was read
    const x = eng.ingest(r.observation);
    if (!x.accepted) { m.refused++; for (const i of x.issues) handCodes[i.code] = (handCodes[i.code] || 0) + 1; for (const i of x.issues) m.refusalCodes[i.code] = (m.refusalCodes[i.code] || 0) + 1; return; }
    m.accepted++; const s = x.state;
    if (s.hand !== d.t.hand) { m.handMismatch++; note('hand', 'tracker ' + s.hand + ' simulator ' + d.t.hand); }
    if (s.button !== d.t.dealer) { m.buttonMismatch++; note('button', 'tracker ' + s.button + ' simulator ' + d.t.dealer); }
    for (let i = 0; i < seats; i++) {
      const tr = truth(d, i), sv = s.seats[i], ts = eng.tour && eng.tour.seats ? eng.tour.seats[i] : null;
      if (sv.stackKnown === false && tr.dealtIn) { m.staleStacks++; note('stack', 'seat ' + i + ' is dealt in but the tracker says its stack was not read'); }
      if (sv.stackKnown !== false && sv.stack !== tr.stack) { m.staleStacks++; note('stack', 'seat ' + i + ' tracker ' + sv.stack + ' simulator ' + tr.stack + ' screen ' + (r.observation.seats[i] && r.observation.seats[i].stack) + ' seat state ' + (d.t.seatState ? d.t.seatState[i] : '-') + ' hand status ' + d.t.status + ' tracker status ' + sv.status + ' tracked ' + (s.tracking && s.tracking.status)); }
      const engElim = sv.status === 'eliminated' || (ts && ts.status === 'eliminated');
      if (engElim && (tr.stack > 0 || (tr.dealtIn && d.t.status !== 'complete')))   // 0.37.0 M6: a busted all-in player still SHOWS cards when the hand is complete - that is an elimination, not a contradiction
       { m.chipsButEliminated++; note('eliminated-with-chips', 'seat ' + i + ' stack ' + tr.stack + ' dealt in ' + tr.dealtIn + ' (screen ' + sv.status + ', seating ' + (ts && ts.status) + ')'); }
      if (!d.cash && tr.eliminated && ts && ts.status === 'in-play' && s.status !== 'complete' && s.hand > 1) { m.missedEliminations++; note('missed-elimination', 'seat ' + i + ' has no chips and is not dealt in; seating says in-play'); }
      if (d.cash && engElim) { m.occupancy++; note('occupancy', 'cash seat ' + i + ' (' + tr.occupancy + ') classified eliminated'); }
      const inHand = sv.status === 'active' || sv.status === 'all-in' || (sv.status === 'folded' && (sv.total || 0) > 0) || sv.inHand === true;
      if (inHand && !tr.dealtIn) { m.occupancy++; note('occupancy', 'seat ' + i + ' tracker in hand (' + sv.status + ') simulator not dealt in'); }
    }
  };
  d.start();
  for (let g = 0; g < (c.maxSteps || 40000); g++) {
    look();
    if (d.t.status === 'playing') { const a = pol.decide(d.t); d.t.execute(d.t.request(a.type, a.amount, 1), 1); actions++; handActs++; tick(c.actionMs || 6000); }
    else {
      look(); tick(12000); m.hands = d.t.hand;
      const ts = eng.trackingStatus(); const ut = ts.untrackedHands || 0;
      if (ut > m.untrackedHands) { untrackedRun += ut - m.untrackedHands; m.untrackedHands = ut; if (openingRead) { m.untrackedDespiteOpening++; if (m.untrackedDespiteOpeningExamples.length < 5) m.untrackedDespiteOpeningExamples.push({ hand: d.t.hand, codes: handCodes, lastIssue: eng.tr && eng.tr.lastIssue || null }); } } else untrackedRun = 0;
      handActs = 0; openingRead = false; handCodes = {};
      m.maxConsecutiveUntracked = Math.max(m.maxConsecutiveUntracked, untrackedRun); if (untrackedRun === 3) m.persistentStalls++;
      if (c.hands && d.t.hand >= c.hands) break;
      if (d.start() === false && (d.ts ? d.ts.complete : d.session && d.session.stopped)) { look(); break; }
    }
  }
  const ts = eng.trackingStatus(); m.untrackedHands = ts.untrackedHands || 0; m.recoveries = eng.tr.recoveries || 0; m.trackingStatus = ts.status;
  m.oracleAudit = d.audit ? (typeof d.audit.summary === 'function' ? d.audit.summary().problems : d.audit.problemCount) : 0;
  m.silentContradictions = m.handMismatch + m.buttonMismatch + m.staleStacks + m.chipsButEliminated + m.missedEliminations + m.occupancy;
  d.dispose(); return m;
}

function matrix(quick) {
  const cases = [], seeds = quick ? [4, 5] : [4, 5, 7, 11];
  const tour = [['standard-time'], ['turbo-hands'], ['hyper-turbo-hands'], ['deep-time']];
  const samplings = [{ sampling: 'every' }, { sampling: 'sparse', miss: 0.5 }, { sampling: 'sparse', miss: 0.8 }, { sampling: 'late', late: 5 }, { sampling: 'gaps' }];
  for (const format of ST.SIMULATOR_FORMATS) for (const [preset] of tour) for (const seed of seeds) for (const sm of samplings) cases.push({ format, preset, seed, mode: 'auto', ...sm });
  const cashSets = [{ name: 'acceptance (straddle, rake, rebuy, top-up)', cash: C.ACCEPTANCE_PRESET }, { name: 'no straddle, no rake', cash: { stack: 10000 } }];
  for (const format of C.CASH_FORMATS) for (const cs of cashSets) for (const seed of seeds) for (const sm of samplings) cases.push({ format, cashName: cs.name, cash: cs.cash, seed, hands: quick ? 40 : 80, ...sm });
  return cases;
}

function main() {
  const a = process.argv.slice(2), quick = a.includes('--quick'), oi = a.indexOf('--out'), out = oi >= 0 ? a[oi + 1] : null;
  const t0 = Date.now(), results = matrix(quick).map(runCase);
  const sum = (k) => results.reduce((s, r) => s + (r[k] || 0), 0);
  const codes = {}; for (const r of results) for (const [k, v] of Object.entries(r.refusalCodes)) codes[k] = (codes[k] || 0) + v;
  const summary = { cases: results.length, frames: sum('frames'), readings: sum('read'), accepted: sum('accepted'), refused: sum('refused'), ocrFailures: sum('ocrFailures'), hands: sum('hands'), untrackedHands: sum('untrackedHands'), recoveries: sum('recoveries'), persistentStalls: sum('persistentStalls'),
    silentContradictions: sum('silentContradictions'), chipsButEliminated: sum('chipsButEliminated'), missedEliminations: sum('missedEliminations'), untrackedDespiteOpening: sum('untrackedDespiteOpening'), staleStacks: sum('staleStacks'), occupancy: sum('occupancy'), handMismatch: sum('handMismatch'), buttonMismatch: sum('buttonMismatch'), oracleAuditProblems: sum('oracleAudit'), refusalCodes: codes };
  const bySampling = {}; for (const r of results) { const k = r.case.format.split('-')[0] + ':' + r.case.sampling + (r.case.miss ? '@' + r.case.miss : ''); const b = bySampling[k] || (bySampling[k] = { cases: 0, hands: 0, untrackedHands: 0, untrackedDespiteOpening: 0, persistentStalls: 0, silent: 0, refused: 0, accepted: 0 }); b.cases++; b.untrackedDespiteOpening += r.untrackedDespiteOpening; b.hands += r.hands; b.untrackedHands += r.untrackedHands; b.persistentStalls += r.persistentStalls; b.silent += r.silentContradictions; b.refused += r.refused; b.accepted += r.accepted; }
  const rep = { format: 'eightmax-state-oracle', version: 1, tool: 'tools/state-oracle-0370m6.cjs', quick, at: new Date().toISOString(), durationMs: Date.now() - t0, summary, bySampling, failures: results.filter((r) => r.silentContradictions || r.persistentStalls || r.oracleAudit).map((r) => ({ case: r.case, silentContradictions: r.silentContradictions, persistentStalls: r.persistentStalls, maxConsecutiveUntracked: r.maxConsecutiveUntracked, untrackedDespiteOpening: r.untrackedDespiteOpening, untrackedDespiteOpeningExamples: r.untrackedDespiteOpeningExamples, examples: r.silent.slice(0, 6), refusalCodes: r.refusalCodes })) };
  if (out) fs.writeFileSync(out, JSON.stringify(rep, null, 1));
  console.log(JSON.stringify({ summary, bySampling }, null, 1));
  process.exitCode = summary.silentContradictions === 0 && summary.persistentStalls === 0 && summary.oracleAuditProblems === 0 ? 0 : 1;
}
if (require.main === module) main();
module.exports = { runCase, matrix, truth, makeCase };
