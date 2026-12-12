#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: SOLVER COVERAGE of recorded decisions (Priority 4; OFFLINE replay only).
 *
 * A deterministic scenario matrix is played on the real simulator table by tools/record-hands-0370m64.cjs runScenario (no clock, seeds
 * from the cell id). For every cell:
 *   reconstruct   src/hand-replay.js decisionPoint (HandLedger) - every crossCheck field must be true, and the whole hand must replay;
 *   translate     src/solver-translate-535.js translate (supported? refusal code);
 *   chart lookup  analysis/chart-source.cjs lookup (exact? reasons);
 *   classify      exact        = an exact precomputed chart match OR a native calculation of the exact recorded line is possible;
 *                 approximate  = not exact; only analysis/chart-source.cjs approximate() with explicit allowApproximation:true gives an
 *                                answer: the mapping it would need is listed (the chart's numbers are never shown here);
 *                 unsupported  = neither; the refusal codes and reasons are listed.
 * A representative subset is then calculated natively end to end (analysis/analyzer.cjs, source 'native', small fixed budgets, threads 2)
 * and every result is checked again with src/decision-validator.js (illegal recommendations are counted and listed).
 *
 *   node tools/solver-coverage-0370m64.cjs matrix [--json]                     offline matrix + classification summary
 *   node tools/solver-coverage-0370m64.cjs run [--native] [--deals 20000] [--max-deals 100000] [--ev-samples 2000] [--threads 2]
 *        [--mem-mib 1024] [--cpu-budget-s 2100] [--only ID,ID] [--report-dir reports/0.37.0-m64] [--examples-dir examples/solver-analysis/coverage]
 *   node tools/solver-coverage-0370m64.cjs --out D      (the Milestone 6.4 test runner, option U) = run --native --report-dir D; prints a RESULT line
 *   --native needs the EightMax 5.35 program (bundled exe on Windows, EIGHTMAX_M64_MWCLI elsewhere); without it native cells are 'not run'.
 * Exit codes: 0 ok; 1 a cell failed to reconstruct / replay, a native result failed the decision validation, or --native ran nothing
 * (no solver program); 2 usage error.
 * Exports: FORMATS, STACKS, POSITIONS, STREETS, POT_TYPES, POSTFLOP_POTS, buildMatrix, evaluateCell, evaluateMatrix, summarise, fingerprint,
 *          nativeSubset, runNative, renderMarkdown, reportJson, childCpuSeconds, machine, main, seedOf.
 * This tool starts no process itself: native runs go through the analyzer and analysis/mwcli-bridge.cjs. */
// error codes that mean 'this budget did not train the hero hand at the node' (the cell is retried once at --max-deals)
const BUDGET_CODES = ['no-strategy-row', 'strategy-not-trained'];
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..');
const RHT = require('./record-hands-0370m64.cjs');
const RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js'), T = require('../src/solver-translate-535.js'), DV = require('../src/decision-validator.js');
const CS = require('../analysis/chart-source.cjs');

const TOOL = 'tools/solver-coverage-0370m64.cjs';
const REPORT_FORMAT = 'eightmax-workbench-solver-coverage', REPORT_VERSION = 1;
const FORMATS = Object.freeze([
  Object.freeze({ id: 'tournament-8max', short: 't8', n: 8, cash: false }), Object.freeze({ id: 'tournament-6max', short: 't6', n: 6, cash: false }),
  Object.freeze({ id: 'cash-8max', short: 'c8', n: 8, cash: true }), Object.freeze({ id: 'cash-6max', short: 'c6', n: 6, cash: true }),
]);
const STACKS = Object.freeze([5, 10, 15, 20, 25, 30, 40, 50, 75, 100]);
const POSITIONS = Object.freeze({ 8: Object.freeze(['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']), 6: Object.freeze(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']) });
const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river']);
const POT_TYPES = Object.freeze(['unopened', 'limped', 'single-raised', '3bet', '4bet', 'multiway']);
const POSTFLOP_POTS = Object.freeze(['single-raised', '3bet', '4bet', 'limped', 'multiway']);
const ICM_CONTEXT = Object.freeze({ 8: { payouts: [5000, 3000, 2000], playersLeft: 12, otherStacks: [2500, 2500, 2500, 2500] }, 6: { payouts: [5000, 3000, 2000], playersLeft: 9, otherStacks: [2500, 2500, 2500] } });
const BB = 100;   // chips per big blind in every scenario (sb 50, bb 100; individual ante 10 = 0.1 BB per dealt seat)

const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const r2 = (x) => Math.round(x * 100) / 100;
const seedOf = (id) => (parseInt(sha256('m64-coverage:' + id).slice(0, 8), 16) % 900000) + 1000;
const fmtOf = (id) => FORMATS.find((f) => f.id === id);

// ------------------------------------------------------------------------------------------------------------------- the matrix
/** Chart-matching sizes (in BB) for the format and stack: the 5.18 tournament sizes (lib_deep.js) or the cash chart sizes. */
function sizes(f, S) { const s = f.cash ? CS.sizesCash() : CS.sizes518(S); return { open: s.open, sbOpen: s.sbOpen, threeBet: r2(s.open * s.m3ip), fourBet: r2(r2(s.open * s.m3ip) * s.m4) }; }
/** The most a seat can wager in this street-0 situation (BB): the stack less its own ante. */
const maxTo = (f, S, anteType) => S - (f.cash || anteType === 'none' || anteType === 'big-blind' ? 0 : 0.1);
const raiseStep = (pos, toBB, cap) => (toBB >= cap - 1e-9 ? { pos, type: 'allin' } : { pos, type: 'raise', toBB });
const between = (order, a, b) => order.slice(order.indexOf(a) + 1, order.indexOf(b));
const folds = (list) => list.map((pos) => ({ pos, type: 'fold' }));

function baseScript(f, S, extra) {
  const s = { format: f.id, stackBB: S, seed: 0, button: 0, fillFolds: true, then: 'passive' };
  if (f.cash) s.anteType = 'none';
  return Object.assign(s, extra || {});
}

/** Preflop lines. Returns {line, heroPos, potType} or {skip: reason}. */
function preflopLine(f, S, situation, heroPos, opt) {
  const o = opt || {}, P = POSITIONS[f.n], z = sizes(f, S), cap = o.capBB || maxTo(f, S, o.anteType);
  const open = o.openBB || z.open;
  switch (situation) {
    case 'first-in': {
      if (heroPos === 'BB') return { line: [{ pos: 'SB', type: 'call' }, { pos: 'BB', type: 'check', decision: true }], heroPos, potType: 'limped' };
      return { line: [raiseStep(heroPos, heroPos === 'SB' ? z.sbOpen : open, cap)].map((x) => Object.assign(x, { decision: true })), heroPos, potType: 'unopened' };
    }
    case 'facing-open': {   // the position just before the hero opens, everyone between folds (UTG: facing a 3-bet instead)
      if (heroPos === 'UTG') return preflopLine(f, S, 'facing-3bet-utg', heroPos, o);
      const opener = P[P.indexOf(heroPos) - 1], size = opener === 'SB' ? z.sbOpen : open;
      if (size >= cap) return { skip: 'the open would be all-in' };
      return { line: [raiseStep(opener, size, cap), { pos: heroPos, type: 'call', decision: true }], heroPos, potType: 'single-raised' };
    }
    case 'facing-3bet-utg': {
      if (open >= cap) return { skip: 'the open would be all-in' };
      return { line: [{ pos: 'UTG', type: 'raise', toBB: open }].concat(folds(between(P, 'UTG', 'BTN')), [raiseStep('BTN', z.threeBet, cap), { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'fold' }, { pos: 'UTG', type: 'call', decision: true }]), heroPos: 'UTG', potType: '3bet' };
    }
    case 'facing-co-open': {
      const size = o.openBB || open; if (size >= cap) return { skip: 'the open would be all-in' };
      return { line: [{ pos: 'CO', type: 'raise', toBB: size }, { pos: 'BTN', type: 'fold' }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: o.heroType || 'call', decision: true }], heroPos: 'BB', potType: 'single-raised' };
    }
    case 'facing-co-open-btn-call': {
      if (open >= cap) return { skip: 'the open would be all-in' };
      return { line: [{ pos: 'CO', type: 'raise', toBB: open }, { pos: 'BTN', type: 'call' }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'call', decision: true }], heroPos: 'BB', potType: 'multiway' };
    }
    case 'facing-3bet': {   // CO opens, BTN 3-bets, the blinds fold, CO decides
      if (open >= cap) return { skip: 'the open would be all-in' };
      if (z.threeBet >= cap) return { skip: 'the 3-bet would be all-in (that is facing-jam)' };
      return { line: [{ pos: 'CO', type: 'raise', toBB: open }, { pos: 'BTN', type: 'raise', toBB: z.threeBet }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'fold' }, { pos: 'CO', type: 'call', decision: true }], heroPos: 'CO', potType: '3bet' };
    }
    case 'facing-4bet': {   // ... CO 4-bets, BTN decides
      if (open >= cap || z.threeBet >= cap) return { skip: 'the open or the 3-bet would be all-in' };
      return { line: [{ pos: 'CO', type: 'raise', toBB: open }, { pos: 'BTN', type: 'raise', toBB: z.threeBet }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'fold' }, raiseStep('CO', z.fourBet, cap), { pos: 'BTN', type: 'call', decision: true }], heroPos: 'BTN', potType: '4bet' };
    }
    case 'facing-jam': {    // CO moves all-in, BTN and SB fold, BB decides
      return { line: [{ pos: 'CO', type: 'allin' }, { pos: 'BTN', type: 'fold' }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'fold', decision: true }], heroPos: 'BB', potType: 'single-raised' };
    }
    case 'facing-limp': {   // UTG open-limps, everyone folds to the BTN
      return { line: [{ pos: 'UTG', type: 'call' }].concat(folds(between(P, 'UTG', 'BTN')), [{ pos: 'BTN', type: 'raise', toBB: 4, decision: true }]), heroPos: 'BTN', potType: 'limped' };
    }
    default: throw new Error('unknown situation ' + situation);
  }
}

