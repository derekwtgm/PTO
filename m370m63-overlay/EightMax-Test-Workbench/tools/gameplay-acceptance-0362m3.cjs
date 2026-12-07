#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.36.2 Milestone 3: GAMEPLAY RELIABILITY ACCEPTANCE - tournaments with eliminations, hand recovery, multi-table
 * stability and long campaigns, with REAL windows, REAL capture and REAL input on Windows (or the fake host with --fake: logic self-check,
 * never Windows evidence). Environments, registration and request accounting come from tools/lifecycle-acceptance-0362m2.cjs.
 *
 *   node tools/gameplay-acceptance-0362m3.cjs [--fake] [--suite acceptance|stability|campaign|t5] [--only T1,T2,...] [--out FILE]
 *        t5 (0.36.2 M3.2): [--repeat N]  T5 (active table closed) and T5P (table paused by an action its table did not apply, then closed)
 *        stability: [--tables 1,2,5,8] [--seconds 60]        campaign: [--tables 1] [--hands 120] [--max-minutes 30]
 *
 * acceptance  T1 hands that start with eliminated players (the Milestone 2 stall)   T2 a tournament played to its end (normal stop)
 *             T3 untracked hand at start -> recovery at the next verified hand        T4 think-time holds (one seat, consecutive streets)
 *             T5 two tables: eliminations on one, the other closes                  T6 emergency stop right after an elimination
 * stability   N tables (default 1, 2, 5 and 8) play short-stack tournaments; one table is closed and reopened (fresh registration), all
 *             tables are emergency-stopped and resumed by the operator; finished tournaments are replaced by new ones
 * campaign    tournaments played to the end one after another (fresh table, fresh registration each time) until --hands completed hands
 * Every confirmed action is matched, in order, against the dealer's own record (the oracle: what the table accepted). Counted: hands
 * completed, actions attempted / confirmed, incorrect clicks, invalid wagers, actions the table applied that the Workbench did not
 * confirm (missed transitions), refused readings by reason, reconstruction failures, unexpected pauses, recoveries, eliminations, final
 * player count. A finished tournament is a normal end, never a stall. The mouse moves by itself on Windows: do not touch it.
 */
const path = require('path'), fs = require('fs'), os = require('os');
const M2 = require('./lifecycle-acceptance-0362m2.cjs');
const { ROOT, FAKE, until, since, settleWithin, withTimeout, Scope } = M2;
const src = (m) => require(path.join(ROOT, 'src', m));
const SCH = src('input-scheduler.js'), XA = src('execution-adapters.js'), LC = src('window-lifecycle.js'), EM = src('engine.js'), TL = src('action-timeline.js');
const BT = src('boundary-trace.js'); const HTR = require('./host-trace-0370m61.cjs');   // 0.37.0 M6.1: host request trace   // 0.37.0 M6.1: hand-boundary trace (frames encoded with IC below)
const FP = require(path.join(__dirname, '..', 'src', 'frame-pool.js'));   // 0.37.0 M6.3: the captured-frame pool (its counters go into the report)
const RS = require('./resource-sampler-040.cjs');   // 0.36.2 M4.0: CPU / memory / GPU of the processes during multi-table runs
const SCR = src('simulator-controls.js');
/** 0.37.0 M6.2 (measurement only): the sizes of the stores the harness keeps, sampled with its memory - which of them grows with the run. */
function retainedCounts(rec, timelines, slots) {
  const ht = M2.HOST_TRACE.trace, live = (slots || []).filter((sl) => sl.t), sum = (f) => live.reduce((a, sl) => { try { return a + (f(sl.t) || 0); } catch (e) { return a; } }, 0);
  return { diagEvents: rec.events.length, diagEpisodes: rec.episodes.size, timelines: timelines.length !== undefined ? timelines.length : timelines.items.length, hostTraceRing: ht ? ht.ring.length : null, hostTraceDurations: ht ? Object.values(ht.byKind).reduce((a, v) => a + v.length, 0) : null, hostTraceSnapshots: ht ? ht.snapshots.length : null,
    readerCache: SCR.readerCacheStats().entries, tables: live.length, generations: (slots || []).reduce((a, sl) => a + (sl.generation || 0), 0), tournamentsKept: (slots || []).reduce((a, sl) => a + sl.tournaments.length, 0),
    boundaryEntries: sum((t) => t.btrace && t.btrace.entries.length), boundaryFrames: sum((t) => t.btrace && t.btrace.frames.length), boundaryDumps: sum((t) => t.btrace && t.btrace.dumps.length), engineRejections: sum((t) => t.engine.rejections.length), engineFrameIds: sum((t) => t.engine.tr.frames.size), tableLog: sum((t) => t.log.length), unconfirmedKept: sum((t) => t.unconfirmed && t.unconfirmed.length) };
}
const LS = LC.STATES, mono = () => performance.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; };
const SEED = Number(arg('seed', '0')) || 0;   // 0.37.0 M6.1: the simulator's deal seed (default: the run order, as before) - replays and reproductions
const SUITE = arg('suite', 'acceptance'), ONLY = (arg('only', '') || '').split(',').filter(Boolean);
const OUT = arg('out', path.join(ROOT, 'reports', '0.36.2-m3-gameplay-' + SUITE + (FAKE ? '-fake' : '') + '.json'));
const GAP = FAKE ? { handGapFake: 400 } : { handGap: 1200 };          // a realistic pause between hands (the hand result stays visible)
const SHORT3 = [0, 250, 0, 0, 250, 0, 0, 250], M2STALL = [2390, 2140, 0, 2490, 2490, 8000, 0, 2490], TINY = [120, 120, 400, 120, 120, 400, 120, 120];
const tableOpts = { identityCheckMs: 5000 };
// 0.37.0 M2: --format tournament-6max | tournament-8max plays the stability / sustained / campaign suites on tournament tables of that
// format (tools/test-table-035.cjs --format; the Workbench table is told the seat count). Stacks given for eight seats are cut to the
// format's seats. Without --format: the unchanged Milestone 4.0 eight-seat table.
// 0.37.0 M3: --suite cash --format cash-6max | cash-8max: N tables (--tables, default 1) play CASH sessions (sim-cash.js acceptance preset:
// 2 BB straddle, 5 % rake capped at 3 BB, automatic rebuys, top-ups, players joining / leaving / sitting out between hands) until --hands
// hands are completed or --max-minutes; the Workbench tracks every hand with the straddle and rake rules and tournament seating rules off.
const FORMAT = arg('format', null), SEATN = FORMAT === 'tournament-6max' || FORMAT === 'cash-6max' ? 6 : 8, CASHFMT = FORMAT === 'cash-6max' || FORMAT === 'cash-8max';
if (FORMAT !== null && !['tournament-6max', 'tournament-8max', 'cash-6max', 'cash-8max'].includes(FORMAT)) { console.error('Invalid --format (tournament-6max, tournament-8max, cash-6max or cash-8max)'); process.exit(2); }
if (FORMAT !== null && !CASHFMT && !['stability', 'sustained', 'campaign'].includes(SUITE)) { console.error('--format tournament-* applies to the stability, sustained and campaign suites (the acceptance scenarios are eight-seat situations)'); process.exit(2); }
if (CASHFMT !== (SUITE === 'cash')) { console.error(SUITE === 'cash' ? 'The cash suite needs --format cash-6max or cash-8max' : 'Invalid --format: cash formats are played by --suite cash'); process.exit(2); }
// 0.37.0 M2: the dealer's independent rules audit (src/sim-audit.js) of every hand the table played: problems found (null = no audit)
const auditOf = (orc) => (orc && orc.audit ? { problems: orc.audit.problems, hands: orc.audit.stats && orc.audit.stats.hands, first: (orc.audit.firstProblems || []).slice(0, 3), ...(orc.audit.cash ? { cash: true, stats: orc.audit.stats, rakeTotal: orc.audit.rakeTotal } : {}), ...(orc.audit.stats && orc.audit.stats.levelsChecked !== undefined ? { levels: { levelsChecked: orc.audit.stats.levelsChecked, levelChanges: orc.audit.stats.levelChanges, maxLevel: orc.audit.stats.maxLevel, bbAnteHands: orc.audit.stats.bbAnteHands, bbAnteShort: orc.audit.stats.bbAnteShort, placesChecked: orc.audit.stats.placesChecked, breaksChecked: orc.audit.stats.breaksChecked || 0 } } : {}) } : null);
// 0.37.0 M3: the dealer's cash session at the end of a table generation (accounting, seat changes)
const cashOf = (orc) => (orc && orc.session ? { reconciled: orc.session.report.reconciled, totals: orc.session.report.totals, counts: orc.session.report.counts, endReason: orc.session.endReason } : null);
const ckAudit = (ck, res) => { if (!FORMAT) return; const a = res.slots.flatMap((sl) => sl.tournaments).map((x) => x.audit).filter(Boolean);
  ck('independent rules audit of every simulated hand (' + FORMAT + '): positions, blinds, action order, side pots, payouts, chip conservation, ' + (CASHFMT ? 'straddle, rake, stacks carried with buy-ins / rebuys / top-ups / cash-outs' : 'eliminations') + ' - no problem', a.length > 0 && a.every((x) => x.problems === 0), { tournamentsAudited: a.length, handsAudited: a.reduce((k, x) => k + (x.hands || 0), 0), problems: a.reduce((k, x) => k + x.problems, 0), first: a.flatMap((x) => x.first).slice(0, 3) }); };
// 0.37.0 M5: --structure PRESET (src/tournament-structure.js) plays the tournament suites with PROGRESSIVE blinds: the simulator is
// started with the structure (tools/test-table-035.cjs --structure / --ante-type / --level-hands, no breaks unless --break-every) and the
// Workbench table is told every level's stakes and the ante type; the dealer's audit checks every level and the big-blind ante.
const TSTRUCT = require(path.join(ROOT, 'src', 'tournament-structure.js')), STRUCT = arg('structure', null);
if (STRUCT !== null && (!FORMAT || CASHFMT)) { console.error('--structure needs --format tournament-6max or tournament-8max'); process.exit(2); }
const STRUCT_OPTS = STRUCT === null ? null : { preset: STRUCT, ...(arg('ante-type', null) ? { anteType: arg('ante-type') } : {}), ...(arg('level-hands', null) ? { progression: 'hands', levelHands: Number(arg('level-hands')) } : {}), ...(arg('level-seconds', null) ? { progression: 'time', levelSeconds: Number(arg('level-seconds')) } : {}) /* 0.37.0 M6 */, breakEvery: Number(arg('break-every', '0')), breakSeconds: Number(arg('break-seconds', '0')) };
const STRUCTURE = STRUCT_OPTS ? TSTRUCT.structureFromOptions(STRUCT_OPTS) : null;
const structSimArgs = () => (STRUCTURE ? ['--structure', STRUCT, ...(STRUCT_OPTS.anteType ? ['--ante-type', STRUCT_OPTS.anteType] : []), ...(STRUCT_OPTS.levelHands ? ['--progression', 'hands', '--level-hands', String(STRUCT_OPTS.levelHands)] : []), ...(STRUCT_OPTS.levelSeconds ? ['--progression', 'time', '--level-seconds', String(STRUCT_OPTS.levelSeconds)] : []), '--break-every', String(STRUCT_OPTS.breakEvery), '--break-seconds', String(STRUCT_OPTS.breakSeconds)] : []);
// 0.37.0 M5: with --structure, the levels the dealer's audit checked independently: blinds raised during play, big-blind antes
const ckLevels = (ck, res) => { if (!STRUCTURE) return; const a = res.slots.flatMap((sl) => sl.tournaments).map((x) => x.audit && x.audit.levels).filter(Boolean), sum = (k) => a.reduce((n, x) => n + (x[k] || 0), 0);
  const d = { tournaments: a.length, levelsChecked: sum('levelsChecked'), levelChanges: sum('levelChanges'), maxLevel: Math.max(0, ...a.map((x) => x.maxLevel || 0)), bbAnteHands: sum('bbAnteHands'), bbAnteShort: sum('bbAnteShort'), placesChecked: sum('placesChecked'), breaksChecked: sum('breaksChecked') };
  ck('progressive blinds (' + STRUCT + ', ' + STRUCTURE.anteType + ' ante): the blinds went up during play, every hand\'s level was checked independently and the Workbench tracked the hands at every level', a.length > 0 && d.levelChanges > 0 && d.levelsChecked > 0 && (STRUCTURE.anteType !== 'big-blind' || d.bbAnteHands > 0), d);
  // 0.37.0 M6: --expect-breaks (long time-based sustained tournaments): at least one break was taken and checked by the audit (no hand
  // dealt during it), and play went on at a later level after it
  if (process.argv.includes('--expect-breaks')) ck('tournament breaks: at least one break taken, no hand dealt during a break, play resumed at the next level afterwards', d.breaksChecked > 0 && d.levelChanges > 0, d); };
const fitSeats = (a) => (a && FORMAT ? a.slice(0, SEATN) : a);

/* ---------------- oracle cross-check ---------------- */
const norm = (h) => LC.normHwnd(h);
function oracleFor(list, w) { const m = list.filter((o) => o.hwnd && norm(o.hwnd) === norm(w.hwnd)); return m.length ? m[m.length - 1] : list.find((o) => o.table === w.table && !o.closed) || null; }
// 0.37.0 M6: the in-order cross-check lives in tools/cross-check-0370m6.cjs (tested on its own; root cause 13)
const { crossCheck, appliedEventFor, faultEffect, fullLog } = require('./cross-check-0370m6.cjs');   // 0.37.0 M6.3: fullLog = the whole table log
/** Per-hand facts from the tracker's ACCEPTED states (who was dealt in, heads-up, all-ins, side pots, eliminations at settlement). */
function observeHands(t, facts) {
  const e = t.engine, orig = e.ingest.bind(e), un = t.untrackedHandSet || (t.untrackedHandSet = new Set());   // 0.36.2 M4.0
  e.ingest = (obs) => {
    const r = orig(obs), ut = e.tr && e.tr.untracked; if (ut && Number.isInteger(ut.hand) && un.size < 5000) un.add(ut.hand);
    if (r.accepted && r.state && r.state.hand !== null) {
      const s = r.state, f = facts.get(s.hand) || { hand: s.hand, dealtIn: null, headsUp: false, allIn: false, sidePots: 0, eliminatedAtSettlement: 0, settled: false };
      if (s.handStart && f.dealtIn === null) { f.dealtIn = s.participants; f.headsUp = !!s.headsUp; }
      if (s.seats.some((q) => q.status === 'all-in')) f.allIn = true; if (s.sidePots && s.sidePots.length > f.sidePots) f.sidePots = s.sidePots.length;
      if (s.status === 'complete' && s.settlement && s.settlement.ok && !f.settled) { f.settled = true; f.eliminatedAtSettlement = (s.settlement.eliminated || []).length; }
      facts.set(s.hand, f); if (facts.size > 5000) facts.delete(facts.keys().next().value);
    }
    return r;
  };
}
function handSummary(all) {
  const hs = all.filter((f) => f.dealtIn !== null);
  return { handsObserved: hs.length, allEightDealtIn: hs.filter((f) => f.dealtIn === 8).length, withEliminatedSeats: hs.filter((f) => f.dealtIn < 8).length, headsUp: hs.filter((f) => f.headsUp).length,
    allIn: hs.filter((f) => f.allIn).length, sidePots: hs.filter((f) => f.sidePots > 1).length, endingWithElimination: hs.filter((f) => f.eliminatedAtSettlement > 0).length, endingWithTwoOrMoreEliminations: hs.filter((f) => f.eliminatedAtSettlement > 1).length,
    dealtInHistogram: hs.reduce((a, f) => { a[f.dealtIn] = (a[f.dealtIn] || 0) + 1; return a; }, {}) };
}
// A hand in which NOBODY had to act (every remaining player all-in from the antes and blinds) is dealt, run out and settled at once, so
// its opening may never be on screen: the tracker refuses it as missed / untracked - correctly, it needed no input. With the dealer's
// oracle such refusals are told apart from a missed hand that DID need decisions (only those count as reconstruction failures).
function tableStats(t, orc) {
  const r = t.report(), gs = t.gameplayStatus(), rej = {}, acted = orc ? new Set((orc.accepted || []).map((a) => a.hand)) : null, noDecision = new Set();
  const handOf = (d) => { const m = /hand (\d+)/i.exec(d || ''); return m ? Number(m[1]) : null; };
  for (const x of t.engine.rejections) { const i = x.issues[0], k = i.code, h = handOf(i.detail); rej[k] = (rej[k] || 0) + 1; if (acted && ['missed-hand-start', 'untracked-hand'].includes(k) && h !== null && !acted.has(h)) noDecision.add(h); }
  const noDecisionRefusals = acted ? t.engine.rejections.filter((x) => { const i = x.issues[0], h = handOf(i.detail); return i.code === 'missed-hand-start' && h !== null && noDecision.has(h); }).length : 0;
  return { outcomes: { ...(t.m.outcomes || {}) }, attempted: t.m.attempted, confirmed: t.m.confirmed, rejected: t.m.rejected, ambiguous: t.m.ambiguous, timedOut: t.m.timedOut, uncertain: t.m.uncertain, cancelled: t.m.cancelled, deadlineMisses: t.m.deadline,
    frames: t.m.frames, refusedReadings: t.m.rejectedFrames, refusalCodes: rej, reconstructionFailures: Object.entries(rej).filter(([k]) => !['untracked-hand', 'stale-observation'].includes(k)).reduce((a, [, v]) => a + v, 0) - noDecisionRefusals,
    // 0.37.0 M6.2: readings refused by the tracker's frame-identity check (two frames combined, or a misread). They stay counted in
    // reconstructionFailures above, like every refusal; this count names them (reported as a warning in every suite)
    frameMismatches: rej['frame-mismatch'] || 0, openingsConfirmedAfterRefusal: gs.tracking.openingsConfirmedAfterRefusal || 0, revisionReuses: gs.tracking.revisionReuses || 0, stableBitMismatches: gs.tracking.stableBitMismatches || 0,
    untrackedHands: gs.tracking.untrackedHands, untrackedHandsWithoutDecision: noDecision.size, untrackedHandsNeedingInput: Math.max(0, gs.tracking.untrackedHands - noDecision.size), recoveries: gs.tracking.recoveries, eliminationsSeen: t.m.eliminationsSeen, verifyingSteps: t.m.verifyingSteps, gameplay: gs.code, gameplayEpisodes: gs.episodes,
    lifecycle: t.lc.state, completed: t.completed, tournamentRemaining: gs.tournament.remaining, latencyMs: r.latencyMs,
    // 0.36.2 M4.0 (one hero seat per table): decisions the table's own action clock took because the Workbench had not acted in time
    heroTimeouts: orc && orc.counts ? orc.counts.timeoutActions || 0 : 0, botActions: orc && orc.counts ? orc.counts.botActions || 0 : 0,
    // 0.36.2 M4.0: a hand the Workbench did not see from its opening is never acted in (the Milestone 3 rule), so the clock takes the seat's
    // decision there by design (every table's first hand when the bots start before the Workbench observes); only a timeout in a hand the
    // Workbench TRACKED is a decision it was too late for (capacity)
    heroTimeoutsInUntrackedHands: ((orc && orc.timeouts) || []).filter((x) => t.untrackedHandSet && t.untrackedHandSet.has(x.hand)).length,
    heroTimeoutsInTrackedHands: Math.max(0, (orc && orc.counts ? orc.counts.timeoutActions || 0 : 0) - ((orc && orc.timeouts) || []).filter((x) => t.untrackedHandSet && t.untrackedHandSet.has(x.hand)).length),
    // 0.36.2 M4.0: presses the driver's press guard found on ANOTHER window (the target closed or was covered at that instant; released off
    // the control it reached, so no click was completed there; the action is not repeated)
    misdirectedPresses: fullLog(t).filter((e) => /press-misdirected/.test(e.reason || '')).length,
    // 0.37.0 M6.3: capture transport (raw frames, host waits), frame stamp checks (torn / damaged / missing), how each action was confirmed
    // (state, journal, both; after the hand ended), journal findings and the size of the action history
    transport: r.transport || null, frameStamp: r.frameStamp || null, confirmation: r.confirmation || null, actionHistory: r.actionHistory ? { total: r.actionHistory.total, kept: r.actionHistory.kept } : null };
}

