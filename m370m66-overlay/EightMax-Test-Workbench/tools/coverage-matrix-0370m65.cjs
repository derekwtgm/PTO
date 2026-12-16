#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package C, design sections 3, 4 and 7.2): the COMPLETE STATIC COVERAGE MATRIX of recorded
 * decisions. OFFLINE replay only; nothing is trained here and nothing is sent to a table.
 *
 * Every cell is a hand played on the real simulator table (tools/record-hands-0370m64.cjs runScenario: the unmodified simulator, seeds from
 * the cell id, same input -> same record), reconstructed (src/hand-replay.js decisionPoint, every cross-check true, the whole hand replays)
 * and classified WITHOUT TRAINING (static support) from
 *   - the 6.5 translator src/solver-translate-536.js (routes preflop-mccfr / mw-mccfr-postflop / hu-dcfr and its refusal codes); a postflop
 *     cell is translated at its own street with explicit uniform ranges (the static question is whether the line CAN be expressed; the
 *     ranges of a real analysis come from the linked stages), and the whole linked chain is checked: stage 0 (the preflop study of the
 *     last preflop decision, src/solver-translate-535.js) and every intermediate street (translate536 at the first decision of the next
 *     street);
 *   - the capabilities of the engine used (mwcli --capabilities of a 5.36 program, a recorded capabilities file, or the built-in 5.35
 *     legacy profile of analysis/engine-manager.cjs): huSolver, postflopRoot, weightedRanges, maxSeats, protocols.spec, icmMaxPlayers and
 *     cash.straddleBB are applied on top of the translator;
 *   - analysis/chart-source.cjs (exact precomputed charts, and the opt-in chart approximation).
 * Classes (reported SEPARATELY; a cell has exactly one):
 *   exact        the engine can solve the EXACT recorded line by a supported route (static support; the trained strategy itself is an
 *                approximation of the solved model and is classified by the quality checks after training - design 0.3 item 2)
 *   precomputed  not exact natively, but an exact precomputed chart matches the line
 *   approximate  only an explicit, labelled opt-in can answer: the MCCFR route for a heads-up postflop spot when the engine lacks the DCFR
 *                solver (linked analyzer huFallback 'mw-mccfr'), or the chart approximation (allowApproximation, mapping listed)
 *   unsupported  none of these; the refusal codes, reasons and code locations are listed
 * These are SUPPORT classes of the line, not the result classes of design 0.3 item 2 (fix pass C-R6): 'exact' here means "the exact
 * recorded line can be solved natively" (an MCCFR or DCFR training follows), never "closed form / exact best response". Each cell also
 * carries defaultPathClass, the result class the DEFAULT Workbench path would give it (DEFAULT_PATH_CLASSES):
 *   precomputed  a preflop decision with an exact chart: the analyzer's default source 'auto' answers with the chart
 *   trained      a native training follows; the result is 'approximate' or 'insufficiently-trained' after the quality checks (not static)
 *   unsupported  refused by default (the 'approximate' support class needs an explicit opt-in, which the default path does not give)
 * Flags per cell: exactBy (native / precomputed), the 6.4 static class (src/solver-translate-535.js, preflop root for every street, as
 * tools/solver-coverage-0370m64.cjs classified it), the class with a heads-up DCFR engine (translator only: whether the hu-dcfr route
 * would translate if capabilities.huSolver were present; the S2 verbs are NOT available, so this is labelled 'static, engine verb not
 * available'), and the line under the WIDE menu (more sizes than the 6.4 menus, WIDE_MENUS below).
 *
 *   node tools/coverage-matrix-0370m65.cjs [--capabilities FILE | --legacy-535 | --engine] [--dims a,b,...] [--json OUT.json] [--md OUT.md]
 *        [--fingerprint] [--quiet]
 *   --engine asks the engine manager for the current engine (env EIGHTMAX_M65_MWCLI / EIGHTMAX_M65_MWCLI_SHA256 on Linux) and runs only
 *   its --build-id / --capabilities checks (through analysis/mwcli-bridge.cjs). Default: --capabilities
 *   tests/fixtures/m65/coverage/capabilities-5.36-ef359583d4288fdc.json (recorded from the 5.36 Linux build ef359583d4288fdc).
 * Exit codes: 0 ok; 1 a cell failed to reconstruct / replay / cross-check or a simulator default is wrong; 2 usage error.
 * Exports: TOOL, DIMENSIONS, WIDE_MENUS, CODE_LOCATIONS, buildMatrix, evaluateCell, evaluateMatrix, summarise, fingerprint, featuresOf,
 *          checkDefaults, renderMarkdown, reportJson, main.
 * This tool starts no process itself (only --engine, through the engine manager and the bridge). */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..');
const RHT = require('./record-hands-0370m64.cjs'), C64 = require('./solver-coverage-0370m64.cjs');
const HR = require('../src/hand-replay.js'), T5 = require('../src/solver-translate-535.js'), T6 = require('../src/solver-translate-536.js');
const CS = require('../analysis/chart-source.cjs');

const TOOL = 'tools/coverage-matrix-0370m65.cjs';
const REPORT_FORMAT = 'eightmax-workbench-coverage-matrix', REPORT_VERSION = 1;
const DEFAULT_CAPS = 'tests/fixtures/m65/coverage/capabilities-5.36-ef359583d4288fdc.json';
const FORMATS = C64.FORMATS, POSITIONS = C64.POSITIONS, STREETS = C64.STREETS;
const BB = 100;
const STACKS_64 = C64.STACKS, STACKS_NEW = Object.freeze([12, 35, 60, 150, 200]);
const STACKS_ALL = Object.freeze(STACKS_64.concat(STACKS_NEW).sort((a, b) => a - b));
const DIMENSIONS = Object.freeze(['m64', 'stack', 'bb-defence', 'pot-type', 'postflop-pot', 'live', 'sizes', 'bb-ante', 'side-pot', 'icm', 'straddle', 'rake', 'all-in']);
const CLASSES = Object.freeze(['exact', 'precomputed', 'approximate', 'unsupported']);
const DEFAULT_PATH_CLASSES = Object.freeze(['precomputed', 'trained', 'unsupported', 'error']);
/** C-R6: the result class the default Workbench path (analyzer source 'auto', no opt-in) gives a cell of this support class. */
function defaultPathClass(c) {
  if (c.status === 'error') return 'error';
  if (c.street === 'preflop' && c.chart && c.chart.ok) return 'precomputed';
  if (c.status === 'exact') return 'trained';
  if (c.status === 'precomputed') return 'precomputed';
  return 'unsupported';
}
// More sizes than the 6.4 default menus (src/solver-translate-535.js DEFAULTS.menus: preflop opens [2.2 bb, all-in], re-raises [3x, all-in],
// cap 4; postflop bets [33, 66, 100 % pot, all-in], raises [3x, all-in], cap 2). The recorded size is still added by the 535 rule.
const WIDE_MENUS = Object.freeze({
  preflop: { cap: 5, bets: [[4, 2], [4, 2.5], [4, 3], [0, 0]], raises: [[3, 2.5], [3, 3.5], [0, 0]] },
  flop: { cap: 3, bets: [[2, 0.25], [2, 0.5], [2, 0.75], [0, 0]], raises: [[3, 2.5], [3, 4], [0, 0]] },
  turn: { cap: 3, bets: [[2, 0.33], [2, 0.75], [2, 1.25], [0, 0]], raises: [[3, 2.5], [0, 0]] },
  river: { cap: 3, bets: [[2, 0.33], [2, 0.75], [2, 1.5], [0, 0]], raises: [[3, 2.5], [0, 0]] },
});
const RAKES = Object.freeze({
  'std-5pct-cap3': { percent: 5, cap: 300, noFlopNoDrop: true }, 'uncapped-5pct': { percent: 5, cap: 0, noFlopNoDrop: true }, '4pct-cap2': { percent: 4, cap: 200, noFlopNoDrop: true },
  '3pct-cap1': { percent: 3, cap: 100, noFlopNoDrop: true }, '10pct-cap4': { percent: 10, cap: 400, noFlopNoDrop: true }, 'flop-drop-5pct-cap3': { percent: 5, cap: 300, noFlopNoDrop: false },
});

const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const r2 = (x) => Math.round(x * 100) / 100;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const seedOf = (id) => (parseInt(sha256('m65-coverage:' + id).slice(0, 8), 16) % 900000) + 1000;
const short = (s, n) => { const t = String(s === undefined || s === null ? '' : s); return t.length > (n || 240) ? t.slice(0, (n || 240) - 3) + '...' : t; };

// ------------------------------------------------------------------------------------------------------------------- code locations
/** file:line of the first source line holding `needle` (computed from the tree, so the report follows the code). */
function locate(file, needle) {
  try { const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n'); const i = lines.findIndex((l) => l.includes(needle)); return i >= 0 ? file + ':' + (i + 1) : file; } catch (e) { return file; }
}
const CODE_LOCATIONS = Object.freeze({
  'unsupported-players': () => locate('src/solver-translate-536.js', "refuse('unsupported-players', n + ' live seats at the start of the '"),
  'engine-feature-missing': () => locate('src/solver-translate-536.js', "refuse('engine-feature-missing', 'The engine has no heads-up DCFR solver"),
  'unsupported-payoff': () => locate('src/solver-translate-535.js', "refuse('unsupported-payoff', 'ICM over '") + ' (ICM > 16 players); ' + locate('src/solver-translate-536.js', "refuse('unsupported-payoff', 'A postflop root uses chip EV") + ' (postflop roots: chip EV only)',
  'unsupported-cash-feature': () => locate('src/solver-translate-535.js', "refuse('unsupported-cash-feature', 'The engine supports only a 2 bb straddle") + ' (straddle); ' + locate('src/solver-translate-535.js', "refuse('unsupported-cash-feature', 'The engine rakes no pot that ends before the flop") + ' (rake without no-flop-no-drop)',
  'unsupported-size': () => locate('src/solver-translate-535.js', "refuse('unsupported-size', 'The ' + nd.size.street"),
  'unsupported-ante-side-pot': () => locate('src/solver-translate-535.js', "refuse('unsupported-ante-side-pot'") + '; ' + locate('src/solver-translate-536.js', "refuse('unsupported-ante-side-pot'"),
  'engine-rules-mismatch': () => locate('src/solver-translate-535.js', "refuse('engine-rules-mismatch'"),
  'no-decision': () => locate('src/solver-translate-536.js', "refuse('no-decision'"),
  'simulator-straddle-range': () => locate('src/game-format.js', "'The straddle must be a whole number of chips from 2 to '"),
  'simulator-rake-range': () => locate('src/game-format.js', "'Rake percent must be 0 to '"),
  'recorder-cash-only': () => locate('tools/record-hands-0370m64.cjs', "A straddle is a cash-game setting"),
  'recorder-rake-fields': () => locate('tools/record-hands-0370m64.cjs', "rake is {percent, cap, noFlopNoDrop}"),
});

// ------------------------------------------------------------------------------------------------------------------- engine features
/** The capability facts the static classification uses, from a capabilities object (5.36 --capabilities or the 5.35 legacy profile). */
function featuresOf(caps) {
  const c = isObj(caps) ? caps : {}, f = isObj(c.features) ? c.features : {};
  const hu = isObj(c.huSolver) && Array.isArray(c.huSolver.verbs) && c.huSolver.verbs.includes('--hu-solve');
  return {
    source: c.profileSource ? 'legacy profile (' + c.version + ', build ' + c.build + ')' : '--capabilities (' + (c.version || '?') + ', build ' + (c.build || '?') + ')',
    version: c.version || null, build: c.build || null, apiVersion: c.apiVersion === undefined ? null : c.apiVersion,
    huSolver: hu, postflopRoot: f.postflopRoot === true, weightedRanges: f.weightedRanges === true, maxSeats: Number.isInteger(f.maxSeats) ? f.maxSeats : 8,
    specProtocols: isObj(c.protocols) && Array.isArray(c.protocols.spec) ? c.protocols.spec.slice() : [],
    icmMaxPlayers: Number.isInteger(f.icmMaxPlayers) ? f.icmMaxPlayers : (f.icm === true ? 16 : null),
    straddleBB: isObj(f.cash) && Array.isArray(f.cash.straddleBB) ? f.cash.straddleBB.slice() : (c.version === '5.35' ? [2] : []),
    reservedTables: f.reservedTables === true, rangesVerb: f.rangesVerb === true,
    limits: isObj(c.limits) ? Object.assign({}, c.limits) : {},
  };
}
function loadCaps(o) {
  if (o.legacy535) { const EM = require('../analysis/engine-manager.cjs'); return { caps: JSON.parse(JSON.stringify(EM.LEGACY_PROFILES['2e68f567199245a4'])), from: 'analysis/engine-manager.cjs LEGACY_PROFILES 2e68f567199245a4' }; }
  const f = o.capabilities || DEFAULT_CAPS, abs = path.isAbsolute(f) ? f : path.join(ROOT, f);
  const caps = JSON.parse(fs.readFileSync(abs, 'utf8').trim().split('\n')[0]);
  if (caps.format !== 'eightmax-solver-capabilities') throw new Error(f + ' is not an eightmax-solver-capabilities document');
  return { caps, from: path.isAbsolute(f) ? f : f };
}

// ------------------------------------------------------------------------------------------------------------------- line builders
const sizesOf = (f, S) => { const s = f.cash ? CS.sizesCash() : CS.sizes518(S); return { open: s.open, sbOpen: s.sbOpen, iso: s.iso, threeBet: r2(s.open * s.m3ip), fourBet: r2(r2(s.open * s.m3ip) * s.m4), m3: s.m3ip, m4: s.m4 }; };
const capOf = (f, S, anteType) => S - (f.cash || anteType === 'none' || anteType === 'big-blind' ? 0 : 0.1);
const step = (pos, type, extra) => Object.assign({ pos, type }, extra || {});
const raiseTo = (pos, toBB, cap, extra) => Object.assign(toBB >= cap - 1e-9 ? { pos, type: 'allin' } : { pos, type: 'raise', toBB: r2(toBB) }, extra || {});
const after = (P, pos) => P.slice(P.indexOf(pos) + 1);
const between = (P, a, b) => P.slice(P.indexOf(a) + 1, P.indexOf(b));
const folds = (list) => list.map((pos) => step(pos, 'fold'));
const base = (f, S, extra) => Object.assign({ format: f.id, stackBB: S, seed: 0, button: 0, fillFolds: true, then: 'passive' }, f.cash ? { anteType: 'none' } : {}, extra || {});
/** postflop order of live positions: SB, BB, then UTG .. BTN */
const postOrder = (P, live) => { const order = ['SB', 'BB'].concat(P.filter((p) => p !== 'SB' && p !== 'BB')); return order.filter((p) => live.includes(p)); };

/** Preflop: opener open, the given callers call (in order), everyone else after the opener folds; hero = the last caller (decision). */
function openCalls(f, S, opener, callers, o) {
  const P = POSITIONS[f.n], z = sizesOf(f, S), cap = capOf(f, S, o && o.anteType), open = (o && o.openBB) || (opener === 'SB' ? z.sbOpen : z.open);
  const line = [raiseTo(opener, open, cap)];
  for (const pos of after(P, opener)) line.push(step(pos, callers.includes(pos) ? 'call' : 'fold'));
  return { line, open, cap };
}

function pendingOf(script) { const r = RHT.runScenario(Object.assign({}, script, { then: 'stop' })); return HR.decisionPoint(r.record, r.record.actions.length); }

/** A postflop script from a preflop line and the live positions: checks through earlier streets, then the decision on `street`:
 *  first (hero checks), facing-bet (hero checks, the next live seat bets frac x pot, the others call, hero calls), facing-jam,
 *  facing-raise (hero bets frac, the next live raises mult x, the others fold, hero calls). Hero = the first live seat postflop. */
function postflop(f, S, pre, live, street, decision, o) {
  const opt = o || {}, P = POSITIONS[f.n], order = postOrder(P, live), extra = opt.extra || {};
  const line = pre.slice();
  for (const st of STREETS.slice(1, STREETS.indexOf(street))) order.forEach((pos, i) => line.push(Object.assign(step(pos, 'check'), i === 0 ? { street: st } : {})));
  const hero = order[0], b = base(f, S, extra), frac = opt.frac === undefined ? 0.5 : opt.frac;
  if (decision === 'first') { line.push(step(hero, 'check', { street, decision: true })); return { script: Object.assign(b, { line }), heroPos: hero }; }
  const sizeBet = (who, fr, ln) => {
    const dp = pendingOf(Object.assign({}, b, { line: ln }));
    if (!dp.ok) throw new Error('cannot size the bet: ' + JSON.stringify(dp.problems).slice(0, 200));
    const me = dp.seats.find((s) => s.position === who), want = Math.max(BB, Math.round(dp.pot * fr));
    return want >= me.stack + me.streetBet ? step(who, 'allin') : step(who, 'bet', { to: want });
  };
  if (decision === 'facing-raise') {
    const hb = sizeBet(hero, frac, line.concat([]));
    hb.street = street; line.push(hb);
    const villain = order[1], dp = pendingOf(Object.assign({}, b, { line }));
    const me = dp.seats.find((s) => s.position === villain), to = Math.round((hb.to || 0) * (opt.mult || 3));
    line.push(to >= me.stack + me.streetBet || hb.type === 'allin' ? step(villain, hb.type === 'allin' ? 'call' : 'allin') : step(villain, 'raise', { to }));
    for (const pos of order.slice(2)) line.push(step(pos, 'fold'));
    if (line[line.length - 1 - order.slice(2).length].type === 'call') throw new Error('the hero bet was all-in: no raise to face');
    line.push(step(hero, 'call', { decision: true }));
    return { script: Object.assign(b, { line }), heroPos: hero };
  }
  line.push(step(hero, 'check', { street }));
  const bettor = order[1];
  line.push(decision === 'facing-jam' ? step(bettor, 'allin') : sizeBet(bettor, frac, line));
  for (const pos of order.slice(2)) line.push(step(pos, 'call'));
  line.push(step(hero, 'call', { decision: true }));
  return { script: Object.assign(b, { line }), heroPos: hero };
}

/** Preflop pot-type lines with the opener's later opponents. */
function preflopPot(f, S, potType, o) {
  const opt = o || {}, P = POSITIONS[f.n], z = sizesOf(f, S), cap = capOf(f, S, opt.anteType), opener = opt.opener || 'CO', vs = opt.vs || 'BTN';
  const open = opt.openBB || (opener === 'SB' ? z.sbOpen : z.open), m3 = opt.m3 || z.m3, m4 = opt.m4 || z.m4, m5 = opt.m5 || 2.2;
  const t3 = r2(open * m3), t4 = r2(t3 * m4), t5 = r2(t4 * m5);
  if (opt.postflop && [open, t3, t4, t5].slice(0, { 'single-raised': 1, '3bet': 2, '4bet': 3, '5bet+': 4 }[potType]).some((x) => x >= cap - 1e-9)) throw new Error('a raise of the ' + potType + ' line is all-in: no postflop decision');
  const line = [raiseTo(opener, open, cap)].concat(folds(between(P, opener, vs)));
  if (potType === 'single-raised') return { line: line.concat([step(vs, 'call')]).concat(folds(after(P, vs))), live: [opener, vs], hero: vs };
  line.push(raiseTo(vs, t3, cap)); line.push(...folds(after(P, vs)));
  if (potType === '3bet') return { line: line.concat([step(opener, 'call')]), live: [opener, vs], hero: opener };
  if (t3 >= cap) throw new Error('the 3-bet is all-in');
  line.push(raiseTo(opener, t4, cap));
  if (potType === '4bet') return { line: line.concat([step(vs, 'call')]), live: [opener, vs], hero: vs };
  if (t4 >= cap) throw new Error('the 4-bet is all-in');
  line.push(raiseTo(vs, t5, cap));
  if (potType === '5bet+') return { line: line.concat([step(opener, 'call')]), live: [opener, vs], hero: opener };
  throw new Error('unknown pot type ' + potType);
}

// ------------------------------------------------------------------------------------------------------------------- the matrix
function buildMatrix(opts) {
  const o = opts || {}, want = o.dims ? new Set(o.dims) : null, cells = [], skipped = [];
  const on = (d) => !want || want.has(d);
  const add = (c) => { const s = Object.assign({}, c.script); if (s.seed === 0 || s.seed === undefined) s.seed = seedOf(c.id); s.label = c.id; if (s.stackBB === undefined) delete s.stackBB; cells.push(Object.freeze(Object.assign({ features: [], payoff: 'chip', sizes: null }, c, { script: s }))); };
  const tryAdd = (id, fn) => { try { const c = fn(); if (c) add(Object.assign({ id }, c)); } catch (e) { skipped.push({ id, reason: short(e.message, 200) }); } };
  // m64: the 1034 cells of 6.4 (same ids, scripts and record keys), re-classified with the 6.5 routes
  if (on('m64')) for (const c of C64.buildMatrix().cells) cells.push(Object.freeze(Object.assign({}, c, { dimension: 'm64', script: c.script })));
  for (const f of FORMATS) {
    const P = POSITIONS[f.n];
    // stack: the new depths 12 / 35 / 60 / 150 / 200 bb on the 6.4 preflop grid (first in, facing the previous position's open, BB vs CO, BB vs CO + BTN call)
    if (on('stack')) for (const S of STACKS_NEW) {
      const z = sizesOf(f, S), cap = capOf(f, S);
      for (const pos of P) {
        tryAdd(['D', 'stack', f.short, S + 'bb', pos, 'first-in'].join(':'), () => (pos === 'BB'
          ? { dimension: 'stack', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'limped', situation: 'first-in', script: base(f, S, { line: [step('SB', 'call'), step('BB', 'check', { decision: true })] }) }
          : { dimension: 'stack', format: f.id, stackBB: S, heroPos: pos, street: 'preflop', potType: 'unopened', situation: 'first-in', script: base(f, S, { line: [raiseTo(pos, pos === 'SB' ? z.sbOpen : z.open, cap, { decision: true })] }) }));
        if (pos !== 'UTG') tryAdd(['D', 'stack', f.short, S + 'bb', pos, 'facing-open'].join(':'), () => { const op = P[P.indexOf(pos) - 1], L = openCalls(f, S, op, [pos]); L.line[L.line.findIndex((x) => x.pos === pos)].decision = true; return { dimension: 'stack', format: f.id, stackBB: S, heroPos: pos, street: 'preflop', potType: 'single-raised', situation: 'facing-open', script: base(f, S, { line: L.line.slice(0, L.line.findIndex((x) => x.pos === pos) + 1) }) }; });
      }
      tryAdd(['D', 'stack', f.short, S + 'bb', 'BB', 'facing-co-open'].join(':'), () => ({ dimension: 'stack', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'single-raised', situation: 'facing-open', script: base(f, S, { line: [raiseTo('CO', z.open, cap), step('BTN', 'fold'), step('SB', 'fold'), step('BB', 'call', { decision: true })] }) }));
      tryAdd(['D', 'stack', f.short, S + 'bb', 'BB', 'facing-co-open-btn-call'].join(':'), () => ({ dimension: 'stack', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'multiway', situation: 'facing-open', script: base(f, S, { line: [raiseTo('CO', z.open, cap), step('BTN', 'call'), step('SB', 'fold'), step('BB', 'call', { decision: true })] }) }));
    }
    // bb-defence: the BB facing an open from every position
    if (on('bb-defence')) for (const S of f.cash ? [25, 50, 100, 200] : [10, 25, 40, 60]) for (const op of P.slice(0, -1)) {
      tryAdd(['D', 'bb-defence', f.short, S + 'bb', 'vs-' + op].join(':'), () => { const L = openCalls(f, S, op, ['BB']); L.line[L.line.length - 1].decision = true; return { dimension: 'bb-defence', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'single-raised', situation: 'facing-open-' + op, script: base(f, S, { line: L.line }) }; });
    }
    // pot-type: preflop decisions in every pot type (limped, single-raised, 3-bet, 4-bet, 5-bet+, squeeze), several opener / opponent pairs
    if (on('pot-type')) for (const S of f.cash ? [100, 200] : [25, 40, 100]) {
      const pairs = f.n === 8 ? [['UTG', 'BTN'], ['HJ', 'CO'], ['CO', 'BTN'], ['CO', 'BB'], ['BTN', 'SB'], ['SB', 'BB']] : [['UTG', 'CO'], ['CO', 'BTN'], ['BTN', 'BB'], ['SB', 'BB']];
      for (const [op, vs] of pairs) for (const pt of ['3bet', '4bet', '5bet+']) {
        tryAdd(['D', 'pot-type', f.short, S + 'bb', op + '-vs-' + vs, 'facing-' + pt].join(':'), () => { const L = preflopPot(f, S, pt, { opener: op, vs }); const line = L.line.slice(0, -1).concat([Object.assign({}, L.line[L.line.length - 1], { decision: true })]);
          return { dimension: 'pot-type', format: f.id, stackBB: S, heroPos: L.hero, street: 'preflop', potType: pt, situation: 'facing-' + (pt === '3bet' ? '3bet' : pt === '4bet' ? '4bet' : '5bet'), script: base(f, S, { line }) }; });
      }
      tryAdd(['D', 'pot-type', f.short, S + 'bb', 'limp-to-bb'].join(':'), () => ({ dimension: 'pot-type', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'limped', situation: 'option', script: base(f, S, { line: [step('UTG', 'call')].concat(folds(between(P, 'UTG', 'SB')), [step('SB', 'call'), step('BB', 'check', { decision: true })]) }) }));
      tryAdd(['D', 'pot-type', f.short, S + 'bb', 'iso-vs-limp'].join(':'), () => ({ dimension: 'pot-type', format: f.id, stackBB: S, heroPos: 'BTN', street: 'preflop', potType: 'limped', situation: 'facing-limp', script: base(f, S, { line: [step('UTG', 'call')].concat(folds(between(P, 'UTG', 'BTN')), [step('BTN', 'raise', { toBB: sizesOf(f, S).iso + 1, decision: true })]) }) }));
      tryAdd(['D', 'pot-type', f.short, S + 'bb', 'squeeze'].join(':'), () => { const z = sizesOf(f, S), cap = capOf(f, S); return { dimension: 'pot-type', format: f.id, stackBB: S, heroPos: 'CO', street: 'preflop', potType: '3bet', situation: 'facing-squeeze',
        script: base(f, S, { line: [raiseTo('CO', z.open, cap), step('BTN', 'call'), raiseTo('SB', r2(z.open * 4.5), cap), step('BB', 'fold'), step('CO', 'call', { decision: true })] }) }; });
    }
    // postflop-pot: every street x pot type (limped, single-raised, 3-bet, 4-bet, 5-bet+, squeeze 3-way) x hero first / facing a bet, several depths
    if (on('postflop-pot')) for (const S of f.cash ? [100, 200] : [25, 60, 100]) for (const street of STREETS.slice(1)) for (const pt of ['limped', 'single-raised', '3bet', '4bet', '5bet+', 'squeeze']) for (const decision of ['first', 'facing-bet']) {
      tryAdd(['D', 'postflop-pot', f.short, S + 'bb', street, pt, decision].join(':'), () => {
        let pre, live;
        if (pt === 'limped') { pre = [step('SB', 'call'), step('BB', 'check')]; live = ['SB', 'BB']; }
        else if (pt === 'squeeze') { const z = sizesOf(f, S), cap = capOf(f, S); if (r2(z.open * 4.5) >= cap) throw new Error('the squeeze is all-in'); pre = [raiseTo('CO', z.open, cap), step('BTN', 'call'), raiseTo('SB', r2(z.open * 4.5), cap), step('BB', 'fold'), step('CO', 'call'), step('BTN', 'call')]; live = ['SB', 'CO', 'BTN']; }
        else { const L = preflopPot(f, S, pt, { opener: 'CO', vs: 'BTN', postflop: true }); pre = L.line; live = L.live; }
        const p = postflop(f, S, pre, live, street, decision);
        return { dimension: 'postflop-pot', format: f.id, stackBB: S, heroPos: p.heroPos, street, potType: pt, situation: decision, script: p.script };
      });
    }
    // live: postflop with k = 2 .. n live seats (open + k-1 callers incl. the blinds), and 7-8 live preflop
    if (on('live')) {
      for (const S of f.cash ? [100] : [25, 100]) for (let k = 2; k <= f.n; k++) for (const street of STREETS.slice(1)) for (const decision of ['first', 'facing-bet']) {
        tryAdd(['D', 'live', f.short, S + 'bb', k + '-live', street, decision].join(':'), () => {
          const op = P[f.n - k], callers = P.slice(f.n - k + 1), L = openCalls(f, S, op, callers);
          const p = postflop(f, S, L.line, [op].concat(callers), street, decision);
          return { dimension: 'live', format: f.id, stackBB: S, heroPos: p.heroPos, street, potType: k > 2 ? 'multiway' : 'single-raised', situation: decision, liveExpected: k, script: p.script };
        });
      }
      if (f.n === 8) for (const S of f.cash ? [100] : [25]) {
        tryAdd(['D', 'live', f.short, S + 'bb', '7-live', 'preflop', 'bb-vs-open-5-calls'].join(':'), () => { const L = openCalls(f, S, 'UTG+1', ['MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']); L.line[L.line.length - 1].decision = true; return { dimension: 'live', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'multiway', situation: 'facing-open', liveExpected: 7, script: base(f, S, { line: L.line }) }; });
        tryAdd(['D', 'live', f.short, S + 'bb', '8-live', 'preflop', 'bb-vs-open-6-calls'].join(':'), () => { const L = openCalls(f, S, 'UTG', ['UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']); L.line[L.line.length - 1].decision = true; return { dimension: 'live', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'multiway', situation: 'facing-open', liveExpected: 8, script: base(f, S, { line: L.line }) }; });
        tryAdd(['D', 'live', f.short, S + 'bb', '8-live', 'preflop', 'bb-option-7-limps'].join(':'), () => ({ dimension: 'live', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'limped', situation: 'option', liveExpected: 8, script: base(f, S, { line: P.slice(0, 7).map((pos) => step(pos, 'call')).concat([step('BB', 'check', { decision: true })]) }) }));
      }
    }
    // sizes: more sizes than the 6.4 menus (opens, 3-bets, 4-bets, postflop bets and raises), each recorded exactly
    if (on('sizes')) {
      const S = f.cash ? 100 : 40, z = sizesOf(f, S), cap = capOf(f, S);
      for (const ob of [2, 2.2, 2.3, 2.5, 3, 3.5, 4, 5]) tryAdd(['D', 'sizes', f.short, S + 'bb', 'open-' + ob].join(':'), () => ({ dimension: 'sizes', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'single-raised', situation: 'facing-open', sizes: { open: ob }, script: base(f, S, { line: [raiseTo('CO', ob, cap), step('BTN', 'fold'), step('SB', 'fold'), step('BB', 'call', { decision: true })] }) }));
      for (const m3 of [2.5, 3, 3.5, 4, 5]) tryAdd(['D', 'sizes', f.short, S + 'bb', '3bet-' + m3 + 'x'].join(':'), () => { const L = preflopPot(f, S, '3bet', { m3 }); L.line[L.line.length - 1].decision = true; return { dimension: 'sizes', format: f.id, stackBB: S, heroPos: 'CO', street: 'preflop', potType: '3bet', situation: 'facing-3bet', sizes: { threeBetX: m3 }, script: base(f, S, { line: L.line }) }; });
      for (const m4 of [2, 2.2, 2.5, 3]) tryAdd(['D', 'sizes', f.short, S + 'bb', '4bet-' + m4 + 'x'].join(':'), () => { const L = preflopPot(f, S, '4bet', { m4 }); L.line[L.line.length - 1].decision = true; return { dimension: 'sizes', format: f.id, stackBB: S, heroPos: 'BTN', street: 'preflop', potType: '4bet', situation: 'facing-4bet', sizes: { fourBetX: m4 }, script: base(f, S, { line: L.line }) }; });
      for (const street of ['flop', 'river']) for (const frac of [0.25, 0.33, 0.5, 0.66, 0.75, 1, 1.25, 1.5, 2]) for (const way of ['hu', '3way']) {
        tryAdd(['D', 'sizes', f.short, S + 'bb', street, way, 'bet-' + Math.round(frac * 100)].join(':'), () => {
          const L = way === 'hu' ? openCalls(f, S, 'CO', ['BB']) : openCalls(f, S, 'CO', ['BTN', 'BB']);
          const p = postflop(f, S, L.line, way === 'hu' ? ['CO', 'BB'] : ['CO', 'BTN', 'BB'], street, 'facing-bet', { frac });
          return { dimension: 'sizes', format: f.id, stackBB: S, heroPos: p.heroPos, street, potType: way === 'hu' ? 'single-raised' : 'multiway', situation: 'facing-bet', sizes: { betPctPot: Math.round(frac * 100) }, script: p.script };
        });
      }
      for (const mult of [2.5, 3, 4, 5]) tryAdd(['D', 'sizes', f.short, S + 'bb', 'flop', 'hu', 'raise-' + mult + 'x'].join(':'), () => {
        const L = openCalls(f, S, 'CO', ['BB']), p = postflop(f, S, L.line, ['CO', 'BB'], 'flop', 'facing-raise', { frac: 0.33, mult });
        return { dimension: 'sizes', format: f.id, stackBB: S, heroPos: p.heroPos, street: 'flop', potType: 'single-raised', situation: 'facing-raise', sizes: { raiseX: mult }, script: p.script };
      });
      // a raise war on the flop at 200 bb: bet 25 %, raise 2.5x, 3x, 3.5x, 4x (more distinct sizes than a street list holds)
      tryAdd(['D', 'sizes', f.short, '200bb', 'flop', 'hu', 'raise-war'].join(':'), () => {
        const L = openCalls(f, 200, 'CO', ['BB']), b0 = base(f, 200), line = L.line.concat([step('BB', 'check', { street: 'flop' })]);
        let dp = pendingOf(Object.assign({}, b0, { line })), to = Math.round(dp.pot * 0.25); line.push(step('CO', 'bet', { to }));
        const who = ['BB', 'CO', 'BB', 'CO'], mult = [2.5, 3, 3.5, 4];
        for (let i = 0; i < 4; i++) { to = Math.round(to * mult[i]); line.push(step(who[i], 'raise', { to })); }
        line.push(step('BB', 'call', { decision: true }));
        return { dimension: 'sizes', format: f.id, stackBB: 200, heroPos: 'BB', street: 'flop', potType: 'single-raised', situation: 'raise-war', sizes: { raises: mult }, script: Object.assign(b0, { line }) };
      });
    }
    // bb-ante (tournaments): every position first in, BB vs CO, postflop single-raised, and a BB shorter than the blind + ante
    if (on('bb-ante') && !f.cash) {
      const ex = { anteType: 'big-blind' };
      for (const S of [15, 25, 50]) {
        const z = sizesOf(f, S), cap = capOf(f, S, 'big-blind');
        for (const pos of P.slice(0, -1)) tryAdd(['D', 'bb-ante', f.short, S + 'bb', pos, 'first-in'].join(':'), () => ({ dimension: 'bb-ante', format: f.id, stackBB: S, heroPos: pos, street: 'preflop', potType: 'unopened', situation: 'first-in', features: ['bb-ante'], script: base(f, S, Object.assign({ line: [raiseTo(pos, pos === 'SB' ? z.sbOpen : z.open, cap, { decision: true })] }, ex)) }));
        tryAdd(['D', 'bb-ante', f.short, S + 'bb', 'BB', 'facing-co-open'].join(':'), () => ({ dimension: 'bb-ante', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'single-raised', situation: 'facing-open', features: ['bb-ante'], script: base(f, S, Object.assign({ line: [raiseTo('CO', z.open, cap), step('BTN', 'fold'), step('SB', 'fold'), step('BB', 'call', { decision: true })] }, ex)) }));
      }
      for (const street of STREETS.slice(1)) for (const decision of ['first', 'facing-bet']) tryAdd(['D', 'bb-ante', f.short, '25bb', street, 'single-raised', decision].join(':'), () => {
        const L = openCalls(f, 25, 'CO', ['BB'], ex), p = postflop(f, 25, L.line, ['CO', 'BB'], street, decision, { extra: ex });
        return { dimension: 'bb-ante', format: f.id, stackBB: 25, heroPos: p.heroPos, street, potType: 'single-raised', situation: decision, features: ['bb-ante'], script: p.script };
      });
      // the BB holds 1.5 bb: the big-blind ante is posted short (50 of 100) and the BB is all-in from the posts; hero BTN faces a CO open
      tryAdd(['D', 'bb-ante', f.short, 'bb1.5-vs-25bb', 'BTN', 'facing-co-open'].join(':'), () => { const st = new Array(f.n).fill(2500); st[2] = 150;
        return { dimension: 'bb-ante', format: f.id, stackBB: 25, heroPos: 'BTN', street: 'preflop', potType: 'single-raised', situation: 'facing-open', features: ['bb-ante', 'ante-short', 'all-in', 'side-pot', 'unequal-stacks'], script: Object.assign(base(f, 25, ex), { stackBB: undefined, stacks: st, line: [raiseTo('CO', 2.2, 24.9), step('BTN', 'call', { decision: true })] }) }; });
    }
    // side-pot: a short all-in seat that stays live (preflop and every postflop street), and an individual ante the short stack cannot pay in full
    if (on('side-pot')) {
      const S = f.cash ? 100 : 25, stk = new Array(f.n).fill(S * BB); stk[(f.n === 8 ? 3 : 3)] = 300;   // seat 3 = UTG (button 0: seats 1 SB, 2 BB, 3 UTG)
      const sc = (line) => Object.assign(base(f, S), { stackBB: undefined, stacks: stk.slice(), line });
      tryAdd(['D', 'side-pot', f.short, S + 'bb', 'utg-3bb-jam-btn-call', 'BB-preflop'].join(':'), () => ({ dimension: 'side-pot', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'single-raised', situation: 'facing-jam-and-call', features: ['all-in', 'side-pot', 'unequal-stacks'], script: sc([step('UTG', 'allin')].concat(folds(between(P, 'UTG', 'BTN')), [step('BTN', 'call'), step('SB', 'fold'), step('BB', 'call', { decision: true })])) }));
      for (const street of STREETS.slice(1)) for (const decision of ['first', 'facing-bet']) tryAdd(['D', 'side-pot', f.short, S + 'bb', 'utg-3bb-allin', street, decision].join(':'), () => {
        const pre = [step('UTG', 'allin')].concat(folds(between(P, 'UTG', 'BTN')), [step('BTN', 'call'), step('SB', 'fold'), step('BB', 'call')]);
        const order = ['BB', 'BTN'], line = pre.slice(), b0 = sc([]);
        for (const st of STREETS.slice(1, STREETS.indexOf(street))) order.forEach((pos, i) => line.push(Object.assign(step(pos, 'check'), i === 0 ? { street: st } : {})));
        if (decision === 'first') line.push(step('BB', 'check', { street, decision: true }));
        else { line.push(step('BB', 'check', { street })); const dp = pendingOf(Object.assign({}, b0, { line })); line.push(step('BTN', 'bet', { to: Math.max(BB, Math.round(dp.pot * 0.5)) })); line.push(step('BB', 'call', { decision: true })); }
        return { dimension: 'side-pot', format: f.id, stackBB: S, heroPos: 'BB', street, potType: 'single-raised', situation: decision, features: ['all-in', 'side-pot', 'unequal-stacks'], liveExpected: 3, script: Object.assign(b0, { line }) };
      });
      if (!f.cash) tryAdd(['D', 'side-pot', f.short, '25bb', 'utg-short-of-ante', 'flop', 'first'].join(':'), () => { const s2 = new Array(f.n).fill(2500); s2[3] = 5;
        // UTG holds 5 chips: all-in on the individual ante (5 of 10), no action; a side pot without UTG from the first bet
        const pre = folds(between(P, 'UTG', 'BTN')).concat([raiseTo('BTN', 2.2, 24.9), step('SB', 'fold'), step('BB', 'call')]);
        const line = pre.concat([step('BB', 'check', { street: 'flop', decision: true })]);
        return { dimension: 'side-pot', format: f.id, stackBB: 25, heroPos: 'BB', street: 'flop', potType: 'multiway', situation: 'first', features: ['all-in', 'side-pot', 'ante-short'], script: Object.assign(base(f, 25), { stackBB: undefined, stacks: s2, line }) }; });
    }
    // icm (tournaments): players left from the final table to 100; postflop ICM
    if (on('icm') && !f.cash) for (const left of [f.n, 9, 12, 16, 17, 20, 50, 100]) {
      if (left < f.n) continue;
      const tc = { tournamentContext: { payouts: left > 20 ? [5000, 3000, 2000, 1500, 1000, 800, 600, 500, 400, 300] : [5000, 3000, 2000], playersLeft: left, otherStacks: new Array(left - f.n).fill(2500) } };
      const z = sizesOf(f, 25), cap = capOf(f, 25);
      tryAdd(['D', 'icm', f.short, left + '-left', 'BB-facing-co-open'].join(':'), () => ({ dimension: 'icm', format: f.id, stackBB: 25, heroPos: 'BB', street: 'preflop', potType: 'single-raised', situation: 'facing-open', payoff: 'icm', features: ['icm'], icmPlayers: left, script: base(f, 25, Object.assign({ line: [raiseTo('CO', z.open, cap), step('BTN', 'fold'), step('SB', 'fold'), step('BB', 'call', { decision: true })] }, tc)) }));
      tryAdd(['D', 'icm', f.short, left + '-left', 'BTN-first-in-15bb'].join(':'), () => ({ dimension: 'icm', format: f.id, stackBB: 15, heroPos: 'BTN', street: 'preflop', potType: 'unopened', situation: 'first-in', payoff: 'icm', features: ['icm'], icmPlayers: left, script: base(f, 15, Object.assign({ line: [raiseTo('BTN', sizesOf(f, 15).open, capOf(f, 15), { decision: true })] }, tc)) }));
      tryAdd(['D', 'icm', f.short, left + '-left', 'BB-facing-jam-10bb'].join(':'), () => ({ dimension: 'icm', format: f.id, stackBB: 10, heroPos: 'BB', street: 'preflop', potType: 'single-raised', situation: 'facing-jam', payoff: 'icm', features: ['icm', 'all-in'], icmPlayers: left, script: base(f, 10, Object.assign({ line: [step('CO', 'allin'), step('BTN', 'fold'), step('SB', 'fold'), step('BB', 'fold', { decision: true })] }, tc)) }));
      tryAdd(['D', 'icm', f.short, left + '-left', 'flop-single-raised-first'].join(':'), () => { const L = openCalls(f, 25, 'CO', ['BB']), p = postflop(f, 25, L.line, ['CO', 'BB'], 'flop', 'first', { extra: tc });
        return { dimension: 'icm', format: f.id, stackBB: 25, heroPos: p.heroPos, street: 'flop', potType: 'single-raised', situation: 'first', payoff: 'icm', features: ['icm'], icmPlayers: left, script: p.script }; });
    }
    // straddle (cash): 2 bb (every position first in, the straddler facing an open, a flop in a straddled pot), 3 / 5 / 10 bb
    if (on('straddle') && f.cash) {
      for (const amt of [2, 3, 5, 10]) {
        const ex = { straddle: amt * BB }, P1 = P.slice(1), poss = amt === 2 ? P1 : [P1[0], 'BTN', 'BB'];
        for (const pos of poss) tryAdd(['D', 'straddle', f.short, '100bb', amt + 'bb', pos, 'first-in'].join(':'), () => ({ dimension: 'straddle', format: f.id, stackBB: 100, heroPos: pos, street: 'preflop', potType: 'unopened', situation: 'first-in', features: ['straddle'], straddleBB: amt, script: base(f, 100, Object.assign({ line: [step(pos, 'raise', { toBB: amt * 2.5, decision: true })] }, ex)) }));
        tryAdd(['D', 'straddle', f.short, '100bb', amt + 'bb', 'UTG-facing-btn-open'].join(':'), () => ({ dimension: 'straddle', format: f.id, stackBB: 100, heroPos: 'UTG', street: 'preflop', potType: 'single-raised', situation: 'facing-open', features: ['straddle'], straddleBB: amt, script: base(f, 100, Object.assign({ line: [step('BTN', 'raise', { toBB: amt * 2.5 }), step('SB', 'fold'), step('BB', 'fold'), step('UTG', 'call', { decision: true })] }, ex)) }));
        tryAdd(['D', 'straddle', f.short, '100bb', amt + 'bb', 'flop-single-raised-first'].join(':'), () => { const pre = [step('BTN', 'raise', { toBB: amt * 2.5 }), step('SB', 'fold'), step('BB', 'fold'), step('UTG', 'call')]; const p = postflop(f, 100, pre, ['UTG', 'BTN'], 'flop', 'first', { extra: ex });
          return { dimension: 'straddle', format: f.id, stackBB: 100, heroPos: p.heroPos, street: 'flop', potType: 'single-raised', situation: 'first', features: ['straddle'], straddleBB: amt, script: p.script }; });
      }
    }
    // rake (cash): six structures x preflop and postflop situations
    if (on('rake') && f.cash) for (const [rk, rake] of Object.entries(RAKES)) {
      const ex = { rake };
      tryAdd(['D', 'rake', f.short, '100bb', rk, 'BB-facing-btn-open'].join(':'), () => ({ dimension: 'rake', format: f.id, stackBB: 100, heroPos: 'BB', street: 'preflop', potType: 'single-raised', situation: 'facing-open', features: ['rake'], rake: rk, script: base(f, 100, Object.assign({ line: [step('BTN', 'raise', { toBB: 2.5 }), step('SB', 'fold'), step('BB', 'call', { decision: true })] }, ex)) }));
      tryAdd(['D', 'rake', f.short, '100bb', rk, 'BTN-first-in'].join(':'), () => ({ dimension: 'rake', format: f.id, stackBB: 100, heroPos: 'BTN', street: 'preflop', potType: 'unopened', situation: 'first-in', features: ['rake'], rake: rk, script: base(f, 100, Object.assign({ line: [step('BTN', 'raise', { toBB: 2.5, decision: true })] }, ex)) }));
      for (const [street, k, decision] of [['flop', 2, 'facing-bet'], ['turn', 2, 'first'], ['river', 3, 'facing-bet']]) tryAdd(['D', 'rake', f.short, '100bb', rk, street, k + '-live', decision].join(':'), () => {
        const L = k === 2 ? openCalls(f, 100, 'BTN', ['BB']) : openCalls(f, 100, 'CO', ['BTN', 'BB']), p = postflop(f, 100, L.line, k === 2 ? ['BTN', 'BB'] : ['CO', 'BTN', 'BB'], street, decision, { extra: ex });
        return { dimension: 'rake', format: f.id, stackBB: 100, heroPos: p.heroPos, street, potType: k === 2 ? 'single-raised' : 'multiway', situation: decision, features: ['rake'], rake: rk, script: p.script };
      });
    }
    // all-in lines: facing a jam at several depths (heads-up and multiway), the call is all-in, postflop facing a jam on every street
    if (on('all-in')) {
      for (const S of f.cash ? [20, 50, 100] : [5, 8, 12, 15, 20, 25, 35]) {
        tryAdd(['D', 'all-in', f.short, S + 'bb', 'BB-facing-co-jam'].join(':'), () => ({ dimension: 'all-in', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'single-raised', situation: 'facing-jam', features: ['all-in'], script: base(f, S, { line: [step('CO', 'allin'), step('BTN', 'fold'), step('SB', 'fold'), step('BB', 'fold', { decision: true })] }) }));
        tryAdd(['D', 'all-in', f.short, S + 'bb', 'BB-facing-co-jam-btn-call'].join(':'), () => ({ dimension: 'all-in', format: f.id, stackBB: S, heroPos: 'BB', street: 'preflop', potType: 'multiway', situation: 'facing-jam-and-call', features: ['all-in'], script: base(f, S, { line: [step('CO', 'allin'), step('BTN', 'call'), step('SB', 'fold'), step('BB', 'fold', { decision: true })] }) }));
        tryAdd(['D', 'all-in', f.short, S + 'bb', 'CO-facing-btn-rejam'].join(':'), () => { const z = sizesOf(f, S), cap = capOf(f, S); if (z.open >= cap) throw new Error('the open is all-in');
          return { dimension: 'all-in', format: f.id, stackBB: S, heroPos: 'CO', street: 'preflop', potType: '3bet', situation: 'facing-jam', features: ['all-in'], script: base(f, S, { line: [raiseTo('CO', z.open, cap), step('BTN', 'allin'), step('SB', 'fold'), step('BB', 'fold'), step('CO', 'fold', { decision: true })] }) }; });
      }
      for (const S of f.cash ? [100] : [15, 25, 40]) for (const street of STREETS.slice(1)) for (const way of ['hu', '3way']) tryAdd(['D', 'all-in', f.short, S + 'bb', street, way, 'facing-jam'].join(':'), () => {
        const L = way === 'hu' ? openCalls(f, S, 'CO', ['BB']) : openCalls(f, S, 'CO', ['BTN', 'BB']), p = postflop(f, S, L.line, way === 'hu' ? ['CO', 'BB'] : ['CO', 'BTN', 'BB'], street, 'facing-jam');
        return { dimension: 'all-in', format: f.id, stackBB: S, heroPos: p.heroPos, street, potType: way === 'hu' ? 'single-raised' : 'multiway', situation: 'facing-jam', features: ['all-in'], script: p.script };
      });
    }
  }
  // dimensions the simulator cannot produce: listed as unsupported with the reason and the code location (no record). A dimension the
  // simulator CAN produce but this tool's recorder does not exercise is NOT RUN (notRun), not unsupported (fix pass C-R7)
  const notProduced = [], notRun = [];
  if (on('straddle')) {
    notProduced.push({ id: 'X:straddle:t8:2bb', dimension: 'straddle', reason: 'A straddle is a cash-game setting: the tournament recorder refuses it', code: 'simulator-not-produced', location: CODE_LOCATIONS['recorder-cash-only']() });
    notProduced.push({ id: 'X:straddle:c8:11bb', dimension: 'straddle', reason: 'The simulator takes a straddle of 2 to 10 big blinds only (game-format.js)', code: 'simulator-not-produced', location: CODE_LOCATIONS['simulator-straddle-range']() });
  }
  if (on('rake')) {
    notProduced.push({ id: 'X:rake:c8:rake-above-10pct', dimension: 'rake', reason: 'The simulator takes a rake of 0 to 10 % (game-format.js); the engine would take up to 25 %', code: 'simulator-not-produced', location: CODE_LOCATIONS['simulator-rake-range']() });
    notRun.push({ id: 'X:rake:c8:caps-by-players', dimension: 'rake', status: 'NOT RUN', reason: 'NOT RUN, not unsupported: the simulator supports rake caps by the number of players dealt in (sim-cash.js rakeCapsByPlayers) and the translators read rake.capsByPlayers, but the scenario recorder (tools/record-hands-0370m64.cjs) passes only {percent, cap, noFlopNoDrop}, so no such hand is recorded here; its coverage is untested', code: 'recorder-not-produced', location: CODE_LOCATIONS['recorder-rake-fields']() });
    notProduced.push({ id: 'X:rake:t8:tournament-rake', dimension: 'rake', reason: 'A rake is a cash-game setting: the tournament recorder refuses it', code: 'simulator-not-produced', location: locate('tools/record-hands-0370m64.cjs', 'A rake is a cash-game setting') });
  }
  if (on('icm')) notProduced.push({ id: 'X:icm:c8', dimension: 'icm', reason: 'A tournament context belongs to a tournament: no ICM cash hand is recorded (and the translator refuses ICM for cash: unsupported-payoff)', code: 'simulator-not-produced', location: locate('tools/record-hands-0370m64.cjs', 'A tournament context belongs to a tournament') });
  return { cells, skipped, notProduced, notRun };
}

// ------------------------------------------------------------------------------------------------------------------- evaluation
const uniform = (seats) => Object.fromEntries(seats.map((s) => [s, { weights: new Array(1326).fill(1), source: { kind: 'uniform' } }]));
const firstOn = (dp, st) => dp.history.findIndex((h) => h.street === st);
const lastOn = (dp, st) => { let j = -1; dp.history.forEach((h, i) => { if (h.street === st) j = i; }); return j; };
const view = (tr) => (tr.ok ? { ok: true, route: tr.route || 'preflop-mccfr', n: tr.spec ? tr.spec.n : (tr.cfg ? 2 : null), protocol: tr.spec ? tr.spec.protocol : null, recordedInTree: tr.recordedAction ? tr.recordedAction.inTree !== false : null, changes: (tr.changes || []).length, assumptions: tr.model ? tr.model.assumptions.length : null }
  : { ok: false, code: tr.code, reason: short(tr.reason, 240) });

/** Capability checks the translator does not make (engine facts): seats, spec protocol, ICM players, straddle sizes. null = ok. */
function capabilityRefusal(dp, tr, F) {
  if (!tr.ok) return null;
  if (tr.spec) {
    if (tr.spec.n > F.maxSeats) return { code: 'engine-feature-missing', reason: tr.spec.n + ' seats; the engine takes at most ' + F.maxSeats + ' (features.maxSeats)' };
    if (F.specProtocols.length && !F.specProtocols.includes(tr.spec.protocol)) return { code: 'engine-feature-missing', reason: 'spec protocol ' + tr.spec.protocol + ' is not in protocols.spec ' + JSON.stringify(F.specProtocols) };
    if (tr.spec.icm && Array.isArray(tr.spec.icm.start) && F.icmMaxPlayers !== null && tr.spec.icm.start.length > F.icmMaxPlayers) return { code: 'engine-feature-missing', reason: 'ICM over ' + tr.spec.icm.start.length + ' players; features.icmMaxPlayers ' + F.icmMaxPlayers };
  }
  if (dp.format.straddle && dp.format.straddle.amount && !F.straddleBB.includes(dp.format.straddle.amount / dp.format.bb)) return { code: 'engine-feature-missing', reason: 'a ' + dp.format.straddle.amount / dp.format.bb + ' bb straddle; features.cash.straddleBB ' + JSON.stringify(F.straddleBB) };
  return null;
}

/** The linked chain of a postflop decision: stage 0 (preflop study of the last preflop decision) and every intermediate street. */
function chainCheck(rec, dp, R, F, payoff, huMode) {
  const out = { stages: [], huMode: huMode === 'fallback' ? 'fallback' : 'native' };
  const jp = lastOn(dp, 'preflop'); if (jp < 0) return Object.assign(out, { ok: false, code: 'no-decision', reason: 'no preflop action' });
  const dpPre = HR.decisionPoint(rec, jp);
  const t0 = T5.translate(dpPre, { payoff: payoff === 'icm' ? 'chip' : payoff });
  out.stages.push({ street: 'preflop', route: 'preflop-mccfr', ok: t0.ok, code: t0.ok ? null : t0.code });
  if (!t0.ok) return Object.assign(out, { ok: false, code: t0.code, reason: 'stage 0: ' + short(t0.reason, 200) });
  if (!t0.recordedAction || t0.recordedAction.slot === null) return Object.assign(out, { ok: false, code: 'unsupported-size', reason: 'stage 0: the last preflop action is not in the preflop tree' });
  for (let s = 1; s < STREETS.indexOf(R); s++) {
    const st = STREETS[s], next = STREETS[s + 1], j0 = firstOn(dp, next), jn = j0 >= 0 ? j0 : dp.street === next ? dp.actionIndex : -1;
    if (jn < 0) return Object.assign(out, { ok: false, code: 'no-decision', reason: 'no action on the ' + next });
    const dpN = jn === dp.actionIndex ? dp : HR.decisionPoint(rec, jn), live = T6.rootOf(dp, st).live;
    // as analysis/linked-analyzer.cjs stage(): a heads-up intermediate street needs the DCFR solver, or the labelled MCCFR fallback
    const hu = live.length === 2, route = hu && !F.huSolver ? (out.huMode === 'fallback' ? 'mw-mccfr-postflop' : 'hu-dcfr') : undefined;
    const tr = T6.translate536(dpN, { rootStreet: st, ranges: uniform(live.map((x) => x.seat)), heroFloor: 1e-12, route, features: { huSolver: F.huSolver, postflopRoot: F.postflopRoot, weightedRanges: F.weightedRanges } });
    out.stages.push({ street: st, route: tr.route || route || (hu ? 'hu-dcfr' : 'mw-mccfr-postflop'), live: live.length, ok: tr.ok, code: tr.ok ? null : tr.code });
    if (!tr.ok) return Object.assign(out, { ok: false, code: tr.code, reason: 'stage ' + s + ' (' + st + '): ' + short(tr.reason, 200) });
  }
  return Object.assign(out, { ok: true });
}

/** Offline, static classification of one cell (no solver). F = featuresOf(capabilities). Never throws. */
function evaluateCell(cell, F) {
  const out = { id: cell.id, part: cell.part || 'D', dimension: cell.dimension, format: cell.format, stackBB: cell.stackBB === undefined ? null : cell.stackBB, heroPos: cell.heroPos, street: cell.street, potType: cell.potType,
    situation: cell.situation, payoff: cell.payoff, features: (cell.features || []).slice(), sizes: cell.sizes || null };
  for (const k of ['rake', 'straddleBB', 'icmPlayers', 'liveExpected']) if (cell[k] !== undefined) out[k] = cell[k];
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
  const liveNow = dp.seats.filter((s) => s.status !== 'folded').length, liveRoot = dp.street === 'preflop' ? null : T6.rootOf(dp, dp.street).live.length;
  if (cell.liveExpected !== undefined && (dp.street === 'preflop' ? liveNow : liveRoot) !== cell.liveExpected) out.expect.push('live ' + (dp.street === 'preflop' ? liveNow : liveRoot) + ' != ' + cell.liveExpected);
  out.decision = { pot: dp.bb.pot, toCall: dp.bb.legal.toCall, effectiveStack: dp.bb.effectiveStack, liveAtDecision: liveNow, liveAtRoot: liveRoot, canRaise: dp.legal.canRaise, allInOnly: dp.legal.allInOnly, recorded: dp.recordedAction ? dp.recordedAction.type : null,
    sb: dp.format.sb / dp.format.bb, ante: dp.format.ante / dp.format.bb, anteType: dp.format.anteType };
  const payoff = cell.payoff || 'chip', feat = { huSolver: F.huSolver, postflopRoot: F.postflopRoot, weightedRanges: F.weightedRanges };
  // 6.4 static class (preflop root for every street, as the 6.4 coverage tool translated)
  const t64 = T5.translate(dp, { payoff });
  out.native64 = view(t64);
  // 6.5: the route of the decision street
  let tr, chain = null, wide = null, withHu = null, huFallback = null;
  if (dp.street === 'preflop') {
    tr = T6.translate536(dp, { rootStreet: 'preflop', payoff });
    wide = view(T6.translate536(dp, { rootStreet: 'preflop', payoff, menus: WIDE_MENUS }));
  } else {
    const live = T6.rootOf(dp, dp.street).live.map((x) => x.seat), rg = uniform(live);
    tr = T6.translate536(dp, { rootStreet: dp.street, ranges: rg, payoff, features: feat });
    if (!tr.ok && tr.code === 'engine-feature-missing' && live.length === 2) {
      withHu = view(T6.translate536(dp, { rootStreet: dp.street, ranges: rg, payoff, features: Object.assign({}, feat, { huSolver: true }) }));
      huFallback = view(T6.translate536(dp, { rootStreet: dp.street, ranges: rg, payoff, route: 'mw-mccfr-postflop', features: feat }));
    }
    wide = view(T6.translate536(dp, { rootStreet: dp.street, ranges: rg, payoff, features: Object.assign({}, feat, { huSolver: true }), menus: WIDE_MENUS }));
    if (tr.ok) chain = chainCheck(rec, dp, dp.street, F, payoff, 'native');
    if (huFallback && huFallback.ok) huFallback.chain = chainCheck(rec, dp, dp.street, F, payoff, 'fallback');
  }
  out.native = view(tr);
  const capRef = capabilityRefusal(dp, tr, F);
  if (capRef) out.native = { ok: false, code: capRef.code, reason: capRef.reason, capability: true };
  if (chain) out.chain = chain;
  if (withHu) out.withHuSolver = Object.assign(withHu, { note: 'static, engine verb not available: the translation the hu-dcfr route would use if capabilities.huSolver were present' });
  if (huFallback) out.huFallback = huFallback;
  out.wideMenu = wide;
  out.chart = C64Chart(dp, payoff);
  const nativeOk = out.native.ok && (!chain || chain.ok);
  const exactBy = []; if (nativeOk) exactBy.push('native'); if (out.chart.ok) exactBy.push('precomputed');
  if (nativeOk) { out.status = 'exact'; out.exactBy = exactBy; }
  else if (out.chart.ok) { out.status = 'precomputed'; out.exactBy = exactBy; }
  else {
    const optIns = [];
    if (huFallback && huFallback.ok && huFallback.chain.ok) optIns.push({ kind: 'hu-mccfr-fallback', label: 'heads-up postflop solved by the multiway MCCFR route (linked analyzer huFallback "mw-mccfr", labelled mw-route-for-heads-up); the DCFR route needs capabilities.huSolver' });
    const ap = CS.approximate(dp, { allowApproximation: true, payoff });
    if (ap.ok) optIns.push({ kind: 'chart-approximation', label: 'chart ' + ap.source.chartId + ' with the mapping ' + (ap.approximation.mapping || []).map((m) => m.what + ' ' + m.from + ' -> ' + m.to).join('; ') });
    if (optIns.length) { out.status = 'approximate'; out.approximate = optIns; }
    else out.status = 'unsupported';
    if (out.status === 'unsupported' || out.status === 'approximate') {
      const fb = huFallback && huFallback.chain && !huFallback.chain.ok ? huFallback.chain : null;
      const code = !out.native.ok ? out.native.code : chain && !chain.ok ? chain.code : null;
      out.unsupported = { code, reason: !out.native.ok ? out.native.reason : chain && !chain.ok ? chain.reason : null, fallbackChain: fb ? { code: fb.code, reason: fb.reason } : null, withHuSolverCode: withHu ? (withHu.ok ? 'translates' : withHu.code) : null, chartCode: out.chart.code || null, location: code && CODE_LOCATIONS[code] ? CODE_LOCATIONS[code]() : null };
    }
  }
  out.class64 = out.native64.ok ? (out.chart.ok ? 'exact' : 'exact') : out.chart.ok ? 'precomputed' : 'not-exact';
  out.defaultPathClass = defaultPathClass(out);
  return out;
}
function C64Chart(dp, payoff) {
  const L = CS.lookup(dp, { payoff });
  if (L.ok) return { ok: true, chartId: L.source.chartId, library: L.source.library, model: L.source.model };
  return { ok: false, code: L.code, reasons: (L.reasons || [L.message]).slice(0, 3).map((x) => short(x, 160)) };
}

function evaluateMatrix(matrix, F) {
  const m = matrix || buildMatrix(), t0 = Date.now();
  const cells = m.cells.map((c) => evaluateCell(c, F));
  return { cells, skipped: m.skipped, notProduced: m.notProduced, notRun: m.notRun || [], ms: Date.now() - t0 };
}

// ------------------------------------------------------------------------------------------------------------------- summary
function blank() { return { cells: 0, exact: 0, precomputed: 0, approximate: 0, unsupported: 0, error: 0, exactNative: 0, exactChart: 0 }; }
function countBy(cells, key) {
  const out = {};
  for (const c of cells) { const ks = typeof key === 'function' ? key(c) : c[key]; for (const k of Array.isArray(ks) ? ks : [ks]) { const o = out[k] || (out[k] = blank()); o.cells++; o[c.status] = (o[c.status] || 0) + 1; if (c.exactBy && c.exactBy.includes('native')) o.exactNative++; if (c.exactBy && c.exactBy.includes('precomputed')) o.exactChart++; } }
  return out;
}
function fingerprint(cells) {
  return sha256(JSON.stringify(cells.map((c) => [c.id, c.recordKey || null, c.actionIndex === undefined ? null : c.actionIndex, c.status, c.exactBy || null, c.native ? c.native.code || c.native.route : null, c.chain ? c.chain.ok : null, c.chart ? c.chart.code || c.chart.chartId : null])));
}
const liveKey = (c) => (!c.decision ? '?' : c.street === 'preflop' ? 'preflop ' + c.decision.liveAtDecision : 'postflop ' + c.decision.liveAtRoot);
function summarise(ev, F) {
  const cells = ev.cells;
  const reasons = {};
  for (const c of cells.filter((x) => x.status === 'unsupported' || x.status === 'approximate')) {
    const key = c.status + ' | ' + (c.unsupported && c.unsupported.code) + ' | ' + short(c.unsupported && c.unsupported.reason ? c.unsupported.reason.replace(/[0-9.]+/g, 'x') : '', 120);
    const u = reasons[key] || (reasons[key] = { status: c.status, code: c.unsupported ? c.unsupported.code : null, reason: c.unsupported ? c.unsupported.reason : null, location: c.unsupported ? c.unsupported.location : null, optIns: c.approximate ? c.approximate.map((a) => a.kind) : [], cells: 0, examples: [] });
    u.cells++; if (u.examples.length < 4) u.examples.push(c.id);
  }
  const problems = cells.filter((c) => c.status === 'error' || !c.replayOk || !c.crossCheckOk || (c.expect && c.expect.length)).map((c) => ({ id: c.id, status: c.status, error: c.error || null, replayOk: c.replayOk, crossCheckOk: c.crossCheckOk, expect: c.expect || [] }));
  const m64 = cells.filter((c) => c.dimension === 'm64'), trans = {};
  for (const c of m64) { const k = (c.native64 && c.native64.ok ? 'native-ok' : c.chart && c.chart.ok ? 'chart-only' : 'not-exact') + ' (6.4) -> ' + c.status + ' (6.5)'; trans[k] = (trans[k] || 0) + 1; }
  const tot = (st) => cells.filter((c) => c.status === st).length;
  return {
    cells: cells.length, skipped: ev.skipped.length, notProduced: ev.notProduced.length, notRun: (ev.notRun || []).length, fingerprint: fingerprint(cells), recordKeysSha256: sha256(cells.map((c) => c.recordKey || '').join('\n')),
    engine: F,
    totals: { exact: tot('exact'), precomputed: tot('precomputed'), approximate: tot('approximate'), unsupported: tot('unsupported'), error: tot('error'),
      exactNative: cells.filter((c) => c.exactBy && c.exactBy.includes('native')).length, exactAlsoChart: cells.filter((c) => c.status === 'exact' && c.exactBy.includes('precomputed')).length,
      replayOk: cells.filter((c) => c.replayOk).length, crossCheckOk: cells.filter((c) => c.crossCheckOk).length,
      withHuSolverWouldTranslate: cells.filter((c) => c.withHuSolver && c.withHuSolver.ok).length, wideMenuOk: cells.filter((c) => c.wideMenu && c.wideMenu.ok).length },
    defaultPath: Object.fromEntries(DEFAULT_PATH_CLASSES.map((k) => [k, cells.filter((c) => (c.defaultPathClass || defaultPathClass(c)) === k).length])),
    defaultPathByStatus: countBy(cells, (c) => c.status + ' -> ' + (c.defaultPathClass || defaultPathClass(c))),
    byDimension: countBy(cells, 'dimension'), byFormat: countBy(cells, 'format'), byStreet: countBy(cells, 'street'), byStack: countBy(cells, (c) => (c.stackBB === null ? 'unequal' : c.stackBB)),
    byPosition: countBy(cells, (c) => c.format.slice(-4) + ' ' + c.heroPos), byPotType: countBy(cells, 'potType'), byLive: countBy(cells, liveKey),
    byRoute: countBy(cells, (c) => (c.native && c.native.ok ? c.native.route : c.native ? 'refused: ' + c.native.code : '?')),
    byFeature: countBy(cells.filter((c) => c.features.length), (c) => c.features), byRake: countBy(cells.filter((c) => c.rake), 'rake'), byStraddle: countBy(cells.filter((c) => c.straddleBB), (c) => c.straddleBB + ' bb'),
    byIcmPlayers: countBy(cells.filter((c) => c.icmPlayers), (c) => c.icmPlayers + ' players (' + c.street + ')'),
    bySizes: countBy(cells.filter((c) => c.sizes), (c) => Object.keys(c.sizes)[0]),
    wideMenuByStatus: countBy(cells.filter((c) => c.wideMenu), (c) => (c.wideMenu.ok ? 'wide menu ok' : 'wide menu refused: ' + c.wideMenu.code)),
    transition64: trans, reasons: Object.values(reasons).sort((a, b) => b.cells - a.cells), problems,
  };
}

/** The simulator's tournament / cash defaults (design: SB 0.5, BB 1, ante 0.1 per player, starting pot 2.3 at 8-max). */
function checkDefaults() {
  const rows = [];
  for (const [fmt, pos, want] of [['tournament-8max', 'UTG', { sb: 0.5, ante: 0.1, anteType: 'individual', pot: 2.3 }], ['tournament-6max', 'UTG', { sb: 0.5, ante: 0.1, anteType: 'individual', pot: 2.1 }],
    ['cash-8max', 'UTG', { sb: 0.5, ante: 0, anteType: 'none', pot: 1.5 }], ['cash-6max', 'UTG', { sb: 0.5, ante: 0, anteType: 'none', pot: 1.5 }]]) {
    const r = RHT.runScenario({ format: fmt, seed: 11, line: [{ pos, type: 'raise', toBB: 2.2, decision: true }] }), dp = HR.decisionPoint(r.record, r.summary.heroActionIndex);
    const got = { sb: dp.format.sb / dp.format.bb, ante: dp.format.ante / dp.format.bb, anteType: dp.format.anteType, pot: dp.bb.pot, bbChips: dp.format.bb };
    rows.push({ format: fmt, want, got, ok: got.sb === want.sb && Math.abs(got.ante - want.ante) < 1e-9 && got.anteType === want.anteType && Math.abs(got.pot - want.pot) < 1e-9 });
  }
  return rows;
}

// ------------------------------------------------------------------------------------------------------------------- report
const LETTER = { exact: 'X', precomputed: 'P', approximate: 'A', unsupported: 'U', error: 'E' };
function table(title, obj, keyName) {
  const lines = ['| ' + keyName + ' | cells | exact | (also chart) | precomputed | approximate | unsupported | error |', '|---|---:|---:|---:|---:|---:|---:|---:|'];
  for (const [k, v] of Object.entries(obj)) lines.push('| ' + k + ' | ' + v.cells + ' | ' + v.exact + ' | ' + (v.exactChart - v.precomputed) + ' | ' + v.precomputed + ' | ' + v.approximate + ' | ' + v.unsupported + ' | ' + v.error + ' |');
  return '### ' + title + '\n\n' + lines.join('\n') + '\n';
}
function renderMarkdown(rep) {
  const s = rep.summary, F = s.engine, out = [];
  out.push('# Static coverage matrix - EightMax Test Workbench ' + ((rep.createdBy && rep.createdBy.workbench) || '0.37.0'), '');
  out.push('Generated by `' + TOOL + '` (OFFLINE, no training). Engine capabilities: ' + F.source + ' (from `' + rep.capabilitiesFrom + '`): huSolver ' + F.huSolver + ', postflopRoot ' + F.postflopRoot + ', weightedRanges ' + F.weightedRanges + ', maxSeats ' + F.maxSeats + ', spec protocols ' + JSON.stringify(F.specProtocols) + ', icmMaxPlayers ' + F.icmMaxPlayers + ', straddleBB ' + JSON.stringify(F.straddleBB) + '.', '');
  out.push('No GTO percentage. The columns exact / precomputed / approximate / unsupported are SUPPORT classes of the recorded line, NOT the result classes of design 0.3 item 2: `exact` here means "the exact recorded line can be solved natively" (a training follows; the trained strategy is approximate or insufficiently-trained after the quality checks), never "closed form / exact best response"; `approximate` here means "only an explicit opt-in can answer". The class the default Workbench path returns is in the table "Default-path result class" below.', '');
  out.push('Cells ' + s.cells + ' (skipped as impossible ' + s.skipped + ', dimensions the simulator cannot produce ' + s.notProduced + ', dimensions NOT RUN (the simulator can produce them, this recorder does not) ' + (s.notRun || 0) + '). Fingerprint `' + s.fingerprint + '`, record keys SHA-256 `' + s.recordKeysSha256 + '`. Offline time ' + (rep.offlineMs / 1000).toFixed(1) + ' s.', '');
  out.push('## Simulator defaults', '', '| format | SB (bb) | ante (bb) | ante type | pot at UTG first in (bb) | expected | ok |', '|---|---:|---:|---|---:|---|---|');
  for (const d of rep.defaults) out.push('| ' + d.format + ' | ' + d.got.sb + ' | ' + d.got.ante + ' | ' + d.got.anteType + ' | ' + d.got.pot + ' | ' + JSON.stringify(d.want) + ' | ' + (d.ok ? 'yes' : 'NO') + ' |');
  const t = s.totals;
  out.push('', '## Totals (exact, precomputed, approximate and unsupported reported separately)', '', '| cells | exact | of which also an exact chart | precomputed only | approximate (opt-in only) | unsupported | error | replay ok | cross-check ok | heads-up cells that would translate with huSolver (static) | wide menu ok |', '|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  out.push('| ' + [s.cells, t.exact, t.exactAlsoChart, t.precomputed, t.approximate, t.unsupported, t.error, t.replayOk, t.crossCheckOk, t.withHuSolverWouldTranslate, t.wideMenuOk].join(' | ') + ' |', '');
  if (s.defaultPath) {
    out.push('## Default-path result class (what the Workbench returns without opt-in: analyzer source auto)', '', '| precomputed (chart answers, preflop) | trained (approximate or insufficiently-trained after the quality checks) | unsupported (opt-in only or refused) | error |', '|---:|---:|---:|---:|');
    out.push('| ' + [s.defaultPath.precomputed, s.defaultPath.trained, s.defaultPath.unsupported, s.defaultPath.error].join(' | ') + ' |', '', '| support class -> default-path class | cells |', '|---|---:|');
    for (const [k, v] of Object.entries(s.defaultPathByStatus)) out.push('| ' + k + ' | ' + v.cells + ' |');
    out.push('');
  }
  out.push(table('By dimension', s.byDimension, 'dimension'), table('By format', s.byFormat, 'format'), table('By street', s.byStreet, 'street'), table('By route (6.5 translator)', s.byRoute, 'route'),
    table('By live players (preflop: at the decision; postflop: at the root street)', s.byLive, 'live'), table('By stack (bb)', s.byStack, 'stack'), table('By pot type', s.byPotType, 'pot type'),
    table('By hero position', s.byPosition, 'position'), table('By feature', s.byFeature, 'feature'), table('By rake structure', s.byRake, 'rake'), table('By straddle', s.byStraddle, 'straddle'),
    table('By ICM players', s.byIcmPlayers, 'ICM'), table('By size dimension', s.bySizes, 'sizes'), table('Wide menu (more sizes than the 6.4 menus)', s.wideMenuByStatus, 'wide menu'));
  out.push('## The 6.4 cells: 6.4 static class -> 6.5 static class', '', '| transition | cells |', '|---|---:|');
  for (const [k, v] of Object.entries(s.transition64)) out.push('| ' + k + ' | ' + v + ' |');
  out.push('', '## Unsupported and approximate cells: codes, reasons, code locations', '');
  for (const u of s.reasons) out.push('- **' + u.cells + '** ' + u.status + ' `' + u.code + '`' + (u.optIns.length ? ' (opt-in: ' + u.optIns.join(', ') + ')' : '') + ': ' + short(u.reason, 260) + (u.location ? ' [' + u.location + ']' : '') + '; e.g. ' + u.examples.map((x) => '`' + x + '`').join(', '));
  out.push('', '## Dimensions the simulator or the recorder cannot produce', '');
  for (const x of rep.notProduced) out.push('- `' + x.id + '` (' + x.dimension + ') unsupported `' + x.code + '`: ' + x.reason + ' [' + x.location + ']');
  if ((rep.notRun || []).length) { out.push('', '## Dimensions NOT RUN (the simulator can produce them; this recorder does not)', ''); for (const x of rep.notRun) out.push('- `' + x.id + '` (' + x.dimension + ') NOT RUN `' + x.code + '`: ' + x.reason + ' [' + x.location + ']'); }
  out.push('', '## Combinations skipped as impossible', '');
  const sk = {}; for (const x of rep.skipped) { const k = x.reason.replace(/[0-9.]+/g, 'x'); (sk[k] = sk[k] || []).push(x.id); }
  for (const [k, ids] of Object.entries(sk)) out.push('- ' + ids.length + ': ' + k + ' (e.g. `' + ids[0] + '`)');
  if (s.problems.length) { out.push('', '## PROBLEMS', ''); for (const p of s.problems.slice(0, 50)) out.push('- `' + p.id + '` ' + JSON.stringify(p)); }
  out.push('', 'Wide menu (`WIDE_MENUS`): ' + JSON.stringify(WIDE_MENUS) + '. The 6.4 default menus: ' + JSON.stringify(T5.DEFAULTS.menus) + '. Heads-up DCFR default sizes: ' + JSON.stringify(T6.HU_DEFAULT_SIZES) + '.', '');
  return out.join('\n') + '\n';
}
function reportJson(ev, F, capsFrom) {
  const summary = summarise(ev, F);
  return { format: REPORT_FORMAT, version: REPORT_VERSION, createdBy: { workbench: require('../src/solver-analysis-result.js').WORKBENCH_CURRENT, tool: TOOL }, offlineOnly: true, gtoClaim: false, accuracyVerified: false, capabilitiesFrom: capsFrom,   // 0.37.0 Milestone 6.6: the running Workbench (was the literal 0.37.0-m6.5)
    defaults: checkDefaults(), offlineMs: ev.ms, summary, skipped: ev.skipped, notProduced: ev.notProduced, notRun: ev.notRun || [], cells: ev.cells };
}

// ------------------------------------------------------------------------------------------------------------------- CLI
function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { if (i + 1 >= argv.length) throw Object.assign(new Error(a + ' needs a value'), { usage: true }); return argv[++i]; };
    if (a === '--capabilities') o.capabilities = next(); else if (a === '--legacy-535') o.legacy535 = true; else if (a === '--engine') o.engine = true;
    else if (a === '--dims') { o.dims = next().split(',').filter(Boolean); for (const d of o.dims) if (!DIMENSIONS.includes(d)) throw Object.assign(new Error('unknown dimension ' + d + ' (' + DIMENSIONS.join(', ') + ')'), { usage: true }); }
    else if (a === '--json') o.json = next(); else if (a === '--md') o.md = next(); else if (a === '--fingerprint') o.fingerprint = true; else if (a === '--quiet') o.quiet = true;
    else throw Object.assign(new Error('unknown argument ' + a), { usage: true });
  }
  if ([o.capabilities, o.legacy535, o.engine].filter(Boolean).length > 1) throw Object.assign(new Error('--capabilities, --legacy-535 and --engine exclude each other'), { usage: true });
  return o;
}
async function capsFromEngine() {
  const EM = require('../analysis/engine-manager.cjs');
  const mgr = EM.createManager({});
  const r = await mgr.current({});
  if (!r.ok) throw new Error('engine: ' + r.code + ' ' + (r.message || ''));
  return { caps: JSON.parse(JSON.stringify(r.engine.capabilities)), from: 'engine ' + r.engine.engineId + ' (' + r.engine.label + ', build ' + r.engine.build + ', program SHA-256 ' + r.engine.programSha256 + ')' };
}
async function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  let o; try { o = parseArgs(argv); } catch (e) { err('usage: ' + e.message + '\n'); return 2; }
  let cp; try { cp = o.engine ? await capsFromEngine() : loadCaps(o); } catch (e) { err('capabilities: ' + e.message + '\n'); return 2; }
  const F = featuresOf(cp.caps), m = buildMatrix({ dims: o.dims }), ev = evaluateMatrix(m, F), rep = reportJson(ev, F, cp.from);
  for (const f of [o.json, o.md].filter(Boolean)) { const abs = path.resolve(f); const rel = path.relative(ROOT, abs); if (!rel.startsWith('..') && !path.isAbsolute(rel) && !rel.startsWith('docs' + path.sep) && !rel.startsWith('evidence' + path.sep)) { err('usage: outputs go outside the application folder (or into docs/ or evidence/)\n'); return 2; } }
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(rep) + '\n');
  if (o.md) fs.writeFileSync(o.md, renderMarkdown(rep));
  const s = rep.summary, t = s.totals, badDefaults = rep.defaults.filter((d) => !d.ok);
  if (!o.quiet) out('RESULT: ' + (s.problems.length || badDefaults.length ? 'FAIL' : 'PASS') + ' coverage matrix - ' + s.cells + ' cells: exact ' + t.exact + ', precomputed ' + t.precomputed + ', approximate ' + t.approximate + ', unsupported ' + t.unsupported + ', error ' + t.error + ', problems ' + s.problems.length + ', defaults ' + (badDefaults.length ? 'WRONG' : 'ok') + '; fingerprint ' + s.fingerprint + '\n');
  if (o.fingerprint) out(s.fingerprint + '\n');
  return s.problems.length || badDefaults.length ? 1 : 0;
}

module.exports = Object.freeze({ TOOL, DIMENSIONS, CLASSES, DEFAULT_PATH_CLASSES, defaultPathClass, WIDE_MENUS, RAKES, STACKS_ALL, STACKS_NEW, CODE_LOCATIONS, DEFAULT_CAPS, buildMatrix, evaluateCell, evaluateMatrix, summarise, fingerprint, featuresOf, loadCaps,
  checkDefaults, renderMarkdown, reportJson, chainCheck, capabilityRefusal, main, seedOf });

if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