/** The preflop part of a postflop pot type and the postflop acting order (live positions). */
function potPreflop(f, S, potType) {
  const P = POSITIONS[f.n], z = sizes(f, S), cap = maxTo(f, S);
  switch (potType) {
    case 'single-raised': return { line: [{ pos: 'CO', type: 'raise', toBB: z.open }, { pos: 'BTN', type: 'fold' }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'call' }], order: ['BB', 'CO'] };
    case '3bet': return { line: [{ pos: 'CO', type: 'raise', toBB: z.open }, raiseStep('BTN', z.threeBet, cap), { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'fold' }, { pos: 'CO', type: 'call' }], order: ['CO', 'BTN'] };
    case '4bet': return { line: [{ pos: 'CO', type: 'raise', toBB: z.open }, raiseStep('BTN', z.threeBet, cap), { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'fold' }, raiseStep('CO', z.fourBet, cap), { pos: 'BTN', type: 'call' }], order: ['CO', 'BTN'] };
    case 'limped': return { line: [{ pos: 'SB', type: 'call' }, { pos: 'BB', type: 'check' }], order: ['SB', 'BB'], fillFromSB: true };
    case 'multiway': return { line: [{ pos: 'CO', type: 'raise', toBB: z.open }, { pos: 'BTN', type: 'call' }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'call' }], order: ['BB', 'CO', 'BTN'] };
    default: throw new Error('unknown pot type ' + potType + ' (' + P.length + ')');
  }
}

/** A pending decision of a partial script (then:'stop'), to size a bet from the pot. */
function pendingOf(script) {
  const r = RHT.runScenario(Object.assign({}, script, { then: 'stop' }));
  return HR.decisionPoint(r.record, r.record.actions.length);
}

/** Postflop line: x/x to the street, then the hero acts first ('first') or faces a half-pot bet ('facing-bet' / 'facing-jam'). */
function postflopScript(f, S, street, potType, decision, extra) {
  const pf = potPreflop(f, S, potType), streets = STREETS.slice(1, STREETS.indexOf(street));
  const line = pf.line.slice();
  for (const st of streets) pf.order.forEach((pos, i) => line.push(Object.assign({ pos, type: 'check' }, i === 0 ? { street: st } : {})));
  const hero = pf.order[0], base = baseScript(f, S, extra);
  if (decision === 'first') { line.push({ pos: hero, type: 'check', street, decision: true }); return { script: Object.assign(base, { line }), heroPos: hero }; }
  line.push({ pos: hero, type: 'check', street });
  const bettor = pf.order[1];
  let bet;
  if (decision === 'facing-jam') bet = { pos: bettor, type: 'allin' };
  else {
    const dp = pendingOf(Object.assign({}, base, { line }));
    if (!dp.ok) throw new Error('cannot size the bet: ' + JSON.stringify(dp.problems));
    const me = dp.seats.find((s) => s.position === bettor), want = Math.max(BB, Math.round(dp.pot * 0.5));
    bet = want >= me.stack + me.streetBet ? { pos: bettor, type: 'allin' } : { pos: bettor, type: 'bet', to: want };
  }
  line.push(bet);
  for (const pos of pf.order.slice(2)) line.push({ pos, type: 'call' });
  line.push({ pos: hero, type: 'call', decision: true });
  return { script: Object.assign(base, { line }), heroPos: hero };
}