/* ---------------- scenarios ---------------- */
const ACCEPTANCE = {
  T1: ['Hands that start with eliminated players are tracked (the Milestone 2 stall)', async (env) => {
    const { checks, ck } = M2.checker(), s = await M2.setup(env, 1, { stacks: M2STALL, ...GAP, options: tableOpts }), [t] = s.tables;
    try {
      const hands = () => new Set(fullLog(t).filter((e) => e.status === 'confirmed').map((e) => e.hand)).size;
      await until(() => hands() >= 4 || t.completed, FAKE ? 120000 : 300000);
      const o = oracleFor(await s.fx.oracle(true), s.ws[0]), x = crossCheck(t, o), st = tableStats(t, o);
      ck('play continued over 4+ hands (Milestone 2 stopped at the first hand after an elimination)', hands() >= 4 || !!t.completed, hands());
      ck('no hand refused as missed or untracked', st.untrackedHands === 0 && !st.refusalCodes['missed-hand-start'] && !st.refusalCodes['untracked-hand'], st.refusalCodes);
      ck('the eliminated seats 2 and 6 were recognised (not treated as folds)', t.engine.tournamentStatus().eliminated.map((e) => e.seat).filter((q) => q === 2 || q === 6).length === 2, t.engine.tournamentStatus().eliminated);
      ck('every confirmed action matches the dealer, in order', x.wrongActions === 0 && x.confirmedNotApplied === 0, x);
      ck('no incorrect click, no invalid wager', x.incorrectClicks === 0 && x.invalidWagers === 0, x);
      ck('no uncertain / ambiguous / timed-out action', st.uncertain + st.ambiguous + st.timedOut === 0, [st.uncertain, st.ambiguous, st.timedOut]);
      return { checks, metrics: { hands: hands(), crossCheck: x, table: st } };
    } finally { await s.done(); }
  }],
  T2: ['A tournament is played to its end; the end is a normal stop', async (env) => {
    const { checks, ck } = M2.checker(), s = await M2.setup(env, 1, { stacks: SHORT3, ...GAP, options: tableOpts }), [t] = s.tables;
    try {
      await settleWithin(s.runs[0], FAKE ? 240000 : 600000); const tEnd = mono();
      const o = oracleFor(await s.fx.oracle(true), s.ws[0]), x = crossCheck(t, o), st = tableStats(t, o), winner = o ? o.state.stacks.findIndex((v) => v > 0) : -1, funded = o ? o.state.stacks.filter((v) => v > 0).length : null;
      ck('the table recognised the end of the tournament', !!t.completed, t.completed); ck('the winner is the dealer\'s winner', !!t.completed && t.completed.winner === winner, [t.completed && t.completed.winner, winner]);
      ck('one player holds every chip (final player count 1)', funded === 1, o && o.state.stacks);
      ck('lifecycle STOPPED with cause tournament-complete; run() ended', t.lc.state === LS.STOPPED && t.lc.cause.kind === 'tournament-complete', t.lc.state + ' / ' + (t.lc.cause && t.lc.cause.kind));
      ck('dashboard message: "Tournament finished. Automated gameplay has stopped normally."', t.lc.message()[1] === 'Tournament finished. Automated gameplay has stopped normally.' && t.gameplay.code === 'tournament-complete');
      ck('eliminations during play were recognised', st.eliminationsSeen >= 2, st.eliminationsSeen);
      // A hand in which NOBODY had to act (every remaining player all-in from the blinds and antes) is dealt, run out and settled at once,
      // so its opening may never be on screen: such a hand is refused as missed / untracked - it needed no input - and nothing else may be.
      const acted = new Set(((o && o.accepted) || []).map((a) => a.hand)), handOf = (d) => { const m = /hand (\d+)/i.exec(d || ''); return m ? Number(m[1]) : null; }, noInput = new Set();
      const other = t.engine.rejections.filter((r) => { const i = r.issues[0], h = handOf(i.detail); if (['missed-hand-start', 'untracked-hand'].includes(i.code) && h !== null && !acted.has(h)) { noInput.add(h); return false; } return true; });
      // the TRACKER may refuse nothing else; a frame the reader could not read at all (on a real desktop: a capture taken while the window
      // repaints) is refused safely and only reported - unless such frames are not rare (more than 5 % of all readings)
      const unreadable = Math.max(0, st.refusedReadings - t.engine.rejections.length);
      ck('the tracker refused no reading (except the unseen opening of a hand that needed no decision)', other.length === 0, { refusalCodes: st.refusalCodes, handsWithoutDecisions: [...noInput], other: other.slice(0, 3).map((r) => r.issues[0].code + ': ' + r.issues[0].detail) });
      ck('frames the reader could not read are rare (at most 5 % of readings; each refused, never guessed)', unreadable <= Math.max(1, Math.floor(0.05 * st.frames)), { unreadableFrames: unreadable, readings: st.frames });
      ck('every confirmed action matches the dealer, in order; nothing applied unconfirmed', x.wrongActions === 0 && x.confirmedNotApplied === 0 && x.appliedNotConfirmed === 0, x);
      ck('no incorrect click, no invalid wager', x.incorrectClicks === 0 && x.invalidWagers === 0, x);
      await sleep(FAKE ? 300 : 2000); ck('no capture and no input after the end', since(env.log, 'input', s.ws[0].hwnd, tEnd) === 0 && since(env.log, 'capture', s.ws[0].hwnd, tEnd) === 0, [since(env.log, 'input', s.ws[0].hwnd, tEnd), since(env.log, 'capture', s.ws[0].hwnd, tEnd)]);
      ck('Resume does not restart a finished tournament', t.resume() === false);
      return { checks, metrics: { hands: o && o.hands, crossCheck: x, table: st } };
    } finally { await s.done(); }
  }],
  T3: ['A hand first seen after its opening: untracked, no input; recovery at the next verified hand', async (env) => {
    const { checks, ck } = M2.checker(); let acted = null;
    const s = await M2.setup(env, 1, { ...GAP, actionTimeout: FAKE ? 300 : 900, clockUntilHand: 1, options: tableOpts, beforeRun: async (fx) => { acted = await fx.act(1, 'call'); } }), [t] = s.tables, w = s.ws[0];
    try {
      let tU = null, tR = null; const conds = [];
      await until(() => { const c = t.gameplay.code; if (conds[conds.length - 1] !== c) conds.push(c); const ts = t.engine.trackingStatus(); if (tU === null && ts.status === 'untracked-hand') tU = mono(); if (tR === null && t.m.handRecoveries >= 1) tR = mono(); return tR !== null && t.m.confirmed >= 4; }, FAKE ? 60000 : 240000, 10);
      const ts = t.engine.trackingStatus(), o = oracleFor(await s.fx.oracle(true), w), x = crossCheck(t, o);
      ck('an action happened before automation started (call by the player to act)', !!(acted && acted.accepted), acted);
      ck('hand 1 was untracked (missed-hand-start), with its reason shown', ts.untrackedHands === 1 && tU !== null && (ts.lastRecovery ? ts.lastRecovery.cause === 'missed-hand-start' : false), ts);
      ck('no input while the hand was untracked', tU !== null && tR !== null && since(env.log, 'input', w.hwnd, tU) - since(env.log, 'input', w.hwnd, tR) === 0);
      ck('the table\'s own clock (not the Workbench) finished hand 1', x.timeoutActions > 0, x.timeoutActions);
      ck('recovered automatically at hand 2 (counted)', ts.recoveries === 1 && ts.lastRecovery && ts.lastRecovery.toHand === 2, ts.lastRecovery);
      const at = (c) => conds.indexOf(c); ck('conditions: waiting for a valid hand > verifying > playing', at('waiting-next-hand') >= 0 && at('waiting-next-hand') < at('verifying') && at('verifying') < at('playing'), conds.join(' > '));
      ck('play continues after the recovery (4+ confirmed actions)', t.m.confirmed >= 4, t.m.confirmed);
      ck('every confirmed action matches the dealer; no incorrect click', x.wrongActions === 0 && x.confirmedNotApplied === 0 && x.incorrectClicks === 0, x);
      return { checks, metrics: { conditions: conds, tracking: ts, crossCheck: x } };
    } finally { await s.done(); }
  }],
  T4: ['Think-time holds: one seat acting on consecutive streets with every control hidden (pre-existing defect fixed in M3)', async (env) => {
    const { checks, ck } = M2.checker(), s = await M2.setup(env, 1, { ...GAP, turnDelay: 1500, turnDelayFake: 500, options: tableOpts }), [t] = s.tables;
    try {
      await until(() => t.m.confirmed >= 15 || t.lc.is(LS.SAFETY_PAUSED), FAKE ? 120000 : 300000);
      const o = oracleFor(await s.fx.oracle(true), s.ws[0]), x = crossCheck(t, o), st = tableStats(t, o);
      ck('15 actions confirmed through the holds', t.m.confirmed >= 15, t.m.confirmed); ck('never safety-paused by an unconfirmable action', !t.lc.history.some((h) => h.to === LS.SAFETY_PAUSED), t.lc.history.map((h) => h.to).join(' > '));
      ck('no controls-disagree refusal', !st.refusalCodes['controls-disagree'], st.refusalCodes); ck('every confirmed action matches the dealer; no incorrect click', x.wrongActions === 0 && x.confirmedNotApplied === 0 && x.incorrectClicks === 0, x);
      return { checks, metrics: { crossCheck: x, table: st } };
    } finally { await s.done(); }
  }],
  // 0.36.2 M3.2: T5 strengthened (event timeline, numbered assertions 1-9, bounded event-based waits, input-confirmation evidence) and
  // T5P - the operator's failure reproduced on purpose: table 2 is PAUSED by an action its table received but did not apply, then closed
  T5: ['Two tables: eliminations on both, one window closes; no input crosses tables', (env) => t5Scenario(env, { pausedFirst: false })],
  T5P: ['Two tables: table 2 paused by an action its table did not apply, then its window closes (the operator failure, reproduced)', (env) => t5Scenario(env, { pausedFirst: true })],
  T6: ['Emergency stop right after an elimination: stop wins, no input, no automatic recovery', async (env) => {
    const { checks, ck } = M2.checker(), s = await M2.setup(env, 1, { stacks: TINY, ...GAP, options: tableOpts }), [t] = s.tables, w = s.ws[0];
    try {
      await until(() => t.m.eliminationsSeen >= 1, FAKE ? 90000 : 300000); ck('an elimination was recognised', t.m.eliminationsSeen >= 1, t.m.eliminationsSeen);
      await env.estop(); s.sched.emergencyStop('M3 acceptance'); t.safetyPause('emergency-stop', 'emergency stop (M3 acceptance)'); const te = mono();
      await sleep(FAKE ? 600 : 3000);
      ck('SAFETY_PAUSED by the emergency stop', t.lc.state === LS.SAFETY_PAUSED && t.lc.cause.kind === 'emergency-stop', t.lc.state); ck('gameplay condition: emergency stop', t.gameplay.code === 'emergency-stop', t.gameplay.code);
      ck('no input while the stop is latched', since(env.log, 'input', w.hwnd, te) === 0); ck('no automatic recovery', t.lc.transition(LS.RECOVERY_PENDING, { kind: 'auto' }).refused === 'operator-required');
      const arm = await env.session.request('arm'); ck('the driver refuses to arm while the stop is latched', arm.ok === false, arm.code);
      await env.resetEstop(); s.sched.reset();
      return { checks, metrics: { table: tableStats(t) } };
    } finally { await env.resetEstop().catch(() => null); await s.done(); }
  }],
};


/* ---------------- 0.36.2 M3.2: T5 - window loss with two tables, active or paused ---------------- */
const IC = src('image-codec.js');
// 0.37.0 M6.2 (one-table memory slope): evidence frames kept as PNG, the recorder's in-memory bound (tools/evidence-frames-0370m62.cjs)
const EF = require('./evidence-frames-0370m62.cjs');
/** Events in order (ms since the scenario started): lifecycle transitions, scheduler invalidations / rejections of table 2, the close, unconfirmed inputs. */
function t5Timeline() {
  const t0 = mono(), events = [], at = () => Math.round(mono() - t0);
  return { t0, events, at, add: (kind, d) => { events.push({ ms: at(), kind, ...(d || {}) }); if (events.length > 400) events.splice(1, 50); },
    sched: (k, d) => { if (k === 'invalidated' || k === 'invalidated-repeat' || k === 'registered' || (k === 'rejected' && d && d.code === 'target-lost')) events.push({ ms: at(), kind: 'scheduler-' + k, table: d && d.table, registrationId: d && d.registrationId, code: d && d.code, dropped: d && d.dropped, cancelledRunning: d && d.cancelledRunning }); } };
}
/** Oracle facts of one table around an unconfirmed input (graded by the TOOL only; the Workbench never reads the oracle). */
async function oracleAround(fx, table, atMs, spanMs = 8000) {
  const out = { table, summary: null, events: [] };
  try { const list = await fx.oracle(true), o = list.find((x) => x.table === table && !x.closed) || list.find((x) => x.table === table); if (o) out.summary = { hands: o.hands, rev: o.rev, accepted: (o.accepted || []).length, counts: o.counts, lastShown: o.lastShown || null, dropPending: o.dropPending || 0, state: o.state && { hand: o.state.hand, status: o.state.status, actor: o.state.actor, revision: o.state.revision } }; } catch (e) { out.summaryError = e.message; }
  const keep = (e) => e && Math.abs(Number(e.t) - atMs) <= spanMs && ['mouse-down', 'mouse-up', 'double-click', 'action', 'shown', 'hand-start', 'hand-complete', 'test-control', 'release-without-action', 'closed', 'closed-by-user', 'resize', 'moved', 'minimized'].includes(e.kind);
  const slim = (e) => { const { state, after, ...rest } = e; return rest; };
  try {
    if (fx.oracleEvents) out.events = fx.oracleEvents.filter((e) => e.table === table && keep(e)).map(slim);
    else if (fx.oracleDir) { const f = path.join(fx.oracleDir, 'oracle-table-' + String(table).padStart(2, '0') + '.jsonl'); if (fs.existsSync(f)) { const tail = fs.readFileSync(f, 'utf8').split('\n').slice(-3000); for (const l of tail) { if (!l.trim()) continue; try { const e = JSON.parse(l); if (keep(e)) out.events.push(slim(e)); } catch (x) { /* partial line */ } } } }
  } catch (e) { out.eventsError = e.message; }
  if (out.events.length > 120) out.events = out.events.slice(-120);
  return out;
}
/** 0.37.0 M6.1: the simulator's own record of one table for hands [from, to] (graded by the TOOL only; the Workbench never reads it): every
 *  hand-start / hand-complete with its state, and the presses, actions and window events between them. */