/** The whole matrix: [{id, part, format, stackBB, heroPos, street, potType, situation, payoff, features[], script}], plus skipped combinations. */
function buildMatrix() {
  const cells = [], skipped = [];
  const add = (c) => { c.script.seed = seedOf(c.id); c.script.label = c.id; cells.push(Object.freeze(c)); };
  // A: preflop, every format x stack x hero position (first in / facing the previous position's open), plus BB vs CO and BB multiway
  for (const f of FORMATS) for (const S of STACKS) {
    const P = POSITIONS[f.n];
    for (const pos of P) for (const situation of ['first-in', 'facing-open']) {
      const id = ['A', f.short, S + 'bb', pos, situation].join(':'), L = preflopLine(f, S, situation, pos);
      if (L.skip) { skipped.push({ id, reason: L.skip }); continue; }
      add({ id, part: 'A', format: f.id, stackBB: S, heroPos: L.heroPos, street: 'preflop', potType: L.potType, situation: situation === 'facing-open' && pos === 'UTG' ? 'facing-3bet-utg' : situation, payoff: 'chip', features: [], script: baseScript(f, S, { line: L.line }) });
    }
    for (const situation of ['facing-co-open', 'facing-co-open-btn-call']) {
      const id = ['A', f.short, S + 'bb', 'BB', situation].join(':'), L = preflopLine(f, S, situation, 'BB');
      if (L.skip) { skipped.push({ id, reason: L.skip }); continue; }
      add({ id, part: 'A', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: L.potType, situation, payoff: 'chip', features: [], script: baseScript(f, S, { line: L.line }) });
    }
  }
  // A2: cash at 100 BB with the Workbench acceptance rake (5 %, cap 3 BB, no flop no drop), and with that rake plus the 2 BB straddle
  const RAKE = { percent: 5, cap: 300, noFlopNoDrop: true };
  for (const f of FORMATS.filter((x) => x.cash)) {
    const P = POSITIONS[f.n];
    for (const pos of P) for (const situation of ['first-in', 'facing-open']) {
      const id = ['A2', f.short, '100bb', 'rake', pos, situation].join(':'), L = preflopLine(f, 100, situation, pos);
      add({ id, part: 'A2', format: f.id, stackBB: 100, heroPos: L.heroPos, street: 'preflop', potType: L.potType, situation: situation === 'facing-open' && pos === 'UTG' ? 'facing-3bet-utg' : situation, payoff: 'chip', features: ['rake'], script: baseScript(f, 100, { line: L.line, rake: RAKE }) });
    }
    // straddle by UTG: UTG+1 .. BB first in (raise to 5 BB; BB raise to 6 BB), UTG (the straddler, last to act preflop) facing a BTN open
    for (const pos of P.slice(1)) {
      const id = ['A2', f.short, '100bb', 'straddle+rake', pos, 'first-in'].join(':');
      add({ id, part: 'A2', format: f.id, stackBB: 100, heroPos: pos, street: 'preflop', potType: 'unopened', situation: 'first-in', payoff: 'chip', features: ['rake', 'straddle'], script: baseScript(f, 100, { line: [{ pos, type: 'raise', toBB: pos === 'BB' ? 6 : 5, decision: true }], rake: RAKE, straddle: 200 }) });
    }
  }
  // B: postflop, every format x {25, 100} BB x street x pot type x {hero first to act, hero facing a bet}
  for (const f of FORMATS) for (const S of [25, 100]) for (const street of STREETS.slice(1)) for (const potType of POSTFLOP_POTS) for (const decision of ['first', 'facing-bet']) {
    const id = ['B', f.short, S + 'bb', street, potType, decision].join(':'), p = postflopScript(f, S, street, potType, decision);
    add({ id, part: 'B', format: f.id, stackBB: S, heroPos: p.heroPos, street, potType, situation: decision, payoff: 'chip', features: [], script: p.script });
  }
  // C: special situations
  const special = (id, f, S, situation, L, features, extra, payoff) => {
    if (L.skip) { skipped.push({ id, reason: L.skip }); return; }
    add({ id, part: 'C', format: f.id, stackBB: S, heroPos: L.heroPos, street: L.street || 'preflop', potType: L.potType, situation, payoff: payoff || 'chip', features, script: baseScript(f, S, Object.assign({ line: L.line }, extra || {})) });
  };
  for (const f of FORMATS) {
    for (const S of [15, 25, 40, 100]) for (const situation of ['facing-3bet', 'facing-4bet']) special(['C', f.short, S + 'bb', situation].join(':'), f, S, situation, preflopLine(f, S, situation), []);
    for (const S of [5, 10, 15, 25]) special(['C', f.short, S + 'bb', 'facing-jam'].join(':'), f, S, 'facing-jam', preflopLine(f, S, 'facing-jam'), ['all-in']);
    { const p = postflopScript(f, 25, 'flop', 'single-raised', 'facing-jam'); add({ id: ['C', f.short, '25bb', 'flop-facing-jam'].join(':'), part: 'C', format: f.id, stackBB: 25, heroPos: p.heroPos, street: 'flop', potType: 'single-raised', situation: 'facing-jam', payoff: 'chip', features: ['all-in'], script: p.script }); }
    // jam option only: 5 BB facing a 3 BB open (min-raise to 5 = the whole stack); and a 3.5 BB BB facing a 2 BB open (call not all-in)
    special(['C', f.short, '5bb', 'jam-only-vs-3bb-open'].join(':'), f, 5, 'jam-only', preflopLine(f, 5, 'facing-co-open', 'BB', { openBB: 3 }), ['all-in']);
    { const st = new Array(f.n).fill(25 * BB); st[2] = 250; const L = preflopLine(f, 25, 'facing-co-open', 'BB', { openBB: 2 }); special(['C', f.short, 'bb2.5-vs-25bb', 'jam-only-short-bb'].join(':'), f, 25, 'jam-only', L, ['all-in', 'unequal-stacks'], { stackBB: undefined, stacks: st }); }
    { const st = new Array(f.n).fill(25 * BB); st[2] = 200; const L = preflopLine(f, 25, 'facing-co-open', 'BB', { openBB: 2.5 }); special(['C', f.short, 'bb2-vs-25bb', 'call-is-all-in'].join(':'), f, 25, 'call-is-all-in', L, ['all-in', 'unequal-stacks'], { stackBB: undefined, stacks: st }); }
    // off-chart open sizes (the first-integration 2.5 BB open; cash 3 BB)
    special(['C', f.short, (f.cash ? 100 : 25) + 'bb', 'facing-co-open-offsize'].join(':'), f, f.cash ? 100 : 25, 'facing-co-open-offsize', preflopLine(f, f.cash ? 100 : 25, 'facing-co-open', 'BB', { openBB: f.cash ? 3 : 2.5 }), ['off-chart-size']);
    special(['C', f.short, (f.cash ? 100 : 25) + 'bb', 'facing-utg-limp'].join(':'), f, f.cash ? 100 : 25, 'facing-limp', preflopLine(f, f.cash ? 100 : 25, 'facing-limp'), ['open-limp']);
    // a raise war: 9 raises on the preflop (the engine takes at most 8 per street)
    { const S = 100, line = []; for (let i = 1; i <= 9; i++) line.push({ pos: i % 2 ? 'CO' : 'BTN', type: 'raise', toBB: 2 * i }); line.splice(2, 0, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'fold' }); line.push({ pos: 'BTN', type: 'call', decision: true });
      special(['C', f.short, S + 'bb', 'nine-raises'].join(':'), f, S, 'raise-war', { line, heroPos: 'BTN', potType: '5bet+' }, ['raise-war']); }
    if (!f.cash) {
      for (const S of [15, 25, 50]) {
        special(['C', f.short, S + 'bb', 'bb-ante', 'facing-co-open'].join(':'), f, S, 'facing-co-open', preflopLine(f, S, 'facing-co-open', 'BB', { anteType: 'big-blind' }), ['bb-ante'], { anteType: 'big-blind' });
        special(['C', f.short, S + 'bb', 'bb-ante', 'BTN-first-in'].join(':'), f, S, 'first-in', preflopLine(f, S, 'first-in', 'BTN', { anteType: 'big-blind' }), ['bb-ante'], { anteType: 'big-blind' });
      }
      const icm = { tournamentContext: ICM_CONTEXT[f.n] };
      special(['C', f.short, '25bb', 'icm', 'facing-co-open'].join(':'), f, 25, 'facing-co-open', preflopLine(f, 25, 'facing-co-open', 'BB'), ['icm'], icm, 'icm');
      special(['C', f.short, '25bb', 'icm', 'BTN-first-in'].join(':'), f, 25, 'first-in', preflopLine(f, 25, 'first-in', 'BTN'), ['icm'], icm, 'icm');
      special(['C', f.short, '10bb', 'icm', 'facing-jam'].join(':'), f, 10, 'facing-jam', preflopLine(f, 10, 'facing-jam'), ['icm', 'all-in'], icm, 'icm');
      const big = { tournamentContext: { payouts: [5000, 3000, 2000], playersLeft: 20, otherStacks: new Array(20 - f.n).fill(2500) } };
      special(['C', f.short, '25bb', 'icm-20-left', 'facing-co-open'].join(':'), f, 25, 'facing-co-open', preflopLine(f, 25, 'facing-co-open', 'BB'), ['icm'], big, 'icm');
    } else {
      const rake = { percent: 5, cap: 300, noFlopNoDrop: true };
      special(['C', f.short, '100bb', 'rake', 'facing-btn-open'].join(':'), f, 100, 'facing-open', { line: [{ pos: 'BTN', type: 'raise', toBB: 2.5 }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'call', decision: true }], heroPos: 'BB', potType: 'single-raised' }, ['rake'], { rake });
      { const p = postflopScript(f, 100, 'flop', 'single-raised', 'facing-bet', { rake }); add({ id: ['C', f.short, '100bb', 'rake', 'flop-facing-bet'].join(':'), part: 'C', format: f.id, stackBB: 100, heroPos: p.heroPos, street: 'flop', potType: 'single-raised', situation: 'facing-bet', payoff: 'chip', features: ['rake'], script: p.script }); }
      { const p = postflopScript(f, 100, 'river', 'multiway', 'facing-bet', { rake }); add({ id: ['C', f.short, '100bb', 'rake', 'river-multiway-facing-bet'].join(':'), part: 'C', format: f.id, stackBB: 100, heroPos: p.heroPos, street: 'river', potType: 'multiway', situation: 'facing-bet', payoff: 'chip', features: ['rake'], script: p.script }); }
      special(['C', f.short, '100bb', 'rake-4pct', 'facing-btn-open'].join(':'), f, 100, 'facing-open', { line: [{ pos: 'BTN', type: 'raise', toBB: 2.5 }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'call', decision: true }], heroPos: 'BB', potType: 'single-raised' }, ['rake'], { rake: { percent: 4, cap: 300, noFlopNoDrop: true } });
      special(['C', f.short, '100bb', 'rake-flop-drop', 'facing-btn-open'].join(':'), f, 100, 'facing-open', { line: [{ pos: 'BTN', type: 'raise', toBB: 2.5 }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'call', decision: true }], heroPos: 'BB', potType: 'single-raised' }, ['rake'], { rake: { percent: 5, cap: 300, noFlopNoDrop: false } });
      // straddle (2 bb by UTG; UTG stays first in preflop order and acts last preflop): the next seat first in; UTG (the straddler) facing a BTN open
      const P = POSITIONS[f.n], next = P[1];
      special(['C', f.short, '100bb', 'straddle', next + '-first-in'].join(':'), f, 100, 'first-in', { line: [{ pos: next, type: 'raise', toBB: 5, decision: true }], heroPos: next, potType: 'unopened' }, ['straddle'], { straddle: 200 });
      special(['C', f.short, '100bb', 'straddle', 'UTG-facing-btn-open'].join(':'), f, 100, 'facing-open', { line: [{ pos: 'BTN', type: 'raise', toBB: 5 }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'fold' }, { pos: 'UTG', type: 'call', decision: true }], heroPos: 'UTG', potType: 'single-raised' }, ['straddle'], { straddle: 200 });
      special(['C', f.short, '100bb', 'straddle+rake', 'UTG-facing-btn-open'].join(':'), f, 100, 'facing-open', { line: [{ pos: 'BTN', type: 'raise', toBB: 5 }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'fold' }, { pos: 'UTG', type: 'call', decision: true }], heroPos: 'UTG', potType: 'single-raised' }, ['straddle', 'rake'], { straddle: 200, rake });
      special(['C', f.short, '100bb', 'straddle-3bb', next + '-first-in'].join(':'), f, 100, 'first-in', { line: [{ pos: next, type: 'raise', toBB: 7, decision: true }], heroPos: next, potType: 'unopened' }, ['straddle'], { straddle: 300 });
    }
  }
  for (const c of cells) if (c.script.stackBB === undefined) delete c.script.stackBB;
  return { cells, skipped };
}

// ------------------------------------------------------------------------------------------------------------------- evaluation
const short = (s, n) => { const t = String(s === undefined || s === null ? '' : s); return t.length > (n || 240) ? t.slice(0, (n || 240) - 3) + '...' : t; };
function chartView(L) {
  if (L.ok) return { ok: true, chartId: L.source.chartId, library: L.source.library, model: L.source.model, warnings: (L.warnings || []).length, alternatives: (L.alternatives || []).map((a) => a.source && a.source.chartId) };
  return { ok: false, code: L.code, reasons: (L.reasons || [L.message]).map((r) => short(r, 200)) };
}
function nativeView(tr) {
  if (tr.ok) return { ok: true, n: tr.spec.n, protocol: tr.spec.protocol, payoff: tr.model.payoff, recordedInTree: tr.recordedAction ? tr.recordedAction.inTree : null, assumptions: tr.model.assumptions.length, menuChanges: tr.changes.length };
  return { ok: false, code: tr.code, reason: short(tr.reason, 240) };
}

/** Offline evaluation of one cell (no solver). Never throws. */
function evaluateCell(cell) {
  const out = { id: cell.id, part: cell.part, format: cell.format, stackBB: cell.stackBB, heroPos: cell.heroPos, street: cell.street, potType: cell.potType, situation: cell.situation, payoff: cell.payoff, features: cell.features.slice() };
  let r;
  try { r = RHT.runScenario(cell.script); } catch (e) { out.status = 'error'; out.error = { code: e.name === 'ScenarioError' ? 'scenario-refused' : 'scenario-error', message: short(e.message) }; return out; }
  const rec = r.record, k = r.summary.heroActionIndex, dp = HR.decisionPoint(rec, k);
  out.recordKey = r.summary.recordKey; out.actionIndex = k; out.replayOk = rec.replayCheck.ok === true;
  out.crossCheckOk = !!(dp.ok && dp.crossCheck && Object.values(dp.crossCheck).every((v) => v === true));
  if (!dp.ok) { out.status = 'error'; out.error = { code: 'reconstruction-failed', message: short(JSON.stringify(dp.problems)) }; return out; }
  out.tags = HR.classify(dp);
  out.expect = [];
  if (dp.hero.position !== cell.heroPos) out.expect.push('hero ' + dp.hero.position + ' != ' + cell.heroPos);
  if (dp.street !== cell.street) out.expect.push('street ' + dp.street + ' != ' + cell.street);
  out.decision = { pot: dp.bb.pot, toCall: dp.bb.legal.toCall, effectiveStack: dp.bb.effectiveStack, live: dp.seats.filter((s) => s.status !== 'folded').length, canRaise: dp.legal.canRaise, allInOnly: dp.legal.allInOnly, recorded: dp.recordedAction ? dp.recordedAction.type : null };
  const payoff = cell.payoff;
  out.native = nativeView(T.translate(dp, { payoff }));
  out.chart = chartView(CS.lookup(dp, { payoff }));
  if (payoff === 'icm') { out.chipNative = nativeView(T.translate(dp, { payoff: 'chip' })); out.chipChart = chartView(CS.lookup(dp, { payoff: 'chip' })); }
  const exactBy = [];
  if (out.chart.ok) exactBy.push('precomputed');
  if (out.native.ok) exactBy.push('native');
  if (exactBy.length) { out.status = 'exact'; out.exactBy = exactBy; return out; }
  const ap = CS.approximate(dp, { allowApproximation: true, payoff: 'chip' });
  if (ap.ok) {
    out.status = 'approximate';
    // only what the mapping would be: never the chart's numbers for a situation that is not exactly in the chart
    out.approximation = { chartId: ap.source.chartId, library: ap.source.library, mapping: (ap.approximation.mapping || []).map((m) => ({ what: m.what, position: m.position || null, from: m.from, to: m.to })), rule: short(ap.approximation.rule, 300), payoffNote: payoff === 'icm' ? 'the chart is chip EV; the ICM payoff would also be replaced by chip EV' : null };
    return out;
  }
  out.status = 'unsupported';
  out.unsupported = { codes: [out.native.code, out.chart.code, ap.code].filter(Boolean), nativeReason: out.native.reason, chartReasons: out.chart.reasons, approximation: ap.code + (ap.reasons ? ': ' + short(ap.reasons.join('; '), 240) : '') };
  return out;
}

function evaluateMatrix(matrix) {
  const m = matrix || buildMatrix(), t0 = Date.now();
  const cells = m.cells.map(evaluateCell);
  return { cells, skipped: m.skipped, ms: Date.now() - t0 };
}

// ------------------------------------------------------------------------------------------------------------------- summary
function countBy(cells, key) {
  const out = {};
  for (const c of cells) { const k = typeof key === 'function' ? key(c) : c[key]; const o = out[k] || (out[k] = { cells: 0, exact: 0, approximate: 0, unsupported: 0, error: 0, precomputed: 0, native: 0 }); o.cells++; o[c.status]++; if (c.exactBy) for (const b of c.exactBy) o[b]++; }
  return out;
}
/** Deterministic fingerprint of the offline classification (what the test reproduces). */
function fingerprint(cells) {
  return sha256(JSON.stringify(cells.map((c) => [c.id, c.recordKey, c.actionIndex, c.status, c.exactBy || null, c.native ? c.native.code || 'ok' : null, c.chart ? c.chart.code || c.chart.chartId : null, c.tags || null])));
}
function summarise(ev) {
  const cells = ev.cells, tagSet = new Set(cells.flatMap((c) => c.tags || []));
  const unsupported = {};
  for (const c of cells.filter((x) => x.status === 'unsupported')) {
    const key = c.unsupported.codes[0] + ' | ' + c.unsupported.nativeReason;
    const u = unsupported[key] || (unsupported[key] = { nativeCode: c.native.code, nativeReason: c.native.reason, chartCode: c.chart.code, chartReasons: c.chart.reasons, approximation: c.unsupported.approximation, cells: 0, examples: [] });
    u.cells++; if (u.examples.length < 4) u.examples.push(c.id);
  }
  const approx = {};
  for (const c of cells.filter((x) => x.status === 'approximate')) {
    const key = c.native.code + ' | ' + c.approximation.mapping.map((m) => m.what + ':' + String(m.from).replace(/[0-9.]+ BB/g, 'x BB')).join(', ');
    const a = approx[key] || (approx[key] = { nativeCode: c.native.code, nativeReason: c.native.reason, mappingKinds: c.approximation.mapping.map((m) => m.what), cells: 0, examples: [] });
    a.cells++; if (a.examples.length < 4) a.examples.push({ id: c.id, chartId: c.approximation.chartId, mapping: c.approximation.mapping, payoffNote: c.approximation.payoffNote || null });
  }
  const problems = cells.filter((c) => c.status === 'error' || !c.replayOk || !c.crossCheckOk || (c.expect && c.expect.length)).map((c) => ({ id: c.id, status: c.status, error: c.error || null, replayOk: c.replayOk, crossCheckOk: c.crossCheckOk, expect: c.expect || [] }));
  return {
    cells: cells.length, skipped: ev.skipped.length, fingerprint: fingerprint(cells), recordKeysSha256: sha256(cells.map((c) => c.recordKey || '').join('\n')),
    totals: { exact: cells.filter((c) => c.status === 'exact').length, approximate: cells.filter((c) => c.status === 'approximate').length, unsupported: cells.filter((c) => c.status === 'unsupported').length, error: cells.filter((c) => c.status === 'error').length,
      exactPrecomputed: cells.filter((c) => c.exactBy && c.exactBy.includes('precomputed')).length, exactNative: cells.filter((c) => c.exactBy && c.exactBy.includes('native')).length,
      exactBoth: cells.filter((c) => c.exactBy && c.exactBy.length === 2).length, exactPrecomputedOnly: cells.filter((c) => c.exactBy && c.exactBy.join() === 'precomputed').length, exactNativeOnly: cells.filter((c) => c.exactBy && c.exactBy.join() === 'native').length,
      replayOk: cells.filter((c) => c.replayOk).length, crossCheckOk: cells.filter((c) => c.crossCheckOk).length },
    byFormat: countBy(cells, 'format'), byStreet: countBy(cells, 'street'), byPotType: countBy(cells, (c) => (c.tags ? c.tags[2] : c.potType)), byStack: countBy(cells, 'stackBB'), byPosition: countBy(cells, (c) => c.format.slice(-4) + ' ' + c.heroPos),
    byPart: countBy(cells, 'part'), byLive: countBy(cells, (c) => (c.tags ? c.tags[1] : '?')), byFeature: countBy(cells.flatMap((c) => c.features.map((f) => Object.assign({}, c, { feature: f }))), 'feature'),
    tagsCovered: [...tagSet].sort(), unsupported: Object.values(unsupported).sort((a, b) => b.cells - a.cells), approximate: Object.values(approx).sort((a, b) => b.cells - a.cells), problems,
  };
}