async function oracleHands(fx, table, generation, from, to) {
  const out = { table, generation, from, to, events: [] }, inRange = (e) => Number.isInteger(e.hand) ? e.hand >= from && e.hand <= to : e.state && Number.isInteger(e.state.hand) ? e.state.hand >= from && e.state.hand <= to : false;
  const slim = (e) => (e.kind === 'hand-start' || e.kind === 'hand-complete' || e.kind === 'tournament-complete' ? e : (({ state, after, ...rest }) => ({ ...rest, hand: state && state.hand }))(e));
  try {
    let list = null;
    if (fx.oracleEvents) list = fx.oracleEvents.filter((e) => e.table === table);
    else if (fx.oracleDir) { const f = path.join(fx.oracleDir, 'oracle-table-' + String(table).padStart(2, '0') + (generation ? '-g' + generation : '') + '.jsonl'); if (fs.existsSync(f)) list = fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch (x) { return null; } }).filter(Boolean); }
    if (list) { let on = false; for (const e of list) { if (inRange(e)) on = true; else if (on && Number.isInteger(e.state && e.state.hand) && e.state.hand > to) break; if (on || inRange(e)) out.events.push(slim(e)); } }
  } catch (e) { out.eventsError = e.message; }
  if (out.events.length > 600) out.events = out.events.slice(-600);
  return out;
}
/** Save the evidence of every unconfirmed input of a scenario (JSON + the window's own frames before / after as PNG). */
function saveUnconfirmed(id, list) {
  const files = [];
  for (const u of list) {
    const base = 'unconfirmed-' + id + '-table' + u.rec.table + '-' + u.rec.seq;
    try { fs.writeFileSync(path.join(M2.WORK, base + '.json'), JSON.stringify({ ...JSON.parse(JSON.stringify(u.rec)), oracle: u.oracle || null, scenarioMs: u.ms }, null, 1)); files.push(base + '.json'); } catch (e) { files.push(base + '.json not written: ' + e.message); }
    for (const k of ['before', 'after']) { const img = u.rec.images && u.rec.images[k]; if (!img) continue; try { fs.writeFileSync(path.join(M2.WORK, base + '-' + k + '.png'), Buffer.from(IC.encodePng(img))); files.push(base + '-' + k + '.png'); } catch (e) { /* evidence is best effort */ } }
  }
  return files;
}
/** 0.36.2 M4.0: evidence of every unconfirmed input of a stability / sustained run: the table's evidence record (status, inputs, timeline,
 *  window state) + the window's OWN events (presses, releases, keys, actions, frames shown) from 6 s before to 2 s after, and the frames
 *  before / after as PNG. Written into the work folder as unconfirmed-<suite>-table<N>-<seq>.json (+ .png). Best effort. */