// ------------------------------------------------------------------------------------------------------------------- native subset
/** The representative subset calculated natively: ids in a fixed order (every format x street x pot type, all positions at 25 BB
 *  preflop, every stack depth, all-in, BB ante, straddle, rake, ICM). */
function nativeSubset(cells) {
  const ids = [], has = new Set(cells.map((c) => c.id)), push = (id) => { if (has.has(id) && !ids.includes(id)) ids.push(id); };
  for (const f of FORMATS) {
    const S = f.cash ? 100 : 25, P = POSITIONS[f.n];
    // preflop pot types
    push(['A', f.short, S + 'bb', 'BTN', 'first-in'].join(':')); push(['A', f.short, S + 'bb', 'BB', 'first-in'].join(':'));
    push(['A', f.short, S + 'bb', 'BB', 'facing-co-open'].join(':')); push(['C', f.short, S + 'bb', 'facing-3bet'].join(':')); push(['C', f.short, S + 'bb', 'facing-4bet'].join(':'));
    push(['A', f.short, S + 'bb', 'BB', 'facing-co-open-btn-call'].join(':'));
    // postflop: every street x pot type (alternating hero first / facing a bet)
    STREETS.slice(1).forEach((street, si) => POSTFLOP_POTS.forEach((pt, pi) => push(['B', f.short, S + 'bb', street, pt, (si + pi) % 2 ? 'facing-bet' : 'first'].join(':'))));
    // every position at 25 BB preflop
    for (const pos of P) push(['A', f.short, '25bb', pos, 'first-in'].join(':'));
  }
  for (const S of STACKS) push(['A', 't8', S + 'bb', 'BB', 'facing-co-open'].join(':'));
  for (const id of ['C:t8:10bb:facing-jam', 'C:t8:25bb:flop-facing-jam', 'C:t8:5bb:jam-only-vs-3bb-open', 'C:t8:bb2.5-vs-25bb:jam-only-short-bb', 'C:t8:bb2-vs-25bb:call-is-all-in',
    'C:t8:25bb:bb-ante:facing-co-open', 'C:t6:25bb:bb-ante:BTN-first-in', 'C:c8:100bb:straddle:UTG-facing-btn-open', 'C:c6:100bb:straddle+rake:UTG-facing-btn-open', 'C:c8:100bb:rake:flop-facing-bet',
    'C:c6:100bb:rake:river-multiway-facing-bet', 'C:t8:25bb:icm:facing-co-open', 'C:t6:10bb:icm:facing-jam', 'C:t8:25bb:facing-co-open-offsize', 'A2:c8:100bb:rake:BTN:first-in', 'A2:c6:100bb:straddle+rake:HJ:first-in', 'A2:c8:100bb:straddle+rake:BB:first-in']) push(id);
  return ids;
}

const clockTicks = 100;   // USER_HZ on Linux
/** CPU seconds of this process's finished children (mwcli runs), from /proc/self/stat (cutime + cstime); null elsewhere. */
function childCpuSeconds() {
  try { const s = fs.readFileSync('/proc/self/stat', 'utf8'), f = s.slice(s.lastIndexOf(')') + 2).split(' '); return (Number(f[13]) + Number(f[14])) / clockTicks; } catch (e) { return null; }
}

/** Runs the native subset through the analyzer. opts: {deals, maxDeals, evSamples, threads, memMiB, cpuBudgetS, ids, log}. */
async function runNative(cellsById, ids, opts) {
  const o = Object.assign({ deals: 20000, maxDeals: 100000, evSamples: 2000, evSeed: 7, threads: 2, memMiB: 1024, cpuBudgetS: 2100, timeoutMs: 600000 }, opts || {});
  const log = typeof o.log === 'function' ? o.log : () => {};
  const A = require('../analysis/analyzer.cjs');
  const wb = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-coverage-'));
  const an = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false });
  const out = { settings: { deals: o.deals, maxDeals: o.maxDeals, evSamples: o.evSamples, evSeed: o.evSeed, threads: o.threads, memMiB: o.memMiB, source: 'native', menus: 'default', cpuBudgetS: o.cpuBudgetS }, identity: null, cells: [] };
  const cpu0 = childCpuSeconds(), t0 = Date.now();
  try {
    const id = await an.identity();
    out.identity = { ok: id.ok, code: id.code, build: id.verify && id.verify.build, sha256: id.verify && id.verify.sha256, kind: id.verify && id.verify.kind, identityVerified: !!(id.verify && id.verify.identityVerified) };
    for (const cid of ids) {
      const cell = cellsById.get(cid), row = { id: cid };
      out.cells.push(row);
      if (!cell) { row.ran = false; row.reason = 'no such cell'; continue; }
      if (!id.ok) { row.ran = false; row.reason = 'solver not available: ' + id.code; continue; }
      const used = childCpuSeconds() - cpu0;
      if (cpu0 !== null && used > o.cpuBudgetS) { row.ran = false; row.reason = 'not run: CPU budget of ' + o.cpuBudgetS + ' s used up'; continue; }
      const r = RHT.runScenario(cell.script), k = r.summary.heroActionIndex, dp = HR.decisionPoint(r.record, k);
      const tr = T.translate(dp, { payoff: cell.payoff });
      if (!tr.ok) { row.ran = false; row.reason = 'not run: the translation refuses it (' + tr.code + ')'; continue; }
      const ladder = [o.deals].concat(o.maxDeals > o.deals ? [o.maxDeals] : []);
      let res = null, deals = null; const attempts = [];
      for (const d of ladder) {
        const c1 = childCpuSeconds();
        res = await an.analyze(r.record, k, { source: 'native', payoff: cell.payoff, limits: { deals: d, threads: o.threads, memMiB: o.memMiB, timeoutMs: o.timeoutMs, evSamples: o.evSamples, evSeed: o.evSeed }, useCache: false, embedRecord: false, tool: TOOL });
        deals = d; attempts.push({ deals: d, status: res.coverage.status, error: res.errors[0] ? res.errors[0].code : null, cpuS: c1 === null ? null : Math.round((childCpuSeconds() - c1) * 100) / 100, totalMs: res.timing.totalMs });
        if (!(res.errors[0] && BUDGET_CODES.includes(res.errors[0].code))) break;
      }
      const dv = DV.validate(dp, res), q = res.coverage.quality || {};
      Object.assign(row, {
        ran: true, deals, attempts, status: res.coverage.status, sourceKind: res.source.kind, errors: res.errors.map((e) => e.code), payoff: cell.payoff,
        actions: res.actions.map((a) => ({ id: a.id, kind: a.kind, toChips: a.toChips, frequency: a.frequency, evBB: a.evBB, legal: a.legal })),
        recommendation: res.actions.length > 0, analyzerValidation: res.validation ? res.validation.ok : null, validatorOk: dv.ok, validatorProblems: dv.problems.map((p) => p.code),
        illegalActions: res.actions.filter((a) => !a.legal).map((a) => a.id),
        quality: { visited: q.visited === undefined ? null : q.visited, rowFound: q.rowFound === undefined ? null : q.rowFound, keyFound: q.keyFound === undefined ? null : q.keyFound, evStatus: q.evStatus || null, influence: q.influence || null, maxFallbackShare: q.maxFallbackShare === undefined ? null : q.maxFallbackShare },
        warnings: (res.coverage.warnings || []).map((w) => w.code),
        timing: { trainMs: res.timing.trainMs, nodeMs: res.timing.nodeMs, evMs: res.timing.evMs, totalMs: res.timing.totalMs },
        resources: res.resources ? { threadsRequested: res.resources.threadsRequested, threadsUsed: res.resources.threadsUsed, peakRssMiB: res.resources.peakRssMiB, tableMiB: res.resources.tableMiB, stateBytes: res.resources.stateBytes } : null,
        hashes: res.reproducibility ? { specSha256: res.reproducibility.specSha256 || null, stateSha256: res.reproducibility.stateSha256 || null, nodeOutputSha256: res.reproducibility.nodeOutputSha256 || null } : null,
        gtoClaim: res.gtoClaim, accuracyVerified: res.accuracyVerified,
      });
      log(cid + ' ' + row.status + ' ' + (row.errors[0] || '') + ' deals ' + deals + ' validator ' + (row.validatorOk ? 'ok' : 'FAIL ' + row.validatorProblems.join(',')) + ' ' + Math.round(res.timing.totalMs) + ' ms');
    }
  } finally { an.close(); fs.rmSync(wb, { recursive: true, force: true }); }
  const ran = out.cells.filter((c) => c.ran);
  out.totals = {
    selected: ids.length, ran: ran.length, notRun: out.cells.length - ran.length, exact: ran.filter((c) => c.status === 'exact').length, error: ran.filter((c) => c.status === 'error').length,
    withRecommendation: ran.filter((c) => c.recommendation).length, validatorOk: ran.filter((c) => c.validatorOk).length,
    illegalRecommendations: ran.filter((c) => c.recommendation && (!c.validatorOk || c.illegalActions.length)).length,
    rejectedByValidation: ran.filter((c) => c.errors.includes('decision-validation-failed')).length,
    noStrategyRow: ran.filter((c) => c.errors[0] === 'no-strategy-row').length,
    notTrained: ran.filter((c) => c.errors[0] === 'strategy-not-trained').length,
    errorsByCode: ran.reduce((m, c) => { if (c.errors[0]) m[c.errors[0]] = (m[c.errors[0]] || 0) + 1; return m; }, {}),
    childCpuSeconds: cpu0 === null ? null : Math.round((childCpuSeconds() - cpu0) * 10) / 10, wallSeconds: Math.round((Date.now() - t0) / 100) / 10,
    workDirRemoved: !fs.existsSync(wb),
  };
  return out;
}

// ------------------------------------------------------------------------------------------------------------------- report
const LETTER = (c) => (!c ? '-' : c.status === 'exact' ? (c.exactBy.length === 2 ? 'C' : c.exactBy[0] === 'native' ? 'N' : 'P') : c.status === 'approximate' ? 'A' : c.status === 'unsupported' ? 'U' : 'E');
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '-');
function countTable(title, obj, keyName) {
  const rows = Object.entries(obj);
  const lines = ['| ' + keyName + ' | cells | exact | (chart) | (native) | approximate | unsupported | error |', '|---|---|---|---|---|---|---|---|'];
  for (const [k, v] of rows) lines.push('| ' + k + ' | ' + v.cells + ' | ' + v.exact + ' | ' + v.precomputed + ' | ' + v.native + ' | ' + v.approximate + ' | ' + v.unsupported + ' | ' + v.error + ' |');
  return '### ' + title + '\n\n' + lines.join('\n') + '\n';
}
function renderMarkdown(rep) {
  const s = rep.summary, cells = rep.cells, byId = new Map(cells.map((c) => [c.id, c])), out = [];
  out.push('# Solver coverage of recorded decisions - EightMax Test Workbench 0.37.0 Milestone 6.4', '');
  out.push('Generated by `' + TOOL + '` (OFFLINE replay only; nothing is sent to a table). Solver: EightMax 5.35, build `' + rep.solver.build + '`' + (rep.native && rep.native.identity && rep.native.identity.sha256 ? ', program SHA-256 `' + rep.native.identity.sha256 + '` (' + rep.native.identity.kind + ')' : '') + '.');
  out.push('Machine for the native runs: ' + rep.machine.cpuModel + ', ' + rep.machine.cpus + ' logical CPUs, ' + rep.machine.ramGiB + ' GiB RAM, ' + rep.machine.platform + ', Node ' + rep.machine.node + '.', '');
  out.push('No percentage of GTO is stated. Every result keeps `gtoClaim:false`, `accuracyVerified:false`. A chart is never shown for a situation that is not exactly in the chart: approximate cells list only the mapping an explicit `allowApproximation:true` would need.', '');
  out.push('## 1. Method', '');
  out.push('- The matrix (' + s.cells + ' cells, ' + s.skipped + ' combinations skipped as impossible) is played on the real simulator table with `tools/record-hands-0370m64.cjs --scenario` (seed from the cell id; same input, same records). Chips: SB 50, BB 100; tournaments use the individual ante 10 (0.1 BB per dealt seat) unless the cell says BB ante; cash has no ante. Open and re-raise sizes follow the chart sizes (tournament 5.18 sizes per depth, cash 2.5 / 3x / 4x / 2.3x) so that a chart CAN match; off-chart sizes are tested on purpose in part C.');
  out.push('- Each cell: reconstruct (`decisionPoint`, all 8 cross-check fields) and replay the whole hand; translate (`src/solver-translate-535.js`, chip EV; ICM cells: ICM payoff); chart lookup (`analysis/chart-source.cjs`, exact only); classify:');
  out.push('  **exact** = an exact precomputed chart match (P) or a native calculation of the exact recorded line is possible (N) or both (C); **approximate** (A) = only the explicit opt-in approximation could answer (mapping listed); **unsupported** (U) = refusal codes and reasons listed.');
  out.push('- Matrix fingerprint `' + s.fingerprint + '` (the test `tests/solver-coverage-0370m64.test.cjs` recomputes it); record keys SHA-256 `' + s.recordKeysSha256 + '`. Offline evaluation time ' + (rep.offlineMs / 1000).toFixed(1) + ' s.', '');
  out.push('## 2. Totals', '');
  const t = s.totals;
  out.push('| cells | exact | exact by chart | exact by native | both | chart only | native only | approximate | unsupported | error | reconstruct + cross-check ok | replay ok |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
  out.push('| ' + [s.cells, t.exact + ' (' + pct(t.exact, s.cells) + ')', t.exactPrecomputed, t.exactNative, t.exactBoth, t.exactPrecomputedOnly, t.exactNativeOnly, t.approximate, t.unsupported, t.error, t.crossCheckOk, t.replayOk].join(' | ') + ' |', '');
  out.push(countTable('By format', s.byFormat, 'format'), countTable('By street', s.byStreet, 'street'), countTable('By pot type (classify tag)', s.byPotType, 'pot type'), countTable('By players live at the decision', s.byLive, 'live'), countTable('By stack (BB)', s.byStack, 'stack'), countTable('By feature', s.byFeature, 'feature'));
  out.push('Tags covered by the matrix (`classify`): ' + s.tagsCovered.map((x) => '`' + x + '`').join(' ') + '.', '');
  // A grid
  out.push('## 3. Preflop grid (part A): format x stack x hero position', '', 'Entry = first-in / facing the previous position\'s open (UTG: facing a 3-bet; BB first-in = SB limps, BB option). Then for the BB: facing a CO open, and facing a CO open plus a BTN call (multiway). P = exact chart, N = exact native, C = both, A = approximate only, U = unsupported, - = not applicable.', '');
  for (const f of FORMATS) {
    const P = POSITIONS[f.n];
    out.push('### ' + f.id, '', '| position | ' + STACKS.map((x) => x + ' BB').join(' | ') + ' |', '|---|' + STACKS.map(() => '---').join('|') + '|');
    for (const pos of P) out.push('| ' + pos + ' | ' + STACKS.map((S) => LETTER(byId.get(['A', f.short, S + 'bb', pos, 'first-in'].join(':'))) + '/' + LETTER(byId.get(['A', f.short, S + 'bb', pos, 'facing-open'].join(':')))).join(' | ') + ' |');
    out.push('| BB vs CO open / + BTN call | ' + STACKS.map((S) => LETTER(byId.get(['A', f.short, S + 'bb', 'BB', 'facing-co-open'].join(':'))) + '/' + LETTER(byId.get(['A', f.short, S + 'bb', 'BB', 'facing-co-open-btn-call'].join(':')))).join(' | ') + ' |', '');
  }
  // B grid
  out.push('## 4. Postflop grid (part B): format x street x pot type', '', 'Entry = hero first to act / hero facing a half-pot bet, at 25 BB and 100 BB (25 BB entries first). Hero: BB (single-raised, multiway), CO (3-bet, 4-bet), SB (limped). N here means the translator expresses the exact recorded line for the engine; whether a small training budget reaches the hero hand at that node is measured in section 8 (by street).', '');
  out.push('| format | street | ' + POSTFLOP_POTS.join(' | ') + ' |', '|---|---|' + POSTFLOP_POTS.map(() => '---').join('|') + '|');
  for (const f of FORMATS) for (const street of STREETS.slice(1)) out.push('| ' + f.short + ' | ' + street + ' | ' + POSTFLOP_POTS.map((pt) => [25, 100].map((S) => LETTER(byId.get(['B', f.short, S + 'bb', street, pt, 'first'].join(':'))) + '/' + LETTER(byId.get(['B', f.short, S + 'bb', street, pt, 'facing-bet'].join(':')))).join(' ; ')).join(' | ') + ' |');
  out.push('');
  // C list
  out.push('## 5. Special situations (part C)', '', '| cell | tags | class | native translation | chart |', '|---|---|---|---|---|');
  for (const c of cells.filter((x) => x.part === 'C')) out.push('| `' + c.id + '` | ' + (c.tags || []).filter((x) => !/^(tournament|cash)$/.test(x)).join(' ') + ' | ' + LETTER(c) + ' ' + c.status + ' | ' + (c.native ? (c.native.ok ? 'ok (n ' + c.native.n + ', protocol ' + c.native.protocol + ', ' + c.native.payoff + ')' : '`' + c.native.code + '`') : '') + ' | ' + (c.chart ? (c.chart.ok ? '`' + c.chart.chartId + '`' : '`' + c.chart.code + '`') : '') + ' |');
  out.push('');
  out.push('## 6. Unsupported situations with reasons', '');
  if (!s.unsupported.length) out.push('None.');
  for (const u of s.unsupported) {
    out.push('- **' + u.cells + ' cell(s)**, native `' + u.nativeCode + '`: ' + u.nativeReason, '  - chart `' + u.chartCode + '`: ' + (u.chartReasons || []).slice(0, 3).join(' / '), '  - approximation: ' + u.approximation, '  - e.g. ' + u.examples.map((x) => '`' + x + '`').join(', '));
  }
  out.push('', '## 7. Approximate only (explicit opt-in mapping that would be needed)', '');
  if (!s.approximate.length) out.push('None.');
  for (const a of s.approximate) {
    out.push('- **' + a.cells + ' cell(s)**, native `' + a.nativeCode + '`: ' + a.nativeReason);
    for (const e of a.examples.slice(0, 2)) out.push('  - `' + e.id + '` -> `' + e.chartId + '`: ' + e.mapping.map((m) => m.what + ' ' + (m.position ? m.position + ' ' : '') + m.from + ' -> ' + m.to).concat(e.payoffNote ? ['payoff: ' + e.payoffNote + ' (the chip chart matches the line exactly; only the payoff differs)'] : []).join('; '));
  }
  out.push('', 'The approximation rule (analysis/chart-source.cjs): ' + (cells.find((c) => c.approximation) ? cells.find((c) => c.approximation).approximation.rule : '-'), '');
  // native
  const N = rep.native;
  out.push('## 8. Native calculations of a representative subset', '');
  if (!N) out.push('Not run (no `--native`).');
  else {
    out.push('Settings: source native, default menus, ' + N.settings.deals.toLocaleString('en-US') + ' deals (retried once at ' + N.settings.maxDeals.toLocaleString('en-US') + ' when the hero hand had no stored strategy row or only the untrained uniform starting strategy), EV ' + N.settings.evSamples + ' samples seed ' + N.settings.evSeed + ', threads requested ' + N.settings.threads + ', memory ' + N.settings.memMiB + ' MiB, states deleted after each run (no cache).');
    out.push('Solver identity: ' + (N.identity ? (N.identity.ok ? 'verified, build `' + N.identity.build + '`, SHA-256 `' + N.identity.sha256 + '` (' + N.identity.kind + ')' : 'NOT available (' + N.identity.code + ')') : '-') + '.', '');
    const T2 = N.totals;
    out.push('| selected | ran | exact result | error result | with a recommendation | decision validator ok | illegal recommendations | rejected by the validator inside the analyzer | no strategy row (budget) | untrained uniform row (budget) | mwcli CPU s | wall s |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
    out.push('| ' + [T2.selected, T2.ran, T2.exact, T2.error, T2.withRecommendation, T2.validatorOk + ' / ' + T2.ran, T2.illegalRecommendations, T2.rejectedByValidation, T2.noStrategyRow, T2.notTrained === undefined ? '-' : T2.notTrained, T2.childCpuSeconds, T2.wallSeconds].join(' | ') + ' |', '');
    out.push('Error results by first code: ' + (Object.entries(T2.errorsByCode).map(([k, v]) => '`' + k + '` ' + v).join(', ') || 'none') + '. An error result recommends nothing (no actions).', '');
    { const nr = N.cells.filter((x) => x.ran && x.errors[0] === 'no-strategy-row'); if (nr.length) { const alloc = nr.filter((x) => x.quality.rowFound === true).length, notVis = nr.filter((x) => x.quality.visited === false).length;
      out.push('`no-strategy-row` means the hero hand has no stored average strategy at the node: in ' + (nr.length - alloc) + ' of ' + nr.length + ' the engine allocated no table row for the hand, in ' + alloc + ' it allocated a row whose average-strategy sums are still zero' + (notVis ? '; in ' + notVis + ' the training never visited the node' : '') + '. Column "hero table row" below shows whether a row was allocated (a row can exist without a strategy).', ''); } }
    const cellById = new Map(rep.cells.map((x) => [x.id, x])), bySt = {};
    for (const r of N.cells.filter((x) => x.ran)) { const st = (cellById.get(r.id) || {}).street || '?', o = bySt[st] || (bySt[st] = { ran: 0, exact: 0, noRow: 0, untrained: 0, other: 0, deals: {} }); o.ran++; if (r.status === 'exact') o.exact++; else if (r.errors[0] === 'no-strategy-row') o.noRow++; else if (r.errors[0] === 'strategy-not-trained') o.untrained++; else o.other++; o.deals[r.deals] = (o.deals[r.deals] || 0) + 1; }
    out.push('By street (an exact translation is not enough: at these budgets the engine must also have trained the hero hand at the decision node):', '', '| street | ran | exact result | no strategy row | untrained uniform row | other error | final deal budget (cells) |', '|---|---|---|---|---|---|---|');
    for (const st of STREETS.filter((x) => bySt[x])) { const o = bySt[st]; out.push('| ' + st + ' | ' + o.ran + ' | ' + o.exact + ' | ' + o.noRow + ' | ' + o.untrained + ' | ' + o.other + ' | ' + Object.entries(o.deals).map(([d, n]) => Number(d).toLocaleString('en-US') + ' (' + n + ')').join(', ') + ' |'); }
    out.push('');
    out.push('| cell | deals | result | first error | hero table row | EV | threads req/used | train / node / EV ms | validator | actions (engine average strategy of the hero hand) |', '|---|---|---|---|---|---|---|---|---|---|');
    for (const c of N.cells) {
      if (!c.ran) { out.push('| `' + c.id + '` | - | not run | ' + c.reason + ' | | | | | | |'); continue; }
      const tm = c.timing, rs = c.resources || {};
      out.push('| `' + c.id + '` | ' + c.deals + ' | ' + c.status + ' | ' + (c.errors[0] ? '`' + c.errors[0] + '`' : '') + ' | ' + (c.quality.rowFound === null ? '-' : c.quality.rowFound ? 'yes' : 'no') + ' | ' + (c.quality.evStatus || '-') + (c.quality.influence ? ' (' + c.quality.influence + ')' : '') + ' | ' + rs.threadsRequested + '/' + (rs.threadsUsed === null || rs.threadsUsed === undefined ? '-' : rs.threadsUsed) + ' | ' + [tm.trainMs, tm.nodeMs, tm.evMs].map((x) => (x === null || x === undefined ? '-' : Math.round(x))).join(' / ') + ' | ' + (c.validatorOk ? 'ok' : 'FAIL ' + c.validatorProblems.join(',')) + ' | ' + c.actions.map((a) => a.id + ' ' + (typeof a.frequency === 'number' ? a.frequency.toFixed(3) : '-')).join(', ') + ' |');
    }
    out.push('', 'These budgets are small on purpose (coverage, not convergence): the frequencies are reproducible engine outputs at that budget, not accurate strategies. Influence `substantial` means the EV sampling leaned on fallback strategies. Action ids are the result format\'s ids (amounts in chips, BB = 100): `raise:N` where there is no bet to face is a bet to N (the Solver Analysis section shows it as Bet).');
  }
  out.push('', '## 9. Skipped combinations', '', s.skipped ? rep.skipped.map((x) => '`' + x.id + '` (' + x.reason + ')').join(', ') : 'None.', '');
  if (s.problems.length) { out.push('## 10. PROBLEMS', ''); for (const p of s.problems) out.push('- `' + p.id + '`: ' + JSON.stringify(p)); out.push(''); }
  return out.join('\n') + '\n';
}

function machine() {
  let cpuModel = null;
  try { const m = /model name\s*:\s*(.+)/.exec(fs.readFileSync('/proc/cpuinfo', 'utf8')); cpuModel = m ? m[1].trim() : null; } catch (e) { cpuModel = null; }
  return { cpuModel: cpuModel || (os.cpus()[0] && os.cpus()[0].model) || 'unknown', cpus: os.cpus().length, ramGiB: Math.round(os.totalmem() / 1073741824 * 10) / 10, platform: process.platform + ' ' + os.release(), node: process.version };
}

/** The report as JSON: indented, except that every cell (and every native result) sits on one line, which keeps the file small and diffable. */
function reportJson(rep) {
  const ind = (v, pad) => JSON.stringify(v, null, 1).split('\n').join('\n' + pad);
  const lines = (arr, pad) => (arr.length ? '[\n' + arr.map((x) => pad + ' ' + JSON.stringify(x)).join(',\n') + '\n' + pad + ']' : '[]');
  const top = Object.keys(rep).map((k) => {
    let v;
    if (k === 'cells') v = lines(rep.cells, ' ');
    else if (k === 'native' && rep.native) v = '{\n' + Object.keys(rep.native).map((nk) => '  ' + JSON.stringify(nk) + ': ' + (nk === 'cells' ? lines(rep.native.cells, '  ') : ind(rep.native[nk], '  '))).join(',\n') + '\n }';
    else v = ind(rep[k], ' ');
    return ' ' + JSON.stringify(k) + ': ' + v;
  });
  return '{\n' + top.join(',\n') + '\n}\n';
}

// ------------------------------------------------------------------------------------------------------------------- CLI
function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x.startsWith('--')) { const k = x.slice(2); if (['json', 'native', 'quiet'].includes(k)) a[k] = true; else { if (i + 1 >= argv.length) throw Object.assign(new Error('--' + k + ' needs a value'), { exitCode: 2 }); a[k] = argv[++i]; } } else a._.push(x);
  }
  return a;
}
async function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  let a; try { a = parseArgs(argv || []); } catch (e) { err(e.message + '\n'); return 2; }
  // the Milestone 6.4 test runner (tools/m64-0370-tests.cjs, option U) calls this tool as `--out D`: run --native with the reports in D
  const runner = a._[0] === undefined && a.out !== undefined;
  if (runner) { a.native = true; if (!a['report-dir']) a['report-dir'] = a.out; }
  const verb = runner ? 'run' : a._[0];
  if (!['matrix', 'run'].includes(verb)) { err('usage: node ' + TOOL + ' matrix [--json] | run [--native] [--deals N] [--max-deals N] [--ev-samples N] [--threads N] [--mem-mib N] [--cpu-budget-s S] [--only IDS] [--report-dir D] [--examples-dir D] | --out D (= run --native --report-dir D)\n'); return 2; }
  const num = (k, d) => { if (a[k] === undefined) return d; const v = Number(a[k]); if (!Number.isSafeInteger(v) || v <= 0) throw Object.assign(new Error('--' + k + ' needs a whole number'), { exitCode: 2 }); return v; };
  let deals, maxDeals, evSamples, threads, memMiB, cpuBudgetS;
  try { deals = num('deals', 20000); maxDeals = num('max-deals', 100000); evSamples = num('ev-samples', 2000); threads = num('threads', 2); memMiB = num('mem-mib', 1024); cpuBudgetS = num('cpu-budget-s', 2100); } catch (e) { err(e.message + '\n'); return 2; }
  if (threads > 2 || memMiB > 2048) { err('this machine: --threads <= 2 and --mem-mib <= 2048\n'); return 2; }
  const matrix = buildMatrix(), ev = evaluateMatrix(matrix), summary = summarise(ev);
  if (verb === 'matrix') {
    if (a.json) out(JSON.stringify({ summary, cells: ev.cells }, null, 1) + '\n');
    else out('cells ' + summary.cells + ' (skipped ' + summary.skipped + '): exact ' + summary.totals.exact + ' (chart ' + summary.totals.exactPrecomputed + ', native ' + summary.totals.exactNative + '), approximate ' + summary.totals.approximate + ', unsupported ' + summary.totals.unsupported + ', error ' + summary.totals.error + '; cross-check ok ' + summary.totals.crossCheckOk + ', replay ok ' + summary.totals.replayOk + '; ' + ev.ms + ' ms; fingerprint ' + summary.fingerprint + '\n');
    return summary.problems.length ? 1 : 0;
  }
  const byId = new Map(matrix.cells.map((c) => [c.id, c]));
  let native = null;
  if (a.native) {
    const ids = a.only ? String(a.only).split(',') : nativeSubset(matrix.cells);
    native = await runNative(byId, ids, { deals, maxDeals, evSamples, threads, memMiB, cpuBudgetS, log: a.quiet ? null : (t) => err(t + '\n') });
  }
  const rep = { format: REPORT_FORMAT, version: REPORT_VERSION, createdBy: { workbench: '0.37.0-m6.4', tool: TOOL }, offlineOnly: true, gtoClaim: false, accuracyVerified: false,
    solver: { name: 'EightMax', version: '5.35', build: T.BUILD || '2e68f567199245a4' }, machine: machine(), offlineMs: ev.ms,
    dimensions: { formats: FORMATS.map((f) => f.id), stacksBB: STACKS, positions: POSITIONS, streets: STREETS, potTypes: POT_TYPES, features: ['bb-ante', 'straddle', 'rake', 'icm', 'all-in', 'off-chart-size', 'open-limp', 'unequal-stacks'] },
    summary, skipped: ev.skipped, native, cells: ev.cells };
  const reportDir = path.resolve(a['report-dir'] || path.join(ROOT, 'reports', '0.37.0-m64'));
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'coverage.json'), reportJson(rep));
  fs.writeFileSync(path.join(reportDir, 'coverage.md'), renderMarkdown(rep));
  if (a['examples-dir']) {
    const ex = path.resolve(a['examples-dir']); fs.mkdirSync(ex, { recursive: true });
    fs.writeFileSync(path.join(ex, 'coverage-summary.json'), JSON.stringify({ format: REPORT_FORMAT + '-summary', version: 1, tool: TOOL, cells: summary.cells, skipped: summary.skipped, fingerprint: summary.fingerprint, recordKeysSha256: summary.recordKeysSha256, totals: summary.totals,
      byFormat: summary.byFormat, byStreet: summary.byStreet, nativeSubset: nativeSubset(matrix.cells), native: native ? native.totals : null, solverBuild: rep.solver.build }, null, 1) + '\n');
  }
  out('coverage: ' + summary.cells + ' cells, exact ' + summary.totals.exact + ', approximate ' + summary.totals.approximate + ', unsupported ' + summary.totals.unsupported + ', error ' + summary.totals.error + (native ? '; native ran ' + native.totals.ran + ', illegal recommendations ' + native.totals.illegalRecommendations + ', mwcli CPU ' + native.totals.childCpuSeconds + ' s' : '') + '\n');
  const code = summary.problems.length || (native && native.totals.illegalRecommendations) || (native && native.totals.notRun === native.totals.selected && native.totals.selected > 0) ? 1 : 0;
  if (runner) out('RESULT: ' + (code ? 'FAIL' : 'PASS') + ' expanded validation - ' + summary.cells + ' cells (exact ' + summary.totals.exact + ', approximate ' + summary.totals.approximate + ', unsupported ' + summary.totals.unsupported + ', error ' + summary.totals.error + ', problems ' + summary.problems.length + ')' + (native ? '; native ' + native.totals.ran + ' of ' + native.totals.selected + ' ran, illegal recommendations ' + native.totals.illegalRecommendations + ', decision validator ok ' + native.totals.validatorOk : '') + '; reports in ' + reportDir + '\n');
  return code;
}

module.exports = Object.freeze({ TOOL, FORMATS, STACKS, POSITIONS, STREETS, POT_TYPES, POSTFLOP_POTS, buildMatrix, evaluateCell, evaluateMatrix, summarise, fingerprint, nativeSubset, runNative, renderMarkdown, reportJson, childCpuSeconds, machine, main, seedOf });

if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