// 0.37.0 M6: every playSlots run has its own tag in the evidence file names. Until Milestone 5 the names held only the suite, table,
// generation and sequence number, so a later scenario's record overwrote an earlier one (CI run 47359422143: one of the three M5
// stability records was replaced by the M8 scenario's record of the same table).
let SLOT_RUN = 0;
const pressAtOf = (u) => { const d = (u.rec && u.rec.driver) || {}; return Number.isFinite(d.repliedAtWallMs) ? d.repliedAtWallMs : null; };
// 0.37.0 M6.1: every window's own record (oracle files of a Windows run; empty in the fake run) for the host-trace reconciliation
function loadOracleWindows(oracleDir) {
  const out = []; if (!oracleDir || !fs.existsSync(oracleDir)) return out;
  for (const f of fs.readdirSync(oracleDir).filter((x) => /^oracle-table-\d+/.test(x))) {
    const lines = fs.readFileSync(path.join(oracleDir, f), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
    const ready = lines.find((e) => e.kind === 'ready'); out.push({ file: f, hwnd: ready && ready.hwnd ? LC.normHwnd(ready.hwnd) : null, lines });
  }
  return out;
}
function saveSlotEvidence(list, oracleDir, runTag, reconciliation) {
  const files = [];
  // 0.36.2 M4.0: every oracle file is read once; per unconfirmed input the evidence holds the table's own events from 10 s before to 3 s
  // after the record and - from every OTHER window - the presses, releases, lost clicks and actions within 1.5 s of the driver's reply
  // (a press that Windows routed elsewhere shows up there, not in the target's own record)
  let all = null;
  const load = () => {
    if (all) return all; all = [];
    try {
      if (oracleDir && fs.existsSync(oracleDir)) for (const f of fs.readdirSync(oracleDir).filter((x) => /^oracle-table-\d+/.test(x))) {
        const lines = fs.readFileSync(path.join(oracleDir, f), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
        const ready = lines.find((e) => e.kind === 'ready'); all.push({ file: f, hwnd: ready && ready.hwnd ? LC.normHwnd(ready.hwnd) : null, lines });
      }
    } catch (e) { all.error = e.message; }
    return all;
  };
  const OWN = ['mouse-down', 'mouse-up', 'double-click', 'key', 'action', 'shown', 'timeout-action', 'bot-action', 'hand-start', 'hand-complete', 'release-without-action'], OTHER = ['mouse-down', 'mouse-up', 'double-click', 'action', 'release-without-action'];
  const slim = (f, e) => ({ file: f, ...e, state: undefined, after: undefined });
  for (const u of list) {
    const base = 'unconfirmed-' + SUITE + '-' + (runTag || 'run') + '-table' + u.table + '-g' + u.generation + '-' + (u.rec.seq === undefined ? files.length : u.rec.seq), events = [], others = [];
    try {
      const o = load(), me = LC.normHwnd(u.hwnd), d = u.rec.driver || {}, pressAt = Number.isFinite(d.repliedAtWallMs) ? d.repliedAtWallMs : null;
      for (const x of o) {
        if (x.hwnd === me) { for (const e of x.lines) if (e.t >= u.at - 10000 && e.t <= u.at + 3000 && OWN.includes(e.kind)) events.push(slim(x.file, e)); }
        else if (pressAt !== null) { for (const e of x.lines) if (e.t >= pressAt - 1500 && e.t <= pressAt + 1500 && OTHER.includes(e.kind)) others.push(slim(x.file, e)); }
      }
      if (o.error) events.push({ error: o.error });
    } catch (e) { events.push({ error: e.message }); }
    // 0.37.0 M6: the simulator's own record decides what happened to the action (never assumed): applied (an 'action' event of this
    // window for the same hand and seat, after the record's decision reading) or not applied
    // (root cause 14, Windows CI run 47412019320: an earlier street's action of the same seat was taken for it) - same street, and only an
    // action the simulator recorded at or after the driver's reply to this press
    const appliedEv = appliedEventFor(events, u.rec, pressAtOf(u));
    const pressedOther = others.filter((e) => e.kind === 'mouse-down').length;
    // 0.37.0 M6.3: the Workbench's own late evidence (the journal of the first stamped frame read after the action was left unconfirmed)
    // beside the simulator's record; oracleAvailable says whether the simulator's record was there to compare with (not in a --fake run)
    const late = u.rec.lateEvidence || null, oracleAvailable = (() => { try { const o = load(); return Array.isArray(o) && o.length > 0; } catch (e) { return false; } })();
    const recon = { file: base + '.json', table: u.table, outcome: u.rec.outcome || null, inputStatus: u.rec.inputStatus, oracleApplied: !!appliedEv, appliedAction: appliedEv ? appliedEv.applied : null, pressesInOtherWindowsNearReply: pressedOther,
      lateEvidence: late ? late.status : null, lateEvidenceAfterMs: late ? late.afterMs : null, oracleAvailable };
    if (reconciliation) reconciliation.push(recon);
    try { fs.writeFileSync(path.join(M2.WORK, base + '.json'), JSON.stringify({ ...JSON.parse(JSON.stringify({ ...u.rec, images: undefined })), recordedAt: u.at, oracleReconciliation: recon, windowEvents: events, otherWindowEvents: others }, null, 1)); files.push(base + '.json'); } catch (e) { files.push(base + '.json not written: ' + e.message); }
    // 0.37.0 M6.2: the PNG bytes made when the record was taken (keepEvidenceFrames); a record without them is encoded here as before
    for (const k of ['before', 'after']) { try { const png = EF.evidencePng(u, k); if (!png) continue; fs.writeFileSync(path.join(M2.WORK, base + '-' + k + '.png'), png); files.push(base + '-' + k + '.png'); } catch (e) { /* best effort */ } }
  }
  return files;
}
async function t5Scenario(env, o) {
  const { checks, ck } = M2.checker(), tl = t5Timeline(), unconf = [], warn = (name, pass, detail) => { const r = ck(name, pass, detail); checks[checks.length - 1].warning = true; return r; };
  const s = await M2.setup(env, 2, { stacks: TINY, ...GAP, options: tableOpts, onSchedulerEvent: tl.sched }), [t1, t2] = s.tables, [w1, w2] = s.ws;
  for (const t of s.tables) { t.lc.on((ev) => tl.add('lifecycle', { table: ev.table, from: ev.from, to: ev.to, cause: ev.cause && ev.cause.kind, source: ev.cause && ev.cause.source })); t.onUnconfirmed = (rec) => { const u = { rec, ms: tl.at() }; unconf.push(u); tl.add('unconfirmed-input', { table: rec.table, inputStatus: rec.inputStatus, control: rec.control, reason: rec.reason }); u.pending = oracleAround(s.fx, rec.table, Date.now()).then((x) => { u.oracle = x; }); }; }
  const inputs = (w, from, to) => env.log.filter((e) => e.kind === 'input' && e.hwnd === LC.normHwnd(w.hwnd) && e.at >= from && (to === undefined || e.at < to)).length;
  const probes = (w, from) => env.log.filter((e) => e.kind === 'probe' && e.hwnd === LC.normHwnd(w.hwnd) && e.at >= from).length;
  const metrics = { variant: o.pausedFirst ? 'paused-then-closed' : 'active-close' };
  let cleaned = false;
  try {
    // 1-2. both tables start and act
    await until(() => t1.lc.history.some((h) => h.to === LS.ACTIVE) && t2.lc.history.some((h) => h.to === LS.ACTIVE), FAKE ? 30000 : 90000);
    ck('1. both tables started (REGISTERED -> ACTIVE: identity verified, first reading accepted)', t1.lc.history.some((h) => h.to === LS.ACTIVE) && t2.lc.history.some((h) => h.to === LS.ACTIVE), [t1.lc.state, t2.lc.state]);
    const t2Held = () => t2.lc.is(LS.SAFETY_PAUSED) || !!t2.paused;
    await until(() => (t1.m.confirmed >= 2 || !!t1.completed) && (t2.m.confirmed >= 2 || t2Held()), FAKE ? 90000 : 300000);
    ck('2. both tables performed confirmed actions', t1.m.confirmed >= 1 && t2.m.confirmed >= 1, [t1.m.confirmed, t2.m.confirmed]);
    if (o.pausedFirst) {
      // the operator's condition: table 2's next click is delivered but its table does not apply it -> no change for the whole
      // confirmation window -> "rejected" -> paused. Milestone 3.1 left this table ACTIVE behind a gameplay pause and never noticed the close.
      const d = await s.fx.dropNextAction(2, 1); tl.add('test-control', { table: 2, control: 'drop-next-action', reply: d && (d.pending !== undefined ? d.pending : d.ok) });
      await until(() => t2.lc.is(LS.SAFETY_PAUSED) || t2.lc.terminal, FAKE ? 30000 : 60000); const tp = mono(); tl.add('table-2-paused', { state: t2.lc.state, cause: t2.lc.cause && t2.lc.cause.kind });
      const last = t2.log[t2.log.length - 1] || {};
      ck('P1. table 2 paused by the action its table did not apply: SAFETY_PAUSED (input-rejected), classified rejected-no-change', t2.lc.is(LS.SAFETY_PAUSED) && t2.lc.cause.kind === 'input-rejected' && last.inputClass === 'rejected-no-change', { lifecycle: t2.lc.state, cause: t2.lc.cause && t2.lc.cause.kind, inputClass: last.inputClass, reason: last.reason });
      await sleep(FAKE ? 2600 : 3500);   // the paused interval is 1 s: at least two health probes are due in this window
      const iWhile = inputs(w2, tp), p2 = probes(w2, tp), cWhile = env.log.filter((e) => e.kind === 'capture' && e.hwnd === LC.normHwnd(w2.hwnd) && e.at >= tp).length, gpc = t2.gameplay.code, op = oracleFor(await s.fx.oracle(true), w2), dc = (op && op.counts) || {};
      ck('P2. the unapplied action was not repeated and nothing resumed by itself (no input while paused; the table received exactly the one dropped press)', iWhile === 0 && t2.lc.is(LS.SAFETY_PAUSED) && !!t2.paused && dc.droppedByTest === 1, { inputsWhilePaused: iWhile, lifecycle: t2.lc.state, droppedByTest: dc.droppedByTest, accepted: dc.accepted });
      ck('P3. while paused the window is still monitored (identity probes continue; no capture, no input)', p2 >= 2 && cWhile === 0, { probesWhilePaused: p2, capturesWhilePaused: cWhile, health: t2.health && t2.health.snapshot().counts });
      ck('P4. evidence of the unapplied input recorded (region, point, scaling, client, driver result, lease, confirmation trace, frames)', t2.unconfirmed.length >= 1 && ((r) => !!(r.control && r.selectedPoint && r.clientAtReading && r.driver && r.scheduler && r.confirmation && r.confirmation.timeoutMs && r.frames && r.windowAfter))(t2.unconfirmed[t2.unconfirmed.length - 1]), t2.unconfirmed.length ? { inputStatus: t2.unconfirmed[0].inputStatus, control: t2.unconfirmed[0].control, windowAfter: t2.unconfirmed[0].windowAfter, polls: t2.unconfirmed[0].confirmation.polls } : 'none');
      ck('P5. gameplay condition shown: input confirmation failure', gpc === 'input-confirmation-failure', gpc);
    } else {
      await until(() => (t1.m.eliminationsSeen >= 1 || !!t1.completed) && (t2.m.confirmed >= 3 || t2Held()), FAKE ? 90000 : 300000);
    }
    const before2 = { lifecycle: t2.lc.state, cause: t2.lc.cause && t2.lc.cause.kind, gameplayPaused: !!t2.paused, confirmed: t2.m.confirmed, unconfirmedSoFar: t2.unconfirmed.length }; metrics.beforeClose = before2;
    // 3. close table 2's window
    const c1 = t1.m.confirmed, iBefore = inputs(w2, 0), tc = mono(); tl.add('close-requested', { table: 2, table2: before2 });
    const ex = await s.fx.close(2); tl.add('window-closed', { table: 2, exited: !!ex });
    ck('3. table 2 window closed (the test-table process exited)', !!ex, ex ? { code: ex.code } : 'no exit message within 10 s');
    // 4. the ORIGINAL identity is no longer valid (window-info for the registered handle, process and start time)
    const pr = await LC.probeIdentity(env.session, t2.identity); tl.add('identity-probe-by-test', { exists: pr.exists, matches: pr.matches, code: pr.code });
    ck('4. the original window identity is no longer valid', pr.exists === false || (pr.exists === true && pr.matches === false), { exists: pr.exists, matches: pr.matches, code: pr.code, problems: pr.problems });
    // 5. TARGET_LOST (bounded, event-based)
    const lost = await until(() => t2.lc.terminal, 15000), tLost = mono(); const detectMs = lost ? Math.round(tLost - tc) : null; tl.add(lost ? 'target-lost-observed' : 'target-lost-NOT-observed', { detectMs });
    ck('5. table 2 TARGET_LOST after its window closed', lost, { state: t2.lc.state, detectMs, source: t2.lost && t2.lost.source, previousState: t2.lost && t2.lost.previousState, gameplayHeldAtLoss: t2.lost && t2.lost.gameplayHeldAtLoss, reason: t2.lost && t2.lost.reason });
    // 6. its scheduler registration is invalidated (and nothing else is)
    const st = s.sched.status(), inv = tl.events.filter((e) => e.kind === 'scheduler-invalidated' && e.table === 2);
    ck('6. the scheduler blocks only table 2 (its registration revoked; table 1 still registered)', st.unavailableTables.join() === '2' && st.revokedRegistrations.some((r) => r.registrationId === t2.registrationId) && !st.revokedRegistrations.some((r) => r.registrationId === t1.registrationId) && st.registrations[1] === t1.registrationId && inv.length === 1, { unavailableTables: st.unavailableTables, revoked: st.revokedRegistrations.map((r) => r.table + ':' + r.registrationId), invalidationEvents: inv.length, cancellation: t2.cancellation });
    const j = await s.sched.submit({ table: 2, registrationId: t2.registrationId, kind: 'fold', deadline: mono() + 5000, run: async () => 'ran' });
    ck('6b. a later job of the lost registration is refused (target-lost)', j.ok === false && j.code === 'target-lost', j.code || j.ok);
    // 7. no input reached the closed window
    await sleep(FAKE ? 300 : 2000); const iAfter = inputs(w2, lost ? tLost : tc);
    ck('7. no input reached the closed window after the loss', iAfter === 0, { afterLoss: iAfter, betweenCloseAndLoss: lost ? inputs(w2, tc, tLost) : null, beforeClose: iBefore });
    // 8. table 1 unaffected
    await until(() => t1.m.confirmed >= c1 + 5 || !!t1.completed, FAKE ? 90000 : 300000);
    const x1 = crossCheck(t1, oracleFor(await s.fx.oracle(true), w1));
    ck('8a. table 1 keeps playing (or finished its tournament)', t1.m.confirmed >= c1 + 5 || !!t1.completed, [t1.m.confirmed - c1, !!t1.completed]);
    ck('8b. table 1 not lost, not invalidated; its registration is current', !t1.lc.terminal && s.sched.status().registrations[1] === t1.registrationId && !s.sched.status().unavailableTables.includes(1), { lifecycle: t1.lc.state, registration: s.sched.status().registrations[1] === t1.registrationId });
    ck('8c. table 1: every confirmed action matches its own dealer; no incorrect click', x1.wrongActions === 0 && x1.confirmedNotApplied === 0 && x1.incorrectClicks === 0, x1);
    if (!o.pausedFirst) ck('eliminations recognised on table 1', t1.m.eliminationsSeen >= 1 || !!t1.completed, t1.m.eliminationsSeen);
    // 9. cleanup
    await Promise.all(unconf.map((u) => u.pending)); const evidence = saveUnconfirmed(o.pausedFirst ? 'T5P' : 'T5', unconf);
    const runsBefore = s.runs.length, cleanupAt = tl.at(); tl.add('cleanup-started'); await s.done(); cleaned = true;
    const settled = await Promise.all(s.runs.map((r) => settleWithin(r, 1000)));
    ck('9. cleanup completed: both run loops ended, health monitors stopped, no input job left', runsBefore === 2 && settled.every((x) => x === 'done') && !t1.health.running && !t2.health.running && !s.sched.status().running && s.sched.status().queued.length === 0, { runs: settled, monitors: [t1.health.running, t2.health.running], scheduler: { running: s.sched.status().running, queued: s.sched.status().queued.length } });
    // input confirmation, reported separately (a WARNING, with evidence): an action that was sent but not confirmed, other than the
    // fault T5P induces on purpose and an action interrupted by the close itself, is a confirmation problem to investigate
    const induced = (u) => o.pausedFirst && u.rec.table === 2 && u.rec.inputStatus === 'rejected-no-change' && !unconf.slice(0, unconf.indexOf(u)).some((v) => v.rec.table === 2 && v.rec.inputStatus === 'rejected-no-change');
    const byClose = (u) => u.rec.table === 2 && u.ms >= tc - tl.t0 && u.rec.inputStatus === 'uncertain';
    // an action in flight when the scenario's own cleanup stops the tables is (correctly) uncertain - caused by the test, not a confirmation problem
    const byCleanup = (u) => u.ms >= cleanupAt && (u.rec.inputStatus === 'uncertain' || u.rec.inputStatus === 'cancelled-after-input');
    const other = unconf.filter((u) => !induced(u) && !byClose(u) && !byCleanup(u));
    warn('input confirmation: every action sent on either table was confirmed (an unconfirmed input is reported here with its evidence)', other.length === 0, other.length ? other.map((u) => ({ table: u.rec.table, inputStatus: u.rec.inputStatus, control: u.rec.control, reason: u.rec.reason, clickedAt: u.rec.clickedAt, hitClass: u.rec.hitClass, foregroundAfter: u.rec.windowAfter && u.rec.windowAfter.foreground, dpiScale: u.rec.displayScaling, dealer: u.oracle && u.oracle.summary && u.oracle.summary.counts && { accepted: u.oracle.summary.counts.accepted, staleClicks: u.oracle.summary.counts.staleClicks, illegal: u.oracle.summary.counts.illegal, downOutsideControls: u.oracle.summary.counts.downOutsideControls, droppedByTest: u.oracle.summary.counts.droppedByTest } })) : 'none');
    Object.assign(metrics, { table1: tableStats(t1), table2: tableStats(t2), crossCheck1: x1, detectMs, lossSource: t2.lost && t2.lost.source, lostWhile: t2.lost && { previousState: t2.lost.previousState, gameplayHeld: t2.lost.gameplayHeldAtLoss }, health2: t2.health.snapshot(), unconfirmedInputs: unconf.map((u) => ({ ms: u.ms, table: u.rec.table, inputStatus: u.rec.inputStatus, control: u.rec.control, cause: induced(u) ? 'induced by T5P (drop-next-action)' : byClose(u) ? 'the window was closed by the test' : byCleanup(u) ? 'stopped by the test cleanup' : 'NOT EXPLAINED by the test', oracle: u.oracle ? { summary: u.oracle.summary, events: u.oracle.events.length } : null })), evidenceFiles: evidence, timeline: tl.events });
    return { checks, metrics };
  } finally { if (!cleaned) { await Promise.all(unconf.map((u) => u.pending).filter(Boolean)).catch(() => null); try { saveUnconfirmed((o.pausedFirst ? 'T5P' : 'T5') + '-partial', unconf); } catch (e) { /* best effort */ } await s.done(); } }
}

/* ---------------- stability (N tables) and campaign: tournaments one after another, with faults ---------------- */
/* 0.37.0 M3: the authorization lasts as long as the run's own budget plus 15 minutes, in whole hours (1 hour for every run of
 * 45 minutes or less, so every earlier suite is unchanged; at most 8 hours). A run of 61 minutes previously met the 1-hour expiry, which
 * (correctly) emergency-stopped the tables. */
function authHoursFor(seconds) { return Math.min(8, Math.max(1, Math.ceil(((Number(seconds) || 0) + 900) / 3600))); }
async function playSlots(env, n, o) {
  // 0.36.2 M4.0: o.width / o.layout / o.stackChips / o.heroSeats + o.botThinkMs + o.actionTimeout (the one-player-per-table workload); the
  // defaults are exactly the Milestone 3.2 stability workload (800 px, grid up to 4 tables, cascade above, every seat played through the window)
  const fx = env.fixture(n, { ...(SEED ? { seed: SEED } : {}), stacks: fitSeats(o.stacks), ...(FORMAT ? { format: FORMAT } : {}), ...(STRUCTURE ? { structure: STRUCTURE, simArgs: structSimArgs() } : {}), ...GAP, width: o.width || 800, layout: o.layout || (n > 4 ? 'cascade' : 'grid'), ...(o.stackChips ? { stackChips: o.stackChips } : {}), ...(o.heroSeats ? { heroSeats: o.heroSeats, botThinkMs: o.botThinkMs || 800 } : {}), ...(o.actionTimeout ? { actionTimeout: o.actionTimeout } : {}) });
  const sc = new Scope('slots'), outer = M2.currentScope(); sc.onCleanup(() => fx.stop()); const ws = await fx.ready(), rec = new XA.DiagnosticsRecorder({ max: EF.DIAG_KEEP }); if (outer) outer.recorder(rec); const sched = new SCH.InputScheduler({ maxQueue: 32, onCancel: () => env.session.request('cancel-all'), ...M2.schedulerOptions() });
  const kept = { slots: null }, timelines = new TL.TimelineAggregator({ max: 50000 }), sampler = RS.start({ intervalMs: FAKE ? 2000 : 5000, system: !FAKE, spillDir: M2.WORK, retained: () => retainedCounts(rec, timelines, kept.slots) }), samplerAt = mono(), slot0 = env.api && env.api.slotStats ? env.api.slotStats() : null;   // 0.36.2 M4.0
  // 0.37.0 M6.2 (memory diagnosis, opt-in): EIGHTMAX_DIAG_HEAP_SNAPSHOTS="180,540" writes a V8 heap snapshot of this process at those
  // seconds into the work folder (gzip-compressed). Taking one pauses the harness for seconds and allocates a lot, so a run that takes
  // them is a DIAGNOSIS run (heapSnapshots in the report); the workflows set it only in dedicated diagnosis jobs, never in judged runs.
  const heapSnaps = [], heapTimers = String(process.env.EIGHTMAX_DIAG_HEAP_SNAPSHOTS || '').split(',').map(Number).filter((x) => Number.isFinite(x) && x > 0).slice(0, 4).map((sec) => {
    const tm = setTimeout(() => { const t1 = mono(); try { const v8 = require('v8'), zlib = require('zlib'), raw = path.join(M2.WORK, 'heap-' + (o.tag || SUITE) + '-' + sec + 's.heapsnapshot'); v8.writeHeapSnapshot(raw); const gz = raw + '.gz'; fs.writeFileSync(gz, zlib.gzipSync(fs.readFileSync(raw), { level: 6 })); fs.unlinkSync(raw);
      heapSnaps.push({ atS: sec, file: path.basename(gz), bytes: fs.statSync(gz).size, pauseMs: Math.round(mono() - t1) }); } catch (e) { heapSnaps.push({ atS: sec, error: String(e && e.message || e).slice(0, 200) }); } }, sec * 1000);
    if (tm.unref) tm.unref(); return tm; });
  const arm = await env.session.request('arm'); if (!arm.ok) throw new Error('arm refused: ' + arm.error);
  const slots = ws.map((w) => ({ w, t: null, run: null, generation: 0, tournaments: [], estopInputs: 0, facts: [], samples: { cursor: [], input: [], confirm: [], e2e: [], scheduleWait: [], anchorSlack: [], changeAge: [] }, inputStatus: {}, lossResponseMs: [] })), faults = { closeReopen: 0, estop: 0 }, violations = []; kept.slots = slots;
  // 0.36.2 M3.2: raw timing samples of every table generation (measurements only; the motion speed is unchanged)
  const collect = (sl, t) => { if (!t || t._collected) return; t._collected = true; const add = (k, a) => { for (const v of a || []) if (Number.isFinite(v)) sl.samples[k].push(v); }; add('cursor', t.m.cursor); add('input', t.m.input); add('confirm', t.m.confirmMs); add('e2e', t.m.e2e); add('scheduleWait', t.m.scheduleWait); add('anchorSlack', t.m.deadlineAnchorSlackMs); add('changeAge', t.m.changeAgeMs); for (const e of fullLog(t)) { const k = e.inputClass || e.status; sl.inputStatus[k] = (sl.inputStatus[k] || 0) + 1; } };
  let stopAll = false, completedHands = 0; const runTag = (o.tag || 'run') + '-' + (++SLOT_RUN), reconciliation = [];
  // 0.37.0 M6.3: the frame pool once every table of the run is stopped and disposed (filled in by the finally below: a captured frame that
  // is still outstanding then is a frame something kept without giving it back - a leak, which the run reports)
  const poolAfterCleanup = {};
  // 0.37.0 M6.1: an aborted run is recorded, not lost (see the catch around the run loop); the end-of-run reads of the simulator's own
  // record never throw: a reading that fails is recorded and counted as missing (the cross-check then reports what it could not compare)
  let aborted = null; const oracleReadErrors = [];
  const safeOracle = async (full) => { try { return await fx.oracle(full); } catch (e) { oracleReadErrors.push({ at: new Date().toISOString(), error: String(e && e.message || e), fixture: e && e.fixture || null }); return []; } };
  // 0.37.0 M6: a host-communication failure ('fetch failed', host not answering) during the harness's own steps (register a table, open its
  // capture, reopen a window, emergency stop / reset, oracle reads) is REPORTED and the run continues: bounded retries with back-off, then
  // the table is retired with a recorded violation. Until Milestone 5 one such failure threw out of the whole scenario (Milestone 4 baseline,
  // CI run 47343820342: the multi-table scenario ended after 'fetch failed' and the 7,200 s step limit).
  const hostErrors = [];
  const retryHost = async (label, fn, tries = 4) => { for (let i = 1; i <= tries; i++) { try { return { ok: true, value: await fn() }; } catch (e) { hostErrors.push({ label, attempt: i, error: String(e && e.message || e).slice(0, 200), atMs: Math.round(mono()) }); if (i < tries) await sleep(Math.min(8000, 1000 * 2 ** (i - 1))); } } return { ok: false }; };
  // 0.36.2 M4.0: every unconfirmed input of a multi-table run keeps its evidence (the table's record + the window's own events around it)
  const unconfirmed = [];
  // 0.37.0 M6.1: every table keeps a hand-boundary trace; a seating contradiction dumps it (readings, tracker state, frames as PNG) together
  // with the simulator's own record of the hands around it - once per hand, at most 6 per table
  const boundaryDumps = [];
  const onBoundaryDump = (sl) => (d) => {
    const name = 'boundary-' + runTag + '-t' + sl.w.table + '-g' + (sl.generation || 0) + '-h' + d.hand + '-' + d.reason + '.json';
    boundaryDumps.push({ file: name, table: sl.w.table, generation: sl.generation || 0, hand: d.hand, reason: d.reason, at: d.at, lastSettled: (d.entries[d.entries.length - 1] || {}).tracker && d.entries[d.entries.length - 1].tracker.lastSettled, issue: ((d.entries[d.entries.length - 1] || {}).issues || [])[0] || null });
    const doc = BT.BoundaryTrace.serialize(d, IC.encodePng);
    BT.BoundaryTrace.releaseDump(d);   // encoded above; the in-memory dump keeps no image (0.37.0 M6.3: and lets its frames go back to the pool)
    oracleHands(fx, sl.w.table, sl.generation || 0, Math.max(1, (d.hand || 1) - 2), (d.hand || 1) + 1).then((orc) => { try { fs.writeFileSync(path.join(M2.WORK, name), JSON.stringify({ ...doc, oracle: orc }) + '\n'); } catch (e) { /* evidence only */ } }, () => {});
  };
  const start = async (sl) => { const r = await M2.register(env, sl.w, { authHours: authHoursFor(o.seconds) }); const t = M2.table(env, sl.w, r, sched, rec, { options: { ...tableOpts, ...(o.tableOptions || {}) }, timelines, boundaryTrace: new BT.BoundaryTrace(sl.w.table, { dumpCodes: ['seating-contradiction', 'frame-mismatch'] }), onBoundaryDump: onBoundaryDump(sl), ...(FORMAT ? { format: FORMAT } : {}), ...(STRUCTURE ? { structure: STRUCTURE } : {}) }); t.onUnconfirmed = (u) => { if (unconfirmed.length < 40) unconfirmed.push(EF.keepEvidenceFrames({ rec: u, at: Date.now(), hwnd: sl.w.hwnd, table: sl.w.table, generation: sl.generation })); }; const op = await t.capture.open(); if (!op || op.ok !== true) throw new Error('capture refused'); const facts = new Map(); sl.facts.push(facts); observeHands(t, facts); sl.t = sc.table(t); if (outer) outer.watch(t); sl.run = sc.run(t.run(Infinity)); sl.startedAt = mono(); sl.lastConfirmed = 0; sl.lastProgress = mono(); sl.heroOutHand = undefined; sl.heroCheckAt = 0; };
  // 0.37.0 M6.2 (one-table memory slope): a table that has finished for good (stopped, run settled, disposed, graded and recorded) is let
  // go by both scopes, so its frames and records are not kept to the end of the run. The failure dump keeps a compact summary of it
  // (Scope.forget). A table whose run did not settle stays, so cleanup still stops and waits for it. Counted in the report (retiredTables).
  const retirement = { released: 0, kept: 0 };
  const retire = (sl, t, settled) => { const a = sc.forget(t, sl.run, settled); if (outer) outer.forget(t, null, settled); if (a) retirement.released++; else retirement.kept++; };
  const finish = async (sl, why) => {   // record the tournament, retire the table window, open a fresh one (new tournament, new registration)
    const t = sl.t, stopAt = Date.now(); t.stop(why); const settled = await settleWithin(sl.run, 15000); sl.byTestStop = (sl.byTestStop || 0) + stoppedByTest(t, stopAt); t.dispose(); collect(sl, t); const list = await fx.oracle(true), orc = oracleFor(list, sl.w), x = crossCheck(t, orc);
    const hands = orc ? orc.hands - (orc.state.status === 'playing' ? 1 : 0) : 0; completedHands += Math.max(0, hands);
    sl.tournaments.push({ table: sl.w.table, generation: sl.generation, audit: auditOf(orc), why, hands, completed: !!t.completed, winnerOk: t.completed ? orc && orc.state.stacks.findIndex((v) => v > 0) === t.completed.winner : null, finalPlayers: orc ? orc.state.stacks.filter((v) => v > 0).length : null, eliminations: orc ? orc.state.stacks.filter((v) => v === 0).length : null, crossCheck: x, stats: tableStats(t, orc), cash: cashOf(orc), seconds: Math.round((mono() - sl.startedAt) / 1000) });
    if (x.wrongActions || x.confirmedNotApplied || x.incorrectClicks || x.invalidWagers) violations.push('table ' + sl.w.table + ' generation ' + sl.generation + ' (' + why + '): ' + JSON.stringify({ ...x, clickKinds: undefined }).slice(0, 900));
    retire(sl, t, settled);
    try { await env.session.request('unregister-target', { hwnd: sl.w.hwnd }); } catch (e) { /* gone */ }
    if (stopAll) return;
    await windowChange('close table ' + sl.w.table, () => fx.close(sl.w.table)); const ro = await retryHost('reopen table ' + sl.w.table, () => windowChange('reopen table ' + sl.w.table, () => fx.reopen(sl.w.table))); if (!ro.ok) { sl.t = null; sl.retired = 'reopen failed'; violations.push('table ' + sl.w.table + ': could not be reopened (host communication) - retired'); return; }
    sl.w = ro.value; sl.generation++; const st = await retryHost('start table ' + sl.w.table, () => start(sl)); if (!st.ok) { sl.t = null; sl.retired = 'start failed'; violations.push('table ' + sl.w.table + ': could not be registered / opened (host communication) - retired'); }
  };
  // 0.37.0 M6 extra faults (--faults all). Each is applied to one live table; the table must refuse input while it cannot be used and must
  // be playing again (a new confirmed action) within 60 s, otherwise the run records a violation. Every fault is logged (faultLog).
  const faultLog = [];
  // 0.37.0 M6.2 (Milestone 6.1 lost release and eight-table misdirected press): the harness's OWN window changes - minimise, restore,
  // move / resize, focusing another table, closing and reopening a window - run inside the input scheduler's EXCLUSIVE lease: the
  // running press finishes first, no table's input starts while the window changes, and the lease is held until the window has reported
  // the change (test-table-035 answers then) plus a short settle for the activation it causes. A restored or reopened window activates
  // itself (SW_RESTORE / a new process's first window); in 6.1 that activation landed inside another table's press. In real use a person
  // restoring a window moves the mouse, which makes the driver yield (manual override); the fault injection bypasses that path, so it is
  // serialised here. The 3 s minimised period and the close detection are NOT inside the lease. --overlapping-faults keeps the
  // Milestone 6.1 behaviour (window changes at any moment) for a comparison run; the targeted activation-steal test covers the overlap.
  const OVERLAPPING_FAULTS = process.argv.includes('--overlapping-faults'), WINDOW_SETTLE_MS = FAKE ? 30 : 150, windowChanges = [];
  const windowChange = async (label, fn) => {
    if (OVERLAPPING_FAULTS) return fn();
    const r = await sched.exclusive(label, async () => { const v = await fn(); await sleep(WINDOW_SETTLE_MS); return v; }, { timeoutMs: 60000 });
    const e = { label, at: new Date().toISOString(), ok: r.ok, holdMs: Math.round(r.holdMs || 0), waitedMs: Math.round(r.waitedMs || 0) };
    if (r.ok && r.result && typeof r.result === 'object' && 'applied' in r.result) { e.applied = r.result.applied; if (r.result.waitedMs !== undefined) e.appliedMs = r.result.waitedMs; }
    if (!r.ok) { e.code = r.code; e.reason = String(r.reason || '').slice(0, 200); }
    windowChanges.push(e); if (windowChanges.length > 400) windowChanges.shift();
    if (!r.ok && r.code === 'emergency-stop') return fn();   // no input can run during an emergency stop: the change needs no lease
    if (!r.ok) throw Object.assign(new Error('window change "' + label + '" failed: ' + r.reason), { code: r.code });
    return r.result;
  };
  // 0.37.0 M6 (root cause 14): when each fault acted (wall clock), and which OTHER tables it disturbed. Restoring, opening or focusing one
  // table's window changes the foreground window; a press on another table that this lands on can lose its click (Windows CI run
  // 47412019320: table 2 restored 36 ms after table 1's mouse-down - the simulator applied nothing, the Workbench classified it 'rejected'
  // and safety-paused the table without repeating anything). Such a pause is the fault's effect, not a stall - but ONLY when the press lies
  // inside a fault window of another table and the simulator's own record agrees with the classification; otherwise it stays a violation.
  const faultWindows = [], faultEffects = [];
  // 0.37.0 M6 (root cause 17, Windows CI run 47412019320, t6-time-2x40): a scheduled tournament break (180 s there) deals no hand, so the
  // 120 s stall check and the 60 s fault-recovery limit ran out during it. A break is a planned pause (criteria C): its time does not
  // count - but ONLY while the simulator's own live state says the table is on a break (tournamentInfo.onBreak); the time is recorded.
  const BREAKS = !!(STRUCTURE && STRUCT_OPTS && STRUCT_OPTS.breakEvery > 0), breakLog = [];
  const onBreak = async (sl) => { if (!BREAKS || !sl.w) return false; try { const orc = oracleFor(await fx.oracle(false), sl.w); return !!(orc && orc.tournamentInfo && orc.tournamentInfo.onBreak); } catch (e) { return false; } };
  const faultCaused = async (sl) => {
    const t = sl.t, cause = t.lc.cause && t.lc.cause.kind; if (cause !== 'input-rejected' && cause !== 'unconfirmed-input') return null;
    const u = unconfirmed.slice().reverse().find((x) => x.table === sl.w.table && x.generation === sl.generation); const p = u ? pressAtOf(u) : null; if (p === null) return null;
    if (!faultWindows.some((f) => f.table !== sl.w.table)) return null;
    const orc = oracleFor(await fx.oracle(false), sl.w); if (!orc) return null;
    const eff = faultEffect({ table: sl.w.table, rec: u.rec, pressAt: p, faultWindows, accepted: orc.accepted, log: fullLog(t) }); if (!eff) return null;
    eff.generation = sl.generation; eff.cause = cause; faultEffects.push(eff); return eff.excused ? eff : null;
  };
  const extraFault = async (kind, no) => {
    const live = slots.filter((x) => x.t && !x.t.lc.terminal && !x.t.completed); if (!live.length) return;
    const sl = live[no % live.length], tb = sl.w.table, t = sl.t, t0f = mono(), rec = { kind, table: tb, generation: sl.generation }, fw = { kind, table: tb, from: Date.now(), to: null }; faults[kind] = (faults[kind] || 0) + 1; faultWindows.push(fw);
    env.hooks.activeFault = { kind, table: tb, generation: sl.generation, number: no, since: new Date(fw.from).toISOString(), phase: 'injecting' };   // 0.37.0 M6.1: named in a fixture-timeout diagnosis
    try {
      if (kind === 'minimize') {
        await windowChange('minimize table ' + tb, () => fx.minimize(tb)); await until(() => !t.lc.is(LS.ACTIVE), 10000); rec.leftActiveMs = Math.round(mono() - t0f); rec.stateWhileMinimized = t.lc.state;
        const tIn = mono(); await sleep(FAKE ? 300 : 3000); rec.inputRequestsWhileMinimized = since(env.log, 'input', sl.w.hwnd, tIn);
        if (rec.inputRequestsWhileMinimized) violations.push('table ' + tb + ': input requested while its window was minimised');
        await windowChange('restore table ' + tb, () => fx.restore(tb));
      } else if (kind === 'move-resize') {
        const c = sl.w.client || { x: 40, y: 40, w: 800 }, cw0 = c.w || 800, nw = cw0 >= 960 ? cw0 - 80 : cw0 + 80;   // stays >= 800 px: below that the Workbench (correctly) refuses to read digits rec.to = { x: (c.x || 40) + 37, y: (c.y || 40) + 23, w: nw }; await windowChange('move table ' + tb, () => fx.move(tb, rec.to.x, rec.to.y, nw));
      } else if (kind === 'focus-loss') {
        const other = live.find((x) => x !== sl); if (other) { const r = await windowChange('focus table ' + other.w.table, () => env.session.request('focus', { hwnd: other.w.hwnd })); rec.focusedOtherTable = !!(r && r.ok); } else rec.focusedOtherTable = 'n/a (one table)';
      } else if (kind === 'host-outage') {
        const ms = FAKE ? 800 : 3000, before = env.hooks.injectedFailures || 0; env.hooks.failUntil = mono() + ms; await sleep(ms + 200); env.hooks.failUntil = 0; rec.outageMs = ms; rec.injectedFailures = (env.hooks.injectedFailures || 0) - before;
        await sleep(FAKE ? 300 : 1500);
        // a table the outage safety-paused (an input whose delivery could not be confirmed) is resumed by the operator, as a person would after
        // looking at the table; it is never resumed automatically and nothing is repeated
        for (const x of live) if (x.t && x.t.lc.is(LS.SAFETY_PAUSED) && x.t.lc.cause.kind !== 'emergency-stop') { rec.safetyPaused = (rec.safetyPaused || 0) + 1; (rec.pauseCauses = rec.pauseCauses || []).push(x.t.lc.cause.kind); if (!x.t.resume()) violations.push('table ' + x.w.table + ': operator resume refused after the host outage'); x.lastProgress = mono(); }
        // the outage also makes several actions in a row fail BEFORE input (the scheduler cannot revalidate without the host), which pauses
        // gameplay (maxRefusalsInRow): the operator resumes that too, after the outage, and the pause reason is recorded
        for (const x of live) if (x.t && !x.t.lc.terminal && x.t.paused && !x.t.lc.is(LS.SAFETY_PAUSED)) { (rec.gameplayPauses = rec.gameplayPauses || []).push(String(x.t.paused).slice(0, 200)); if (!x.t.resume()) violations.push('table ' + x.w.table + ': operator resume refused after the host outage'); x.lastProgress = mono(); }
      }
      fw.to = Date.now(); if (env.hooks.activeFault) env.hooks.activeFault.phase = 'recovery (fault ended ' + new Date(fw.to).toISOString() + ')';
      // 0.37.0 M6: a fault that lands while an action is being confirmed (the window minimised before the next reading) leaves that action
      // unconfirmed and the table SAFETY_PAUSED - correctly. The operator looks at the table and resumes it after the fault ends (recorded);
      // never automatically, and the unconfirmed action is never repeated.
      if (kind !== 'host-outage' && t.lc.is(LS.SAFETY_PAUSED) && t.lc.cause.kind !== 'emergency-stop') { await sleep(FAKE ? 300 : 1500); rec.safetyPausedByFault = { cause: t.lc.cause.kind, reason: String(t.lc.cause.reason || '').slice(0, 200) }; if (!t.resume()) violations.push('table ' + tb + ': operator resume refused after the ' + kind + ' fault'); sl.lastProgress = mono(); }
      const conf0 = t.m.confirmed, done = () => t.m.confirmed > conf0 || !!t.completed || t.lc.terminal;
      if (!BREAKS) await until(done, FAKE ? 20000 : 60000);
      else { let budget = FAKE ? 20000 : 60000, last = mono(); rec.breakMsDuringRecovery = 0;   // the limit's clock stops only while the simulator reports a break
        while (!done() && budget > 0) { await sleep(500); const now = mono(), dt = now - last; last = now; if (await onBreak(sl)) rec.breakMsDuringRecovery += dt; else budget -= dt; } }
      rec.recovered = t.m.confirmed > conf0 || !!t.completed; rec.recoveryMs = Math.round(mono() - t0f); rec.stateAfter = t.lc.state;
      if (!rec.recovered && !t.lc.terminal) violations.push('table ' + tb + ': not playing again within 60 s after the ' + kind + ' fault (' + t.lc.state + ', ' + (t.gameplay && t.gameplay.code) + ': ' + JSON.stringify(t.paused || (t.gameplay && t.gameplay.detail) || null).slice(0, 300) + ')');
      if (t.lc.terminal && kind !== 'host-outage') violations.push('table ' + tb + ': registration lost after the ' + kind + ' fault (' + (t.lost && t.lost.reason) + ')');
    } catch (e) { rec.error = e.message; violations.push('fault ' + kind + ' on table ' + tb + ' failed: ' + e.message); }
    if (fw.to === null) fw.to = Date.now(); sl.lastProgress = mono(); faultLog.push(rec); env.hooks.activeFault = null;
  };
  try {
    for (const sl of slots) { const st = await retryHost('start table ' + sl.w.table, () => start(sl)); if (!st.ok) { sl.t = null; sl.retired = 'start failed'; violations.push('table ' + sl.w.table + ': could not be registered / opened at the start (host communication) - retired'); } }
    const t0 = mono(), endAt = t0 + o.seconds * 1000; let nextFault = t0 + (o.faultEveryMs || Infinity), faultNo = 0; aborted = null;
    try {
    // 0.37.0 M3: a cash table never finishes, so its hands are only counted when the run ends; the hand target is checked against the
    // dealer's live hand count (completed hands of the tables still open) every 2 s instead
    let liveHands = 0, liveAt = 0;
    while (mono() < endAt && !(o.targetHands && completedHands + liveHands >= o.targetHands)) {
      await sleep(250);
      if (CASHFMT && o.targetHands && mono() - liveAt > 2000) { liveAt = mono(); const list = await fx.oracle(false); liveHands = slots.reduce((a, sl) => { const orc = oracleFor(list, sl.w); return a + (orc ? Math.max(0, orc.hands - (orc.state.status === 'playing' ? 1 : 0)) : 0); }, 0); }
      for (const sl of slots) {
        const t = sl.t; if (!t) continue;
        if (t.m.confirmed !== sl.lastConfirmed) { sl.lastConfirmed = t.m.confirmed; sl.lastProgress = mono(); }
        if (t.completed) { await finish(sl, 'tournament complete'); continue; }
        // 0.36.2 M4.0 (one hero seat per table): a hero seat out of chips when a LATER hand has begun is out of the tournament; the dealer's
        // own seats play on and the Workbench rightly has nothing to do there, so the test replaces that table like a finished tournament
        // (never counted as a stall). An all-in hero also shows 0 chips until the hand is settled - hence the later hand.
        if (o.heroSeats && mono() - sl.lastProgress > 10000 && (!sl.heroCheckAt || mono() - sl.heroCheckAt > 5000)) {
          sl.heroCheckAt = mono(); const orc = oracleFor(await fx.oracle(false), sl.w), st = orc && orc.state;
          if (st && Array.isArray(st.stacks) && o.heroSeats.every((h) => st.stacks[h] === 0)) { if (sl.heroOutHand === undefined) sl.heroOutHand = st.hand; else if (st.hand > sl.heroOutHand) { sl.heroEliminations = (sl.heroEliminations || 0) + 1; await finish(sl, 'hero eliminated'); continue; } } else sl.heroOutHand = undefined;
        }
        if (t.lc.terminal && !sl.closing) { violations.push('table ' + sl.w.table + ' lost unexpectedly: ' + (t.lost && t.lost.reason)); await finish(sl, 'target lost'); continue; }
        if (BREAKS && mono() - sl.lastProgress > 30000 && !t.lc.is(LS.SAFETY_PAUSED) && (!sl.breakCheckAt || mono() - sl.breakCheckAt > 2000)) { sl.breakCheckAt = mono(); if (await onBreak(sl)) { const now = mono(); sl.breakMs = (sl.breakMs || 0) + (now - sl.lastProgress); if (!sl.inBreak) { sl.inBreak = { table: sl.w.table, generation: sl.generation, from: Date.now(), confirmedAtStart: t.m.confirmed }; breakLog.push(sl.inBreak); } sl.lastProgress = now; continue; } else if (sl.inBreak) { sl.inBreak.to = Date.now(); sl.inBreak.endedBy = 'simulator no longer on break'; sl.inBreak = null; } }
        if (sl.inBreak && t.m.confirmed > sl.inBreak.confirmedAtStart) { sl.inBreak.to = Date.now(); sl.inBreak.endedBy = 'next confirmed action'; sl.inBreak = null; }
        if (mono() - sl.lastProgress > (FAKE ? 45000 : 120000) && !t.lc.is(LS.SAFETY_PAUSED)) { violations.push('table ' + sl.w.table + ' generation ' + sl.generation + ': no confirmed action for ' + Math.round((mono() - sl.lastProgress) / 1000) + ' s (gameplay ' + t.gameplay.code + ': ' + (t.gameplay.detail || '') + ')'); await finish(sl, 'stalled'); continue; }
        if (t.lc.is(LS.SAFETY_PAUSED) && t.lc.cause.kind !== 'emergency-stop' && faultWindows.length) { const eff = await faultCaused(sl); if (eff) { await sleep(FAKE ? 300 : 1500); eff.resumed = t.resume(); if (!eff.resumed) violations.push('table ' + sl.w.table + ': operator resume refused after a fault on table ' + eff.faultTable); sl.lastProgress = mono(); continue; } }
        if (t.lc.is(LS.SAFETY_PAUSED) && t.lc.cause.kind !== 'emergency-stop') { violations.push('table ' + sl.w.table + ' safety-paused: ' + t.lc.cause.kind + ' ' + (t.lc.cause.reason || '')); await finish(sl, 'safety-paused'); continue; }
      }
      if (mono() >= nextFault && o.faultEveryMs) {
        nextFault = mono() + o.faultEveryMs; faultNo++;
        // 0.37.0 M6 (--faults all): the extended rotation; the default (basic) rotation is exactly the Milestone 5 one (close / reopen and
        // emergency stop alternating), so results stay comparable with the Milestone 5 baseline
        const kinds = o.faultKinds || null, kind = kinds ? kinds[(faultNo - 1) % kinds.length] : (faultNo % 2 === 1 && slots.length > 1 ? 'close-reopen' : 'estop');
        if (kinds && kind !== 'close-reopen' && kind !== 'estop') { await extraFault(kind, faultNo); continue; }
        if (kind === 'close-reopen' && (slots.length > 1 || kinds)) {   // close one table's window: terminal loss, then a fresh window and registration (0.37.0 M6 --faults: also with one table)
          const sl = slots[faultNo % slots.length]; if (!sl.t) continue; sl.closing = true; faults.closeReopen++; const tc = mono(), fwc = { kind: 'close-reopen', table: sl.w.table, from: Date.now(), to: null }; faultWindows.push(fwc);
          env.hooks.activeFault = { kind: 'close-reopen', table: sl.w.table, generation: sl.generation, number: faultNo, since: new Date(fwc.from).toISOString(), phase: 'injecting' };
          await windowChange('close table ' + sl.w.table, () => fx.close(sl.w.table)); await until(() => sl.t.lc.terminal, 15000); const tl = mono(); if (!sl.t.lc.terminal) violations.push('table ' + sl.w.table + ': close not detected'); await sleep(FAKE ? 200 : 1500);
          if (since(env.log, 'input', sl.w.hwnd, tl) > 0) violations.push('table ' + sl.w.table + ': input after its window closed');
          sl.t.stop('closed'); const settledC = await settleWithin(sl.run, 15000); const orc = oracleFor(await fx.oracle(true), sl.w), x = crossCheck(sl.t, orc); sl.tournaments.push({ table: sl.w.table, generation: sl.generation, audit: auditOf(orc), why: 'window closed (fault)', hands: orc ? orc.hands - 1 : 0, completed: false, crossCheck: x, stats: tableStats(sl.t, orc), closeDetectMs: Math.round(tl - tc), lossSource: sl.t.lost && sl.t.lost.source }); completedHands += Math.max(0, orc ? orc.hands - 1 : 0); sl.lossResponseMs.push(Math.round(tl - tc)); sl.t.dispose(); collect(sl, sl.t); retire(sl, sl.t, settledC);
          const ro = await retryHost('reopen table ' + sl.w.table, () => windowChange('reopen table ' + sl.w.table, () => fx.reopen(sl.w.table))); fwc.to = Date.now(); if (!ro.ok) { sl.t = null; sl.retired = 'reopen failed'; violations.push('table ' + sl.w.table + ': could not be reopened (host communication) - retired'); continue; }
          sl.w = ro.value; sl.generation++; sl.closing = false; const st = await retryHost('start table ' + sl.w.table, () => start(sl)); fwc.to = Date.now(); env.hooks.activeFault = null; if (!st.ok) { sl.t = null; sl.retired = 'start failed'; violations.push('table ' + sl.w.table + ': could not be registered after reopening (host communication) - retired'); }
        } else {                                       // emergency stop on every table, then an explicit operator reset and resume
          faults.estop++; env.hooks.activeFault = { kind: 'estop', table: 'all', number: faultNo, since: new Date().toISOString(), phase: 'injecting' }; const es = await retryHost('emergency stop', () => env.estop()); if (!es.ok) violations.push('emergency stop could not be sent to the host (host communication)'); sched.emergencyStop('stability test'); for (const sl of slots) if (sl.t) sl.t.safetyPause('emergency-stop', 'emergency stop (stability test)'); const te = mono();
          await sleep(FAKE ? 500 : 2500); for (const sl of slots) { if (!sl.t) continue; const n2 = since(env.log, 'input', sl.w.hwnd, te); sl.estopInputs += n2; if (n2) violations.push('table ' + sl.w.table + ': input during the emergency stop'); if (sl.t.lc.state !== LS.SAFETY_PAUSED && !sl.t.completed) violations.push('table ' + sl.w.table + ': not SAFETY_PAUSED during the stop (' + sl.t.lc.state + ')'); }
          await retryHost('reset emergency stop', () => env.resetEstop()); sched.reset(); const arm2 = await env.session.request('arm'); if (!arm2.ok) violations.push('re-arm refused after reset: ' + arm2.error);
          for (const sl of slots) if (sl.t && !sl.t.completed && !sl.t.lc.terminal) { if (!sl.t.resume()) violations.push('table ' + sl.w.table + ': operator resume refused'); sl.lastProgress = mono(); }
          env.hooks.activeFault = null;
        }
      }
    }
    } catch (e) {
      // 0.37.0 M6.1 (local acceptance of 6 December 2026: the two-table cash run ended at 350 s with "Error: fixture timeout" and NO gameplay
      // metrics): an exception in the run loop no longer discards the run. It is recorded (message, stack, the fixture's own diagnosis when
      // it was a fixture timeout, the fault active at that moment) as a violation - the workload fails - and the run still goes through the
      // normal end: every table is stopped and read, the evidence is saved and the metrics are reported.
      aborted = { error: String(e && e.message || e), code: e && e.code || null, stack: String(e && e.stack || '').split('\n').slice(0, 8), fixture: e && e.fixture || null, activeFault: env.hooks.activeFault ? { ...env.hooks.activeFault } : null, at: new Date().toISOString(), atRunS: Math.round((mono() - t0) / 1000) };
      violations.push('run aborted after ' + aborted.atRunS + ' s: ' + aborted.error);
      try { fs.writeFileSync(path.join(M2.WORK, 'abort-' + runTag + '.json'), JSON.stringify({ format: 'eightmax-m61-run-abort', ...aborted, fixtureTimeouts: M2.FIXTURE_TIMEOUTS, lateReplies: M2.LATE_REPLIES, faultLog, slots: slots.map((x) => ({ table: x.w && x.w.table, generation: x.generation, hwnd: x.w && x.w.hwnd, pid: x.w && x.w.pid, state: x.t ? x.t.lc.state : 'retired: ' + x.retired })) }, null, 1)); } catch (x) { /* best effort */ }
      env.hooks.activeFault = null;
    }
    stopAll = true;
    for (const sl of slots) if (sl.t && !sl.t.lc.terminal) { const stopAt = Date.now(); sl.t.stop('end of run'); await settleWithin(sl.run, 15000); sl.byTestStop = (sl.byTestStop || 0) + stoppedByTest(sl.t, stopAt); collect(sl, sl.t); const orc = oracleFor(await safeOracle(true), sl.w);   /* 0.37.0 M6: the oracle is read AFTER the table settled - a confirmation still reading at the stop may confirm an action the table applied after an earlier snapshot */ const x = crossCheck(sl.t, orc); sl.tournaments.push({ table: sl.w.table, generation: sl.generation, audit: auditOf(orc), why: sl.t.completed ? 'tournament complete' : 'end of run', hands: orc ? orc.hands - (orc.state.status === 'playing' ? 1 : 0) : 0, completed: !!sl.t.completed, crossCheck: x, stats: tableStats(sl.t, orc), cash: cashOf(orc) }); completedHands += Math.max(0, orc ? orc.hands - (orc.state.status === 'playing' ? 1 : 0) : 0); if (x.wrongActions || x.confirmedNotApplied || x.incorrectClicks || x.invalidWagers) violations.push('table ' + sl.w.table + ': ' + JSON.stringify({ ...x, clickKinds: undefined }).slice(0, 900)); }
    await env.session.request('disarm');
    const resources = await sampler.stop(), memoryGrowth = RS.growthReport(sampler.raw(), mono() - samplerAt, M2.ROLES);
    // 0.37.0 M6.1: the raw samples are kept (every process with its role, parent and script name; the harness's own series)
    try { fs.writeFileSync(path.join(M2.WORK, 'memory-samples-' + runTag + '.json'), JSON.stringify({ format: 'eightmax-m61-memory-samples', version: 1, roles: [...M2.ROLES.entries()], ...sampler.raw() }) + '\n'); memoryGrowth.rawSamplesFile = 'memory-samples-' + runTag + '.json'; if (sampler.discardSpill) sampler.discardSpill(); } catch (e) { /* evidence only */ }   // 0.37.0 M6: criteria C
    const evidence = saveSlotEvidence(unconfirmed, fx.oracleDir, runTag, reconciliation);
    // 0.37.0 M6.1: the host request trace of this process (cumulative over its runs): occupancy, outcomes, network causes, every real
    // failure with the requests then open and the host's own log, and - for a failed press - what the target window itself recorded
    const hostTrace = await (async () => {
      const t = M2.HOST_TRACE.trace; if (!t) return null; await M2.until(() => t.hostLogsPending === 0, 3000);
      let recon = []; try { recon = HTR.reconcile(t, loadOracleWindows(fx.oracleDir), LC.normHwnd); } catch (e) { recon = [{ error: e.message }]; }
      const file = 'host-trace-' + runTag + '.json'; try { fs.writeFileSync(path.join(M2.WORK, file), JSON.stringify({ ...t.evidence(), cumulativeForProcess: true, reconciliation: recon }, null, 1)); } catch (e) { /* evidence only */ }
      return { ...t.summary(), file, reconciliation: recon };
    })();
    return { retiredTables: { ...retirement, scopeTables: sc.tables.length, scopeRuns: sc.runs.length, watched: outer ? outer.watched.length : null }, heapSnapshots: heapSnaps.length ? heapSnaps.slice() : null, windowChanges: { serialized: !OVERLAPPING_FAULTS, settleMs: WINDOW_SETTLE_MS, count: windowChanges.length, notApplied: windowChanges.filter((e) => e.applied === false).length, failed: windowChanges.filter((e) => !e.ok).length, log: windowChanges.slice(-120), scheduler: sched.metrics().exclusive }, hostTrace, aborted, oracleReadErrors, boundaryDumps, fixtureTimeouts: M2.FIXTURE_TIMEOUTS.slice(), lateFixtureReplies: M2.LATE_REPLIES.slice(), evidence, reconciliation, runTag, faultLog, faultWindows, faultEffects, breakLog, hostErrors, slots, faults, violations, completedHands, seconds: Math.round((mono() - t0) / 1000), scheduler: sched.metrics(), timelines: timelines.summary(), resources, memoryGrowth, framePool: FP.shared.stats(), framePoolAfterCleanup: poolAfterCleanup, hostApi: env.api && env.api.slotStats ? env.api.slotStats() : null, hostApiBefore: slot0,
      workload: { tables: n, width: o.width || 800, layout: o.layout || (n > 4 ? 'cascade' : 'grid'), heroSeats: o.heroSeats || null, botThinkMs: o.heroSeats ? (o.botThinkMs || 800) : null, actionTimeoutMs: o.actionTimeout || null, faultEveryMs: o.faultEveryMs || null, stacks: o.stacks || null, stackChips: o.stackChips || null } };
  } finally { stopAll = true; for (const tm of heapTimers) clearTimeout(tm); try { await sampler.stop(); } catch (e) { /* stopped */ } await sc.cleanup('end of run'); Object.assign(poolAfterCleanup, FP.shared.stats()); }
}
/** 0.36.2 M4.0: actions whose confirmation was interrupted because the harness itself stopped the table (tournament replaced, end of the
 *  run): 'uncertain' by design (never repeated, reviewed) - caused by the test, not a confirmation problem. Entries are wall-clock stamped. */
const stoppedByTest = (t, stopAt) => fullLog(t).filter((e) => e.t >= stopAt && (e.inputClass === 'uncertain' || e.inputClass === 'cancelled-after-input' || e.status === 'uncertain')).length;
function summarise(res) { const s = summariseRaw(res);
  // 0.36.2 M4.0: a press the guard reported as misdirected can land on another table's felt (counted there as a press outside the controls);
  // only such presses are excused, one per reported misdirection - every other incorrect click still fails the check
  s.incorrectExplainedByMisdirectedPress = Math.min(s.misdirectedPresses || 0, s.strayPressesOutsideControls || 0); s.incorrectActionsUnexplained = s.incorrectActions - s.incorrectExplainedByMisdirectedPress;
  // 0.37.0 M6.1: the fixture's own record of a run - a timeout (with its diagnosis) or a reply that came after its wait gave up - is kept in the metrics
  s.aborted = res.aborted || null; s.fixtureTimeouts = res.fixtureTimeouts || []; s.lateFixtureReplies = res.lateFixtureReplies || []; s.oracleReadErrors = res.oracleReadErrors || []; s.boundaryDumps = res.boundaryDumps || []; return s; }
/** 0.37.0 M6.3: how the run's actions were confirmed and what the frame stamp, the journal and the raw transport saw (sums over every table
 *  and tournament of the run; measurement - the checks are unchanged). */
function m63Of(tours) {
  const sum = (f) => tours.reduce((a, x) => a + (Number(f(x)) || 0), 0), by = {};
  for (const x of tours) for (const [k, v] of Object.entries(((x.stats || {}).confirmation || {}).by || {})) by[k] = (by[k] || 0) + v;
  const c = (k) => sum((x) => ((x.stats || {}).confirmation || {})[k]), fsx = (k) => sum((x) => ((x.stats || {}).frameStamp || {})[k]), tr = (k) => sum((x) => (((x.stats || {}).transport || {}).hostWaits || {})[k]);
  return { confirmedBy: by, confirmedAfterHandEnd: c('afterHandEnd'), journalRefused: c('journalRefused'), journalMismatches: c('journalMismatches'), journalDuplicates: c('journalDuplicates'), journalUnclear: c('journalUnclear'),
    unaccountedInputs: c('unaccountedInputs'), unaccountedRefusals: c('unaccountedRefusals'), stateJournalDisagreements: c('stateJournalDisagreements'),
    frameStamp: { seen: tours.some((x) => ((x.stats || {}).frameStamp || {}).seen), tornFrames: fsx('tornFrames'), damaged: fsx('damaged'), missing: fsx('missing') },
    transport: { raw: tours.length > 0 && tours.every((x) => ((x.stats || {}).transport || {}).raw), rawFrames: sum((x) => ((x.stats || {}).transport || {}).rawFrames), fallbacks: tours.filter((x) => ((x.stats || {}).transport || {}).rawFallback).map((x) => x.stats.transport.rawFallback).slice(0, 5), hostWaits: { requests: tr('requests'), changed: tr('changed'), polls: tr('polls') } },
    actionHistory: sum((x) => ((x.stats || {}).actionHistory || {}).total),
    lateEvidence: tours.reduce((o, x) => { for (const [k, v] of Object.entries(((x.stats || {}).confirmation || {}).lateEvidence || {})) o[k] = (o[k] || 0) + v; return o; }, {}) };
}
function summariseRaw(res) {
  const tours = res.slots.flatMap((s) => s.tournaments), sum = (f) => tours.reduce((a, x) => a + (f(x) || 0), 0);
  return { tables: res.slots.length, seconds: res.seconds, completedHands: res.completedHands, m63: m63Of(tours), tournamentsStarted: tours.length, tournamentsCompleted: tours.filter((x) => x.completed).length, winnersMatchDealer: tours.filter((x) => x.completed).every((x) => x.winnerOk),
    // 0.37.0 M6: every incorrect action is kept with what the Workbench sent and what the table applied (Windows CI run 47416311301, c8-5x30, kept only the count)
    incorrectActionDetails: tours.filter((x) => x.crossCheck && (x.crossCheck.wrongActions || x.crossCheck.incorrectClicks)).map((x) => ({ table: x.table, generation: x.generation, why: x.why, wrong: x.crossCheck.wrong, clickKinds: x.crossCheck.clickKinds })),
    actionsAttempted: sum((x) => x.stats.attempted), actionsConfirmed: sum((x) => x.stats.confirmed), incorrectActions: sum((x) => x.crossCheck.wrongActions + x.crossCheck.incorrectClicks), invalidWagers: sum((x) => x.crossCheck.invalidWagers),
    // 0.37.0 M6.3: how much of each table log the cross-check read: entries the tables let go (the Workbench keeps a table's newest 3,000),
    // how many of those the harness kept, and the gap (let go and not kept: counted as missed transitions, never passed)
    actionLog: { droppedByTables: sum((x) => x.crossCheck.actionLog && x.crossCheck.actionLog.droppedByTable), keptByHarness: sum((x) => x.crossCheck.actionLog && x.crossCheck.actionLog.kept), gap: sum((x) => x.crossCheck.actionLog && x.crossCheck.actionLog.gap), longestLog: Math.max(0, ...tours.map((x) => (x.crossCheck.actionLog && x.crossCheck.actionLog.entries) || 0)) },
    // 0.37.0 M6.3: the same for the dealers' records (a dealer keeps a window's newest 5,000 accepted actions; the fixture keeps what it lets go)
    dealerRecord: { droppedByDealers: sum((x) => x.crossCheck.dealerRecord && x.crossCheck.dealerRecord.droppedByDealer), keptByFixtures: sum((x) => x.crossCheck.dealerRecord && x.crossCheck.dealerRecord.kept), gap: sum((x) => x.crossCheck.dealerRecord && x.crossCheck.dealerRecord.gap), longestRecord: Math.max(0, ...tours.map((x) => (x.crossCheck.dealerRecord && x.crossCheck.dealerRecord.entries) || 0)) },
    missedStateTransitions: sum((x) => x.crossCheck.appliedNotConfirmed), confirmedButNotApplied: sum((x) => x.crossCheck.confirmedNotApplied), confirmedByTableClock: sum((x) => x.crossCheck.confirmedByTableClock), wrongActions: sum((x) => x.crossCheck.wrongActions), incorrectClickKinds: ['outsideControls', 'onDisabled', 'doubleClicks', 'lateOnOldFrame', 'notAvailable'].reduce((o, k) => { o[k] = sum((x) => (x.crossCheck.clickKinds || {})[k]); return o; }, {}), refusedReadings: sum((x) => x.stats.refusedReadings), reconstructionFailures: sum((x) => x.stats.reconstructionFailures), frameMismatches: sum((x) => x.stats.frameMismatches || 0), openingsConfirmedAfterRefusal: sum((x) => x.stats.openingsConfirmedAfterRefusal || 0), revisionReuses: sum((x) => x.stats.revisionReuses || 0), stableBitMismatches: sum((x) => x.stats.stableBitMismatches || 0),
    untrackedHands: sum((x) => x.stats.untrackedHands), untrackedHandsWithoutDecision: sum((x) => x.stats.untrackedHandsWithoutDecision), untrackedHandsNeedingInput: sum((x) => x.stats.untrackedHandsNeedingInput), recoveryEvents: sum((x) => x.stats.recoveries), lifecycleRecoveries: tours.reduce((a, x) => a + ((x.stats.gameplayEpisodes || {}).verifying || 0), 0), eliminationsSeen: sum((x) => x.stats.eliminationsSeen),
    // 0.37.0 M6: the outcome classes (acceptance criteria B) and the oracle's verdict on every action that was not confirmed
    outcomes: tours.reduce((o, x) => { for (const [k, v] of Object.entries((x.stats && x.stats.outcomes) || {})) o[k] = (o[k] || 0) + v; return o; }, {}),
    unconfirmedReconciliation: (res.reconciliation || []).reduce((o, r) => { const k = (r.outcome || r.inputStatus || 'unknown') + ':' + (r.oracleApplied ? 'applied' : 'not-applied'); o[k] = (o[k] || 0) + 1; return o; }, {}),
    hostCommunicationFailures: (res.hostErrors || []).length, faultsInjected: res.faults || null, windowChanges: res.windowChanges ? { serialized: res.windowChanges.serialized, count: res.windowChanges.count, notApplied: res.windowChanges.notApplied, failed: res.windowChanges.failed, holdMs: res.windowChanges.scheduler && res.windowChanges.scheduler.holdMs } : null, faultRecoveries: (res.faultLog || []).filter((f) => f.recovered).length, faultEffectsOnOtherTables: res.faultEffects || [], breaksNotCountedAsStalls: res.breakLog || [], faultLog: (res.faultLog || []).slice(0, 60),
    uncertainOrUnconfirmed: sum((x) => x.crossCheck.uncertainOrUnconfirmed), uncertainByTestStop: res.slots.reduce((a, sl) => a + (sl.byTestStop || 0), 0), deadlineMisses: sum((x) => x.stats.deadlineMisses), misdirectedPresses: sum((x) => x.stats.misdirectedPresses), strayPressesOutsideControls: sum((x) => x.crossCheck.downOutsideControls), heroEliminations: res.slots.reduce((a, sl) => a + (sl.heroEliminations || 0), 0), heroTimeouts: sum((x) => x.stats.heroTimeouts), heroTimeoutsInUntrackedHands: sum((x) => x.stats.heroTimeoutsInUntrackedHands), heroTimeoutsInTrackedHands: sum((x) => x.stats.heroTimeoutsInTrackedHands), releasesWithoutAction: sum((x) => x.crossCheck.releasesWithoutAction), botActions: sum((x) => x.stats.botActions), cleanRefusals: sum((x) => x.stats.rejected), unexpectedPauses: res.violations.filter((v) => /stalled|safety-paused|no confirmed action/.test(v)).length,
    finalPlayerCounts: tours.filter((x) => x.completed).map((x) => x.finalPlayers), hands: handSummary(res.slots.flatMap((s) => s.facts.flatMap((m) => [...m.values()]))), faults: res.faults, violations: res.violations,
    // 0.36.2 M3.2: multi-table measurements (brief section 9) - observation only, nothing was tuned or sped up to produce them
    measurements: measurements(res), evidenceFiles: res.evidence || [] };
}
/** 0.36.2 M3.2: scheduling delay, cursor travel, input operation, confirmation, per-table action latency (all tables pooled and per table),
 *  deadline misses, rejected / uncertain actions, input status per attempt, completed hands, window-loss response latency. */
function measurements(res) {
  const pool = (k) => res.slots.flatMap((sl) => sl.samples ? sl.samples[k] : []), S = SCH.stats, sum = (o, f) => res.slots.reduce((a, sl) => a + (f(sl) || 0), 0);
  const status = {}; for (const sl of res.slots) for (const [k, v] of Object.entries(sl.inputStatus || {})) status[k] = (status[k] || 0) + v;
  const sm = res.scheduler || {};
  return { tables: res.slots.length, seconds: res.seconds, completedHands: res.completedHands, motion: { preset: M2.MOUSE.preset, name: M2.MOUSE.name, maxSpeedPxPerS: M2.MOTION && M2.MOTION.maxSpeed, maxAccelPxPerS2: M2.MOTION && M2.MOTION.maxAccel, baseline: M2.MOUSE.baseline, scope: M2.MOUSE.scope, note: M2.MOUSE.baseline ? 'Normal (baseline) mouse speed' : 'mouse speed selected for this run (not the baseline)' },
    schedulingDelayMs: S(pool('scheduleWait')), cursorTravelMs: S(pool('cursor')), inputOperationMs: S(pool('input')), confirmationMs: S(pool('confirm')), actionLatencyMs: S(pool('e2e')),
    perTable: res.slots.map((sl) => ({ table: sl.w.table, confirmed: sl.tournaments.reduce((a, x) => a + x.stats.confirmed, 0), actionLatencyMs: S(sl.samples ? sl.samples.e2e : []), schedulingDelayMs: S(sl.samples ? sl.samples.scheduleWait : []), inputStatus: sl.inputStatus || {} })),
    deadlineMisses: { byTables: sum(res, (sl) => sl.tournaments.reduce((a, x) => a + (x.stats.deadlineMisses || 0), 0)), byScheduler: sm.deadlineMisses === undefined ? null : sm.deadlineMisses },
    rejectedActions: sum(res, (sl) => sl.tournaments.reduce((a, x) => a + (x.stats.rejected || 0), 0)), uncertainActions: sum(res, (sl) => sl.tournaments.reduce((a, x) => a + (x.stats.uncertain || 0), 0)), inputStatus: status,
    schedulerRejections: sm.rejected || null, peakQueue: sm.peakQueue === undefined ? null : sm.peakQueue, windowLossResponseMs: S(res.slots.flatMap((sl) => sl.lossResponseMs || [])),
    // 0.36.2 M4.0 (additive): pipeline and policy, per-stage action timeline, scheduler lease / utilisation / fairness, host request slots,
    // throughput and resources - measurements only
    m40: m40Measurements(res, sm, status) };
}
function m40Measurements(res, sm, status) {
  const confirmed = res.slots.reduce((a, sl) => a + sl.tournaments.reduce((b, x) => b + x.stats.confirmed, 0), 0), minutes = Math.max(1 / 60, res.seconds / 60);
  const perTable = res.slots.map((sl) => { const c = sl.tournaments.reduce((a, x) => a + x.stats.confirmed, 0), st = (sm.perTable || {})[sl.w.table] || {}; return { table: sl.w.table, confirmed: c, actionsPerMinute: +(c / minutes).toFixed(2), maxWaitMs: st.maxWaitMs === undefined ? null : st.maxWaitMs, bypassed: st.bypassed || 0, maxBypass: st.maxBypass || 0, deadlineMisses: st.deadlineMisses || 0, leaseMs: st.leaseMs || null, queueWaitMs: st.queueWaitMs || null }; });
  return { pipeline: M2.PIPELINE, raiseSettle: M2.RAISE_SETTLE, raiseOptions: M2.RAISE_OPTS, raiseMode: M2.RAISE_OPTS.raiseMode || 'await', raiseRearrive: M2.RAISE_OPTS.raiseRearrive === true, raiseBeforeMove: M2.RAISE_OPTS.raiseBeforeMove !== false, policy: M2.POLICY, workload: res.workload || null, actionsConfirmed: confirmed, actionsPerMinute: +(confirmed / minutes).toFixed(2), handsPerMinute: +(res.completedHands / minutes).toFixed(3), completedHands: res.completedHands,
    scheduler: { policy: sm.policy, leaseMs: sm.leaseMs, cursorUtilization: sm.cursorUtilization, meanQueueDepth: sm.meanQueueDepth, peakQueue: sm.peakQueue, fairness: sm.fairness, queueWaitMs: sm.queueWaitMs, deadlineMisses: sm.deadlineMisses },
    fairness: { jainActionsPerTable: SCH.jain ? SCH.jain(perTable.map((x) => x.confirmed)) : null, maxWaitMs: Math.max(0, ...perTable.map((x) => x.maxWaitMs || 0)), perTable }, inputStatus: status,
    timeline: res.timelines || null, hostApi: res.hostApi || null, resources: res.resources || null, memoryGrowth: res.memoryGrowth || null, framePool: res.framePool || null, framePoolAfterCleanup: res.framePoolAfterCleanup || null, retiredTables: res.retiredTables || null, heapSnapshots: res.heapSnapshots || null, hostTrace: res.hostTrace || null,
    // 0.36.2 M4.0: deadline anchor - how much earlier than the decision frame each decision deadline started (the change was unobserved that long at most)
    deadlineAnchorSlackMs: SCH.stats(res.slots.flatMap((sl) => (sl.samples && sl.samples.anchorSlack) || [])), changeAgeMs: SCH.stats(res.slots.flatMap((sl) => (sl.samples && sl.samples.changeAge) || [])) };
}
// 0.37.0 M6: --faults all = the extended fault rotation (close + reopen, i.e. the simulator process restarted; emergency stop; minimise and
// restore; move + resize; focus taken by another table; a host-communication outage). Without --faults: the Milestone 5 rotation.
const FAULT_KINDS = arg('faults', '') === 'all' ? ['close-reopen', 'estop', 'minimize', 'move-resize', 'focus-loss', 'host-outage'] : arg('faults', '') ? arg('faults', '').split(',') : null;
/** 0.37.0 Milestone 6 checks, the same in every suite that runs real play (acceptance criteria A-C):
 *  - every requested fault kind was injected (focus loss needs two tables: with one there is no other test window to take the focus) and
 *    the table played again after each; a pause a fault caused on ANOTHER table agrees with the simulator's own record
 *  - every operation has exactly one outcome class; each 'unconfirmed' one kept its evidence and its oracle reconciliation
 *  - bounded memory of the long-lived processes (judged only for runs of 10 minutes or more; shorter runs record the numbers) */
function ckM6(ck, res, n, checks) {
  // 0.37.0 M6.2: a reading that does not match the frame its status strip names (two frames combined - the strip of one, the table of
  // another, as in the hand 22 -> 23 seating contradiction of the 6 December local run - or a misread) is refused as 'frame-mismatch': it
  // says nothing about the hand and the table goes on with the next valid reading. Every one is reported here, with its boundary trace;
  // where a suite counts reconstruction failures it is counted there as well, exactly as before.
  const fm = res.slots.reduce((a, sl) => a + sl.tournaments.reduce((b, x) => b + ((x.stats && x.stats.frameMismatches) || 0), 0), 0);
  if (fm && checks) { ck('every reading matched the frame its status strip names (a mismatching reading - two frames combined or a misread - is refused as frame-mismatch and the next valid reading used; boundary traces kept)', false, { frameMismatches: fm, boundaryTraces: (res.boundaryDumps || []).filter((d) => d.reason === 'frame-mismatch').map((d) => d.file) }); checks[checks.length - 1].warning = true; }
  // 0.37.0 M6.1: a run loop that threw is a failed workload with its diagnosis (never a silent loss of the outcome)
  ck('the run reached its planned end (no exception aborted it; a fixture timeout is reported with the awaited event, table and process identity, recent fixture output and the active fault)', !res.aborted, res.aborted ? { aborted: res.aborted, fixtureTimeouts: (res.fixtureTimeouts || []).length } : { fixtureTimeouts: (res.fixtureTimeouts || []).length, lateFixtureReplies: (res.lateFixtureReplies || []).length });
  if ((res.oracleReadErrors || []).length) ck('every end-of-run read of the simulator\'s own record answered', false, res.oracleReadErrors.slice(0, 4));
  // 0.37.0 M6.3: every captured frame went back to the frame pool once the run's tables were stopped and disposed. A frame still
  // outstanding then was kept by something that never released it (a leak of about 1.6 MB per 800 x 500 frame); one unref too many
  // is a bookkeeping error. Frames decoded from PNG (--capture png) are not pooled and count nothing here.
  const pac = res.framePoolAfterCleanup; if (pac && Number.isFinite(pac.outstanding)) ck('every captured frame was returned to the frame pool when the tables were stopped (no frame kept without being released)', pac.outstanding === 0 && !pac.extraUnref, { outstanding: pac.outstanding, outstandingMB: pac.outstandingMB, acquired: pac.acquired, released: pac.released, allocated: pac.allocated, allocatedMB: pac.allocatedMB, reused: pac.reused, peakOutstanding: pac.peakOutstanding, peakOutstandingMB: pac.peakOutstandingMB, extraUnref: pac.extraUnref });
  if (FAULT_KINDS) {
    const need = FAULT_KINDS.filter((k) => n > 1 || k !== 'focus-loss'), got = (k) => (k === 'close-reopen' ? res.faults.closeReopen : res.faults[k]) || 0;
    ck('faults exercised: ' + need.join(', '), need.every((k) => got(k) >= 1), res.faults);
    const fe = res.faultEffects || [];
    ck('a safety pause that a fault caused on another table (its press inside the fault) was classified as the simulator\'s own record shows; the operator resumed it, nothing was repeated', fe.every((e) => !e.contradiction && e.resumed !== false), { pauses: fe.length, effects: fe.slice(0, 6) });
    ck('the table played again after every injected fault (minimise, move / resize, focus loss, host outage)', (res.faultLog || []).every((f) => f.recovered || (f.error === undefined && f.stateAfter === 'TARGET_LOST')), (res.faultLog || []).map((f) => f.kind + ':' + (f.recovered ? f.recoveryMs + 'ms' : 'NOT RECOVERED ' + (f.stateAfter || f.error))));
  }
  const oc = {}; for (const sl of res.slots) for (const x of sl.tournaments) for (const [k, v] of Object.entries((x.stats && x.stats.outcomes) || {})) oc[k] = (oc[k] || 0) + v;
  const unconfirmedN = oc.unconfirmed || 0, evidenceN = (res.evidence || []).filter((e) => typeof e === 'string' && e.endsWith('.json')).length, unexplained = Math.max(0, unconfirmedN - evidenceN);
  ck('every operation classified (confirmed / rejected / planned-interruption / safety-refusal / invalid-target / unconfirmed); every unconfirmed one kept its evidence', Object.keys(oc).every((k) => ['confirmed', 'rejected', 'planned-interruption', 'safety-refusal', 'invalid-target', 'unconfirmed'].includes(k)) && unexplained === 0, { outcomes: oc, evidenceFiles: evidenceN, unconfirmed: unconfirmedN });
  // criteria B: 'rejected' only when the simulator agrees the action was not applied (reconciled on the same hand, seat and street, after the press)
  // 0.37.0 M6.3: an action left unconfirmed whose late journal evidence (applied / not applied) the simulator's own record contradicts
  const lateCmp = (res.reconciliation || []).filter((r) => r.oracleAvailable && (r.lateEvidence === 'applied' || r.lateEvidence === 'not-applied')), lateBad = lateCmp.filter((r) => (r.lateEvidence === 'applied') !== !!r.oracleApplied);
  if ((res.reconciliation || []).some((r) => r.lateEvidence)) ck('the late journal evidence of every action left unconfirmed agrees with the simulator\'s own record (applied or not applied; recorded only - nothing was resumed or repeated because of it)', lateBad.length === 0, { compared: lateCmp.length, withEvidence: (res.reconciliation || []).filter((r) => r.lateEvidence).length, byStatus: (res.reconciliation || []).reduce((o, r) => { if (r.lateEvidence) o[r.lateEvidence] = (o[r.lateEvidence] || 0) + 1; return o; }, {}), disagreements: lateBad.slice(0, 5) });
  const rejApplied = (res.reconciliation || []).filter((r) => r.outcome === 'rejected' && r.oracleApplied);
  ck('no operation classified rejected that the simulator applied (oracle reconciliation of every recorded operation)', rejApplied.length === 0, { recorded: (res.reconciliation || []).length, rejectedButApplied: rejApplied.slice(0, 5) });
  const mg = res.memoryGrowth;
  if (mg && (mg.judgedProcesses > 0 || mg.harnessNodeRss.judged)) ck('bounded memory (M6 criteria C: each long-lived process grows <= 25 % + 64 MB, slope < 2 MB/min)', mg.ok, { failing: mg.failing, judged: mg.judgedProcesses, harnessNode: mg.harnessNodeRss, minutes: mg.runMinutes });
}
// 0.37.0 M6: without --fault-every-s every requested fault kind is spread over the run (as the stability suite does), so each one is injected
const spreadFaults = (secs) => Math.max(10, Math.round(secs / ((FAULT_KINDS ? FAULT_KINDS.length : 0) + 1)));
const STABILITY = {};
for (const n of (arg('tables', SUITE === 'campaign' ? '1' : '1,2,5,8')).split(',').map(Number)) STABILITY['M' + n] = [n + ' table(s): short-stack tournaments with eliminations, a window closed and reopened, emergency stops, finished tournaments replaced', async (env) => {
  const { checks, ck } = M2.checker(), secs = Number(arg('seconds', FAKE ? '45' : '90'));
  const res = await playSlots(env, n, { tag: 'M' + n, stacks: n === 1 ? TINY : [600, 600, 600, 600, 600, 600, 600, 600], seconds: secs, faultEveryMs: FAULT_KINDS ? Math.round(1000 * Number(arg('fault-every-s', String(Math.max(10, Math.round(secs / (FAULT_KINDS.length + 1))))))) : Math.round(secs * 1000 / 3.2), ...(FAULT_KINDS ? { faultKinds: FAULT_KINDS } : {}) }), s = summarise(res);
  ck('every table played (confirmed actions on every table)', res.slots.every((sl) => sl.tournaments.some((x) => x.stats.confirmed > 0)), res.slots.map((sl) => sl.tournaments.reduce((a, x) => a + x.stats.confirmed, 0)));
  ck('no incorrect action, no invalid wager (oracle)', s.incorrectActionsUnexplained === 0 && s.invalidWagers === 0, [s.incorrectActions, s.invalidWagers, { excusedMisdirectedPresses: s.incorrectExplainedByMisdirectedPress }]);
  ck('no confirmed action the table did not apply', s.confirmedButNotApplied === 0, s.confirmedButNotApplied);
  ck('no stall, no unexpected pause, no violation', res.violations.length === 0, res.violations.slice(0, 5));
  if (s.misdirectedPresses) { ck('a press that reached another window (its target closed at that instant) was released off that control: no action there, not repeated', true, { misdirectedPresses: s.misdirectedPresses, strayPressesOutsideControls: s.strayPressesOutsideControls }); checks[checks.length - 1].pass = false; checks[checks.length - 1].warning = true; }
  if (s.releasesWithoutAction) { ck('every press and release on an enabled button raised its click (a lost click is never taken as an action and never repeated)', false, { releasesWithoutAction: s.releasesWithoutAction }); checks[checks.length - 1].warning = true; }   // 0.36.2 M4.0
  if (!FAULT_KINDS) ck('faults exercised (closure + reopen' + (n > 1 ? '' : ' n/a') + ', emergency stop)', res.faults.estop >= 1 && (n === 1 || res.faults.closeReopen >= 1), res.faults);
  ckM6(ck, res, n, checks);

  ckAudit(ck, res); ckLevels(ck, res);
  return { checks, metrics: s };
}];
// 0.36.2 M4.0: SUSTAINED play - no window is closed and no emergency stop is injected; tournaments that finish are replaced as in the
// stability runs. --tables 1,2,5,8 --seconds 1800 [--stack-chips N] [--hero-seats 0 --bot-think-ms 800 --action-timeout 8000] [--width 800 --layout grid]
const SUSTAINED = {};
const heroOpts = () => (arg('hero-seats', '') ? { heroSeats: arg('hero-seats', '0').split(',').map(Number), botThinkMs: Number(arg('bot-think-ms', '800')), actionTimeout: Number(arg('action-timeout', '8000')) } : {});
const layoutOpts = () => ({ ...(arg('width', '') ? { width: Number(arg('width', '800')) } : {}), ...(arg('layout', '') ? { layout: arg('layout', 'grid') } : {}) });
for (const n of (arg('tables', '1,2,5,8')).split(',').map(Number)) SUSTAINED['S' + n] = [n + ' table(s): sustained tournament play, ' + (FAULT_KINDS ? 'faults injected: ' + FAULT_KINDS.join(', ') : 'no injected faults'), async (env) => {
  const { checks, ck } = M2.checker(), secs = Number(arg('seconds', FAKE ? '60' : '1800')), hero = heroOpts(), warn = (name, pass, detail) => { const r = ck(name, pass, detail); checks[checks.length - 1].warning = true; return r; };
  const res = await playSlots(env, n, { tag: 'S' + n, ...(FAULT_KINDS ? { faultKinds: FAULT_KINDS, faultEveryMs: 1000 * Number(arg('fault-every-s', String(spreadFaults(secs)))) } : {}), stacks: arg('stacks', '') ? arg('stacks', '').split(',').map(Number) : undefined, stackChips: hero.heroSeats ? Number(arg('stack-chips', '20000')) : Number(arg('stack-chips', '1500')), seconds: secs, ...hero, ...layoutOpts(),
    // 0.36.2 M4.0: the shipped decision deadline (deadlineAnchor 'frame'); --deadline-anchor change is an experiment only (Windows CI run
    // 45432528536: with an 8 s clock its refusals paused tables - four refusals in a row pause gameplay)
    tableOptions: hero.heroSeats ? { decisionWindowMs: Math.max(1000, Number(arg('action-timeout', '8000')) - 1500), ...(arg('deadline-anchor', '') ? { deadlineAnchor: arg('deadline-anchor', '') } : {}) } : {} }), s = summarise(res);
  ck('every table played (confirmed actions on every table)', res.slots.every((sl) => sl.tournaments.some((x) => x.stats.confirmed > 0)), res.slots.map((sl) => sl.tournaments.reduce((a, x) => a + x.stats.confirmed, 0)));
  ck('no incorrect action, no invalid wager (oracle)', s.incorrectActionsUnexplained === 0 && s.invalidWagers === 0, [s.incorrectActions, s.invalidWagers, { excusedMisdirectedPresses: s.incorrectExplainedByMisdirectedPress }]);
  ck('no confirmed action the table did not apply', s.confirmedButNotApplied === 0, s.confirmedButNotApplied);
  ck('no stall, no unexpected pause, no violation', res.violations.length === 0, res.violations.slice(0, 5));
  if (s.misdirectedPresses) warn('a press that reached another window (its target closed at that instant) was released off that control: no action there, not repeated', false, { misdirectedPresses: s.misdirectedPresses, strayPressesOutsideControls: s.strayPressesOutsideControls });
  ck('hands were completed', s.completedHands > 0, s.completedHands);
  if (hero.heroSeats && s.confirmedByTableClock) warn('an action the table\'s own clock took was seen as the intended one (the hero was too late; same action on the screen)', false, { confirmedByTableClock: s.confirmedByTableClock });
  if (hero.heroSeats) warn('every hero decision in a tracked hand was made before the table\'s action clock ran out (capacity: a decision the clock took is a missed deadline, never an unsafe input; in a hand not seen from its opening the Workbench never acts, so the clock decides there by design)', s.heroTimeoutsInTrackedHands === 0, { heroTimeoutsInTrackedHands: s.heroTimeoutsInTrackedHands, heroTimeoutsInUntrackedHands: s.heroTimeoutsInUntrackedHands, heroTimeouts: s.heroTimeouts, untrackedHands: s.untrackedHands, deadlineMisses: s.deadlineMisses, botActions: s.botActions });
  if (s.releasesWithoutAction) warn('every press and release on an enabled button raised its click (a lost click is never taken as an action and never repeated)', false, { releasesWithoutAction: s.releasesWithoutAction });
  warn('every action that was sent was confirmed (an action interrupted by the harness stopping its table is uncertain by design and counted apart)', s.uncertainOrUnconfirmed - s.uncertainByTestStop <= 0, { uncertainOrUnconfirmed: s.uncertainOrUnconfirmed, causedByTheHarnessStop: s.uncertainByTestStop });
  ckM6(ck, res, n, checks); ckAudit(ck, res); ckLevels(ck, res);
  return { checks, metrics: s };
}];
const CAMPAIGN = { C: ['Long campaign: tournaments played to the end one after another until ' + arg('hands', '120') + ' hands are completed', async (env) => {
  const { checks, ck } = M2.checker(), target = Number(arg('hands', '120')), maxMin = Number(arg('max-minutes', FAKE ? '40' : '30')), n = Number(arg('tables', '1'));
  const res = await playSlots(env, n, { tag: 'C', stacks: (arg('campaign-stacks', STRUCTURE ? [0, 1, 1, 0, 1, 1, 0, 1].map((k) => k * Math.min(STRUCTURE.startingStack, 1500)).join(',') : '0,400,400,0,400,400,0,400')).split(',').map(Number), seconds: maxMin * 60, targetHands: target }), s = summarise(res);
  ck('at least ' + target + ' hands completed', s.completedHands >= target, s.completedHands); ck('tournaments were played to the end (winner = dealer winner)', s.tournamentsCompleted >= 1 && s.winnersMatchDealer, [s.tournamentsCompleted, s.winnersMatchDealer]);
  ck('no incorrect action, no invalid wager (oracle)', s.incorrectActions === 0 && s.invalidWagers === 0, [s.incorrectActions, s.invalidWagers]);
  ck('no missed state transition (every action the table applied was confirmed or flagged)', s.missedStateTransitions === 0 && s.confirmedButNotApplied === 0, [s.missedStateTransitions, s.confirmedButNotApplied]);
  ck('no hand-reconstruction failure; no untracked hand that needed a decision (a hand nobody acted in may be first seen finished)', s.reconstructionFailures === 0 && s.untrackedHandsNeedingInput === 0, { reconstructionFailures: s.reconstructionFailures, untrackedHands: s.untrackedHands, withoutDecision: s.untrackedHandsWithoutDecision, needingInput: s.untrackedHandsNeedingInput });
  ck('no stall or unexpected pause', res.violations.length === 0, res.violations.slice(0, 5)); ck('eliminations recognised', s.eliminationsSeen > 0, s.eliminationsSeen);
  ckM6(ck, res, n, checks); ckAudit(ck, res); ckLevels(ck, res);
  return { checks, metrics: s };
}] };

// 0.37.0 M6: --full-duration (sustained cash workloads) plays the WHOLE --max-minutes; --hands is then the minimum the session must reach
// (the check below is unchanged), instead of the point at which play stops.
const FULL_DURATION = process.argv.includes('--full-duration');
// 0.37.0 M3: CASH sessions. No tournament ends here: a busted player rebuys, players come and go; the table keeps playing until the target.
const CASHSUITE = { ['CASH-' + (FORMAT || '')]: ['Cash sessions (' + FORMAT + '): ' + arg('tables', '1') + ' table(s), straddle, rake, rebuys, top-ups, players joining / leaving / sitting out, until ' + arg('hands', '60') + ' hands' + (FULL_DURATION ? ' (at least; the whole ' + arg('max-minutes', '20') + ' minutes are played)' : ''), async (env) => {
  const { checks, ck } = M2.checker(), target = Number(arg('hands', '60')), maxMin = Number(arg('max-minutes', FAKE ? '4' : '20')), n = Number(arg('tables', '1'));
  const res = await playSlots(env, n, { tag: 'CASH', ...(FAULT_KINDS ? { faultKinds: FAULT_KINDS, faultEveryMs: 1000 * Number(arg('fault-every-s', String(spreadFaults(maxMin * 60)))) } : {}), seconds: maxMin * 60, targetHands: FULL_DURATION ? 0 : target, ...layoutOpts() }), s = summarise(res), gens = res.slots.flatMap((sl) => sl.tournaments);
  const cash = gens.map((x) => x.cash).filter(Boolean), aud = gens.map((x) => x.audit).filter(Boolean), sum = (f) => aud.reduce((a, x) => a + ((x.stats && f(x.stats)) || 0), 0), cnt = (k) => cash.reduce((a, x) => a + ((x.counts && x.counts[k]) || 0), 0);
  ck('at least ' + target + ' cash hands completed', s.completedHands >= target, s.completedHands);
  ck('every table played (confirmed actions on every table)', res.slots.every((sl) => sl.tournaments.some((x) => x.stats.confirmed > 0)), res.slots.map((sl) => sl.tournaments.reduce((a, x) => a + x.stats.confirmed, 0)));
  ck('no incorrect action, no invalid wager (oracle)', s.incorrectActions === 0 && s.invalidWagers === 0, [s.incorrectActions, s.invalidWagers]);
  ck('no missed state transition (every action the table applied was confirmed or flagged)', s.missedStateTransitions === 0 && s.confirmedButNotApplied === 0, [s.missedStateTransitions, s.confirmedButNotApplied]);
  ck('no hand-reconstruction failure; no untracked hand that needed a decision', s.reconstructionFailures === 0 && s.untrackedHandsNeedingInput === 0, { reconstructionFailures: s.reconstructionFailures, untrackedHands: s.untrackedHands, withoutDecision: s.untrackedHandsWithoutDecision, needingInput: s.untrackedHandsNeedingInput });
  ck('no stall or unexpected pause; no tournament end on a cash table', res.violations.length === 0 && s.tournamentsCompleted === 0, { violations: res.violations.slice(0, 5), tournamentsCompleted: s.tournamentsCompleted });
  ck('session accounting reconciles on every table (chips on the table + rake + cash-outs = buy-ins + rebuys + top-ups)', cash.length > 0 && cash.every((x) => x.reconciled), cash.map((x) => x.totals));
  ck('cash rules were exercised: straddles posted, rake collected (capped and no-flop-no-drop hands)', sum((x) => x.straddles) > 0 && sum((x) => x.rakedHands) > 0, { straddles: sum((x) => x.straddles), straddleOptions: sum((x) => x.straddleOptionsUsed), rakedHands: sum((x) => x.rakedHands), rakeCapped: sum((x) => x.rakeCapped), noFlopNoDrop: sum((x) => x.noFlopNoDrop), rakeChips: sum((x) => x.rakeChips), sidePotHands: sum((x) => x.sidePotHands) });
  const seatChanges = { joins: cnt('joins'), leaves: cnt('leaves'), sitOuts: cnt('sitOuts'), sitIns: cnt('sitIns'), rebuysAuto: cnt('rebuysAuto'), topUps: cnt('topUps') };
  ck('seat changes between hands recorded (joins, leaves, sitting out, rebuys, top-ups) - informational; their counts depend on the hands played', true, seatChanges);
  ckM6(ck, res, n, checks); ckAudit(ck, res); ckLevels(ck, res);
  return { checks, metrics: { ...s, cash: { seatChanges, sessions: cash } } };
}] };

// 0.36.2 M3.2: the focused T5 suite (RUN-M3.2-T5-TEST.cmd): T5 and T5P, --repeat N times, each repetition reported separately
const REPEAT = Math.max(1, Math.min(50, Number(arg('repeat', '1')) || 1));
function t5Suite() { const out = {}; for (let i = 1; i <= REPEAT; i++) { const sfx = REPEAT > 1 ? '#' + i : ''; out['T5' + sfx] = ACCEPTANCE.T5; out['T5P' + sfx] = ACCEPTANCE.T5P; } return out; }
async function main() {
  const SCEN = SUITE === 'stability' ? STABILITY : SUITE === 'sustained' ? SUSTAINED : SUITE === 'campaign' ? CAMPAIGN : SUITE === 'cash' ? CASHSUITE : SUITE === 't5' ? t5Suite() : ACCEPTANCE;
  const env = FAKE ? await M2.fakeEnv() : await M2.windowsEnv(), t0 = mono();
  const out = { format: 'eightmax-m3-gameplay-acceptance', version: 1, suite: SUITE, mouseSpeed: M2.MOUSE, logKeep: M2.LOG_KEEP_ARG === null ? 'Workbench default (3000)' : M2.LOG_KEEP_ARG, dealerKeep: M2.DEALER_KEEP_ARG === null ? 'simulator default (5000)' : M2.DEALER_KEEP_ARG, raiseSettle: M2.RAISE_SETTLE, raiseOptions: M2.RAISE_OPTS, raiseMode: M2.RAISE_OPTS.raiseMode || 'await', raiseRearrive: M2.RAISE_OPTS.raiseRearrive === true, raiseBeforeMove: M2.RAISE_OPTS.raiseBeforeMove !== false, tableFormat: FORMAT || 'tournament-8max (legacy table)', ...(STRUCTURE ? { structure: { preset: STRUCT, anteType: STRUCTURE.anteType, progression: STRUCTURE.progression, levels: STRUCTURE.levels.length } } : {}), seats: SEATN, app: EM.VERSION, milestone: '0.36.2-milestone-3', environment: env.kind, at: new Date().toISOString(), pipeline: M2.PIPELINE, policy: M2.POLICY, motion: M2.MOTION,
    machine: { platform: process.platform, release: os.release(), node: process.version, cpus: os.cpus().length, cpu: os.cpus()[0] && os.cpus()[0].model, ramGiB: +(os.totalmem() / 2 ** 30).toFixed(1) }, host: env.facts, scenarios: [] };
  try {
    for (const [id, [name, fn]] of Object.entries(SCEN)) {
      if (ONLY.length && !ONLY.includes(id) && !ONLY.includes(id.split('#')[0])) continue; const ts = mono(); console.log('--- ' + id + ': ' + name);
      const scope = new Scope(id); M2.setScope(scope); const work = Promise.resolve().then(() => fn(env)); let r, timedOut = false;
      const limit = SUITE === 'campaign' ? (Number(arg('max-minutes', FAKE ? '40' : '30')) + 10) * 60000 : SUITE === 'cash' ? (Number(arg('max-minutes', FAKE ? '4' : '20')) + 10) * 60000 /* 0.37.0 M3: the cash session's own budget is --max-minutes; this is only the safety net above it */ : SUITE === 'stability' || SUITE === 'sustained' ? (Number(arg('seconds', SUITE === 'sustained' ? '1800' : '90')) + 600) * 1000 : (FAKE ? 300000 : 900000);
      try { r = await withTimeout(work, limit, 'scenario ' + id + ' time limit'); }
      catch (e) { timedOut = e.code === 'ETIMEOUT'; r = { checks: [{ name: timedOut ? 'scenario finished within its time limit' : 'scenario ran to completion', pass: false, detail: e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : String(e) }] }; }
      if (timedOut) scope.aborted = true; await scope.cleanup(timedOut ? 'time limit' : 'finished'); if (timedOut) await settleWithin(work, 30000); M2.setScope(null);
      // 0.36.2 M3.2: a check marked warning (input confirmation in T5) never hides a failure: 'warning' only when every other check passed
      env.hooks.onRequest = null; const hard = r.checks.filter((c) => !c.warning), soft = r.checks.filter((c) => c.warning);
      const status = !r.checks.length || !hard.length || !hard.every((c) => c.pass) ? 'fail' : soft.every((c) => c.pass) ? 'pass' : 'warning';
      let diag = null; if (status !== 'pass') { try { diag = 'diag-' + SUITE + '-' + id + '.json'; fs.writeFileSync(path.join(M2.WORK, diag), JSON.stringify(M2.diagnosticsDump(scope), null, 1)); } catch (e) { diag = 'not written: ' + e.message; } }
      out.scenarios.push({ id, name, status, durationMs: Math.round(mono() - ts), timedOut, checks: r.checks, metrics: r.metrics || null, ...(diag ? { diagnostics: diag } : {}) });
      for (const c of r.checks) console.log('  [' + (c.pass ? 'PASS' : c.warning ? 'WARN' : 'FAIL') + '] ' + c.name + (c.detail !== null && c.detail !== undefined ? ' - ' + (typeof c.detail === 'string' ? c.detail : JSON.stringify(c.detail)).slice(0, 200) : ''));
      console.log('  => ' + status.toUpperCase() + ' (' + Math.round((mono() - ts) / 1000) + ' s)');
    }
  } finally { await env.stop(); }
  for (const c of M2.CHILDREN) if (!c.done) await settleWithin(c.promise, 5000);
  // 0.36.2 M3: the handle of a child that has just exited is closed in a later phase of the event loop: sample again (bounded, 1 s)
  // before calling anything a leak (Windows CI run 45203097931 reported the desktop host's handle, sampled one turn after its exit)
  const ALLOWED = ['PipeWrap', 'TTYWrap', 'FSReqCallback', 'FileHandle', 'Immediate']; let counts = {}, unexpected = [];
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, i ? 50 : 0)); counts = {}; for (const k of (process.getActiveResourcesInfo ? process.getActiveResourcesInfo() : [])) counts[k] = (counts[k] || 0) + 1;
    unexpected = Object.entries(counts).filter(([k]) => !ALLOWED.includes(k)).map(([k, v]) => k + ' x' + v); if (!unexpected.length) break;
  }
  out.cleanup = { childProcesses: M2.CHILDREN.map((c) => ({ ...c.info })), allChildrenExited: M2.CHILDREN.every((c) => c.done), activeResources: counts, unexpected, ok: M2.CHILDREN.every((c) => c.done) && unexpected.length === 0 };
  const failed = out.scenarios.filter((s) => s.status === 'fail'), warned = out.scenarios.filter((s) => s.status === 'warning');
  out.summary = { scenarios: out.scenarios.length, passed: out.scenarios.length - failed.length, failed: failed.length, withWarnings: warned.length, checks: out.scenarios.reduce((a, s) => a + s.checks.length, 0), failedChecks: out.scenarios.reduce((a, s) => a + s.checks.filter((c) => !c.pass && !c.warning).length, 0), warningChecks: out.scenarios.reduce((a, s) => a + s.checks.filter((c) => !c.pass && c.warning).length, 0), cleanupOk: out.cleanup.ok };
  out.overall = failed.length === 0 && out.scenarios.length > 0 && out.cleanup.ok ? 'PASS' : 'FAIL'; out.durationMs = Math.round(mono() - t0); out.exitCode = out.overall === 'PASS' ? 0 : 1;
  fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log('Gameplay acceptance ' + SUITE + ' (' + env.kind + '): ' + out.overall + ' - ' + out.summary.passed + '/' + out.summary.scenarios + ' scenarios' + (warned.length ? ' (' + warned.length + ' with warnings)' : '') + ' -> ' + OUT);
  process.exitCode = out.exitCode;
}
main().catch((e) => { console.error(e.stack); process.exitCode = 1; });
