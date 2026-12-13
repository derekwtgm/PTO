/* EightMax Test Workbench 0.37.0 Milestone 6.5: NATIVE TRANSLATION 5.36 - routes for every street (design sections 3 and 7.2). OFFLINE
 * replay only. Extends src/solver-translate-535.js (imported, unchanged; its emulate() is the multiway rules model used here too).
 *
 *   translate536(dp, opts) -> { ok:true, route, rootStreet, ... } | { ok:false, code, reason, details }      (never throws)
 *     route 'preflop-mccfr'      opts.rootStreet 'preflop' (or 'auto' on a preflop decision): EXACTLY translate535(dp, opts) (identical spec
 *                                bytes for the same options) plus route / rootStreet fields.
 *     route 'mw-mccfr-postflop'  a flop / turn / river root, 3..6 live seats (2 with opts.route 'mw-mccfr-postflop'): an mwcli spec protocol 4
 *                                (cash rake: 5) with pre:false and weighted ranges (design 3).
 *     route 'hu-dcfr'            a postflop root with exactly 2 live seats: a cfg.c JSON for the heads-up DCFR solver (design 7.2).
 *   checkNode536(tr, out, {requireRow})   the engine's node answer (mwcli --node for mw, --hu-node / node_info for hu) is the translated node
 *   huNodeValues(tr, out, bb)             the DCFR hero node's pot / price / hero stack in Workbench terms, from the engine output
 *   mapNodeActionsHU(dp, tr, out)         DCFR actions at the hero node -> Workbench action ids (chips), as mapNodeActions does for mwcli
 *   huEmulate(cfg, path)                  an independent JS model of solver.c bAction / bStreetEnd / allinRule (float32 like the C code)
 *   parseSizes(text, isRaise)             cfg.c parse_sizes
 *   nextStreetWeights(weights1326, nodeOut, slot, side, tr) / chanceWeights(weights, cards)   range propagation through a DCFR stage
 *   huChanceIso(cfg, card) / permCombo(perm, comboId)   solver.c suit isomorphism at the card after a DCFR stage street
 *   rootOf(dp, rootStreet)                the table at the start of the root street (prior, folded wagers, antes, live seats in postflop order)
 *
 * POSTFLOP ROOT (mw.cpp parseRules semantics, verified with the 5.35 Linux mwcli: node.committed counts from the root, node.prior is reported
 * separately, node.board is the whole board). board = the first L recorded cards; live seats = dealt-in seats that did not fold before the root
 * street, in POSTFLOP order (first seat left of the button = engine seat 0); stacks = chips behind at the start of the root street; prior = the
 * chips each live seat put in on earlier streets (blinds and bets; antes excluded); posted / ownAnte / anteOf all 0; folded = earlier wagers of
 * seats that folded before the root (each <= the largest prior, at most 8 - n); a folded wager <= every live prior is merged into common (exact:
 * every live seat is eligible for it either way; labelled); common = every ante + merged wagers; pot0 = common + sum(prior) + sum(folded).
 * ANTES: the Workbench ledger (hand-ledger.js pots) counts an individual ante in its seat's total, so it is a side-pot layer, and only the
 * big-blind ante is dead money. Every ante in common is exact only when every live seat paid the full ante (then each live seat is eligible
 * for every ante either way); a live seat that paid less than another seat's ante (all-in for less than the ante) is refused
 * unsupported-ante-side-pot. open all true; noLimp false; shove false; sizes only for streets >= the
 * root (same DEFAULTS.menus / MENU_PRESETS of 535, same recorded-size rule). hands[seat] = [comboId, a, b, weight] for weight > 0 and not
 * on the board, sorted by comboId (the hero's cards are NOT removed from opponents: the engine deals conflict-free).
 * RANGES: opts.ranges = { [tableSeat]: { weights: {comboId: w} | [1326], source: {kind: 'native-linked'|'uniform'|'user', ...} } } for every
 * live seat (missing-ranges otherwise); kind 'uniform' adds the assumption 'assumption: uniform ranges'. The hero's combo: weight 0 or below
 * opts.heroFloor (default 1e-3) x the mean weight of the hero's list -> set to that floor, assumption hero-hand-weight-floored {original, used}.
 * HEADS-UP DCFR cfg (cfg.c): board, pot = everything in the middle at the root (antes, blinds, folded wagers; bb), stack = EFFECTIVE remaining
 * stack (min of the two, bb), ranges [OOP, IP] 1326 weights (OOP = first to act postflop), sizes.bet / sizes.raise [[flop OOP, flop IP], [turn],
 * [river]] as strings (HU_DEFAULT_SIZES), maxBets, forceAllin 0 (no automatic all-in conversion: recorded amounts stay exact), gpu 0, rake per
 * cash rules. Every recorded bet is added to its street/player bet list as a % of the pot, every recorded raise as a multiple of the bet faced
 * (1.5..20) or else as a % of (pot + to call); maxBets is raised as needed (<= 8). Path = action indices at player nodes, the card index at
 * chance nodes (solver.c walk / s_node_info).
 * FLOAT32: the DCFR tree stores amounts in float32 (solver.c f32). huEmulate rounds every operation with Math.fround exactly as the C
 * expressions do; a recorded amount must equal the tree amount within DCFR_TOL = 1e-3 bb: float32 rounding of amounts <= 1000 bb is below
 * 1e-4 bb, node_info prints amounts with 3 decimals (5e-4), and the solver itself merges actions closer than 0.005 bb (its own tolerance),
 * so 1e-3 is inside the solver's tolerance and above every rounding the solver applies. The multiway route keeps 535's 1e-9 bb (doubles).
 * CODES: the 535 codes plus missing-ranges, invalid-ranges, unsupported-dead-money, engine-feature-missing, no-decision, invalid-route.
 * Pure: no I/O. Node and the browser (global WorkbenchSolverTranslate536, needs WorkbenchSolverTranslate535). Never throws.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./solver-translate-535.js'));
  else root.WorkbenchSolverTranslate536 = factory(root.WorkbenchSolverTranslate535);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (T5) {
  'use strict';

  const VERSION = 1;
  const ENGINE_MW = 'EightMax multiway (mwcli spec protocol 4)', ENGINE_HU = 'EightMax heads-up DCFR (solver.c, cfg.c; mwcli --hu-solve)';
  const ROUTES = Object.freeze(['preflop-mccfr', 'mw-mccfr-postflop', 'hu-dcfr']);
  const STREETS = T5.STREETS, LEN = Object.freeze({ preflop: 0, flop: 3, turn: 4, river: 5 });
  const MAX_POSTFLOP_SEATS = 6;
  const HERO_FLOOR = 1e-3;
  const TOL = T5.TOL;            // multiway amounts (doubles), bb
  const DCFR_TOL = 1e-3;         // DCFR amounts (float32), bb - see the header
  const DCFR_DEDUPE = 0.005;     // solver.c: aggressive actions closer than this are one action
  const CODES = Object.freeze(Object.assign({}, T5.CODES, {
    'unsupported-street-root': 'The root street is after the decision street, or not a street',
    'unsupported-players': 'More live seats than the route takes (postflop: at most 6), or fewer than 2',
    'missing-ranges': 'A postflop root needs a range for every live seat (opts.ranges)',
    'invalid-ranges': 'A range is malformed or has no weight on this board',
    'unsupported-dead-money': 'More folded wagers than the engine takes (folded + live > 8)',
    'engine-feature-missing': 'The engine lacks a capability the route needs (e.g. huSolver for hu-dcfr)',
    'no-decision': 'The recorded decision has no other actor in the tree',
    'invalid-route': 'opts.route does not fit the decision',
  }));
  // Heads-up DCFR default bet sizes (design addendum A measurement spot): flop bets 33/66/all-in, raises 3x/all-in; turn 66/all-in; river 75/all-in.
  const HU_DEFAULT_SIZES = Object.freeze({
    flop: Object.freeze({ bet: '33,66,a', raise: '3x,a' }), turn: Object.freeze({ bet: '66,a', raise: '3x,a' }), river: Object.freeze({ bet: '75,a', raise: '3x,a' }) });
  const HU_DEFAULTS = Object.freeze({ maxBets: 3, forceAllin: 0, gamma: 3, iso: 1, compress: -1 });
  const POSTFLOP_STREETS = Object.freeze(['flop', 'turn', 'river']);

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const isInt = Number.isSafeInteger;
  class Refusal extends Error { constructor(code, reason, details) { super(reason); this.code = code; this.details = details || null; } }
  const refuse = (code, reason, details) => { throw new Refusal(code, reason, details); };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const cardIndex = T5.cardIndex, comboId = T5.comboId;
  let COMBOS = null;   // comboId -> [a, b]
  function combos() { if (!COMBOS) { COMBOS = new Array(1326); for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) COMBOS[comboId(a, b)] = [a, b]; } return COMBOS; }

  // ------------------------------------------------------------------ the table at the start of a street (from the decision point only)
  /** Root-street table: per dealt seat the earlier-street wager, fold street, behind; live seats in postflop order. */
  function rootOf(dp, rootStreet) {
    const r = STREETS.indexOf(rootStreet), bb = dp.format.bb, seats = dp.seats;
    const wager = {}, foldedAt = {};
    for (const s of seats) { wager[s.seat] = [s.blind, 0, 0, 0]; foldedAt[s.seat] = -1; }
    for (const h of dp.history) {
      const st = STREETS.indexOf(h.street);
      if (h.type === 'fold') { if (foldedAt[h.seat] < 0) foldedAt[h.seat] = st; }
      else if (h.type === 'raise' || h.type === 'call') wager[h.seat][st] = h.to;
    }
    const maxSeats = dp.format.maxSeats, button = dp.button;
    const ord = (seat) => ((seat - button - 1) % maxSeats + maxSeats) % maxSeats;
    const info = seats.map((s) => {
      let prior = 0; for (let st = 0; st < r; st++) prior += wager[s.seat][st];
      const folded = foldedAt[s.seat] >= 0 && foldedAt[s.seat] < r;
      return { seat: s.seat, position: s.position, ante: s.ante, blind: s.blind, startStack: s.startStack, prior, folded, behind: s.startStack - s.ante - prior, foldedStreet: foldedAt[s.seat] };
    });
    const live = info.filter((x) => !x.folded).sort((a, b) => ord(a.seat) - ord(b.seat));
    const dead = info.filter((x) => x.folded);
    return { r, bb, info, live, dead, anteChips: info.reduce((a, x) => a + x.ante, 0) };
  }

  // ------------------------------------------------------------------ ranges
  function rangeOf(entry, tableSeat) {
    if (!isObj(entry)) refuse('missing-ranges', 'No range for table seat ' + tableSeat + ' (opts.ranges[' + tableSeat + '])');
    const src = entry.source;
    if (!isObj(src) || !['native-linked', 'uniform', 'user'].includes(src.kind)) refuse('invalid-ranges', 'opts.ranges[' + tableSeat + '].source.kind is native-linked, uniform or user');
    const w = new Array(1326).fill(0), x = entry.weights;
    if (Array.isArray(x)) {
      if (x.length !== 1326) refuse('invalid-ranges', 'opts.ranges[' + tableSeat + '].weights: 1326 numbers (comboId order)');
      for (let i = 0; i < 1326; i++) { if (!fin(x[i]) || x[i] < 0) refuse('invalid-ranges', 'opts.ranges[' + tableSeat + '].weights[' + i + '] must be a finite number >= 0'); w[i] = x[i]; }
    } else if (isObj(x)) {
      for (const [k, v] of Object.entries(x)) { const c = Number(k); if (!isInt(c) || c < 0 || c > 1325 || String(c) !== k) refuse('invalid-ranges', 'opts.ranges[' + tableSeat + '].weights key ' + k + ' is not a comboId'); if (!fin(v) || v < 0) refuse('invalid-ranges', 'opts.ranges[' + tableSeat + '].weights[' + k + '] must be a finite number >= 0'); w[c] = v; }
    } else refuse('invalid-ranges', 'opts.ranges[' + tableSeat + '].weights is {comboId: w} or 1326 numbers');
    return { weights: w, source: clone(src) };
  }
  /** Board-compatible list [comboId, a, b, w] (w > 0), sorted by comboId; hero floor applied when heroCombo is given. */
  function handList(weights, boardCards, heroCombo, floor) {
    const C = combos(), dead = new Set(boardCards), list = [];
    for (let id = 0; id < 1326; id++) { const [a, b] = C[id]; if (weights[id] > 0 && !dead.has(a) && !dead.has(b)) list.push([id, a, b, weights[id]]); }
    let floored = null;
    if (heroCombo !== null && heroCombo !== undefined) {
      const mean = list.length ? list.reduce((s, h) => s + h[3], 0) / list.length : 1, f = floor * mean, at = list.findIndex((h) => h[0] === heroCombo);
      const orig = at >= 0 ? list[at][3] : 0;
      if (at < 0 || orig < f) {
        const used = f > 0 ? f : floor;
        floored = { original: orig, used, mean, floor };
        if (at >= 0) list[at][3] = used; else { list.push(C[heroCombo] ? [heroCombo, C[heroCombo][0], C[heroCombo][1], used] : null); list.sort((p, q) => p[0] - q[0]); }
      }
    }
    return { list, floored };
  }

  // ------------------------------------------------------------------ DCFR model (solver.c, float32)
  const f = Math.fround;
  const SZ_ALLIN = f(-1), SZ_GEO = f(-2);
  const SZ_X = (m) => f(-100 * f(m));
  const SZ_IS_X = (v) => v <= -100;
  const SZ_XMUL = (v) => f(-v / 100);
  const A = Object.freeze({ FOLD: 0, CHECK: 1, CALL: 2, BET: 3, RAISE: 4, ALLIN: 5 });
  const A_NAME = Object.freeze(['fold', 'check', 'call', 'bet', 'raise', 'all-in']);
  /** cfg.c parse_sizes: '33' / '33%' (% of the pot), '2.5x' (raises, 1.5..20), 'g' (bets, geometric), 'a' (all-in); up to 8. null = refused. */
  function parseSizes(text, isRaise) {
    if (text === undefined || text === null) return [];
    if (typeof text !== 'string') return null;
    const out = [], toks = text.split(/[ ,;\t]+/).filter((t) => t.length);
    for (const tok of toks) {
      if (out.length >= 8) return null;
      if (tok[0] === 'a' || tok[0] === 'A') { out.push(SZ_ALLIN); continue; }
      if ((tok[0] === 'g' || tok[0] === 'G') && (tok.length === 1 || (tok.length === 3 && (tok[1] === 'e' || tok[1] === 'E')))) { if (isRaise) return null; out.push(SZ_GEO); continue; }
      const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(.*)$/.exec(tok);
      if (!m) return null;
      const d = Number(m[1]), rest = m[2];
      if (rest === 'x' || rest === 'X') { if (!isRaise || !(d >= 1.5) || d > 20) return null; out.push(SZ_X(d)); continue; }
      if (rest !== '' && rest !== '%') return null;
      if (!(d > 0) || d > 2000) return null;
      out.push(f(d));
    }
    return out;
  }
  function huGame(cfg) {
    const g = { P0: f(cfg.pot), S: f(cfg.stack), FA: f(cfg.forceAllin === undefined ? 0.2 : Math.min(1, Math.max(0, cfg.forceAllin))), maxBets: (cfg.maxBets | 0) > 0 ? (cfg.maxBets | 0) : 3, nb: cfg.board.length,
      reraiseAllin: cfg.reraise === 'allin', bet: [], raise: [], donk: null };
    if (!(g.maxBets > 0)) g.maxBets = 3;
    for (let s = 0; s < 3; s++) {
      g.bet[s] = []; g.raise[s] = [];
      for (let p = 0; p < 2; p++) {
        const b = parseSizes(cfg.sizes.bet && cfg.sizes.bet[s] ? cfg.sizes.bet[s][p] : undefined, false), r = parseSizes(cfg.sizes.raise && cfg.sizes.raise[s] ? cfg.sizes.raise[s][p] : undefined, true);
        if (!b || !r) return null;
        g.bet[s][p] = b; g.raise[s][p] = r;
      }
    }
    if (Array.isArray(cfg.sizes.donk)) { g.donk = []; for (let s = 0; s < 3; s++) { const d = parseSizes(cfg.sizes.donk[s], false); if (!d) return null; g.donk[s] = d; } }
    return g;
  }
  function allinRule(g, to) {
    if (to >= f(g.S - f(1e-6))) return g.S;
    if (f(g.S - to) <= f(g.FA * f(g.P0 + f(2 * to)))) return g.S;
    return to;
  }
  /** The action list of solver.c bAction at state st: [{kind, to}] (to = total since the root, float32). */
  function huActions(g, st) {
    const p = st.actor, o = 1 - p, street = st.street, c = [st.c0, st.c1];
    const pot = f(f(g.P0 + c[0]) + c[1]), left = f(g.S - c[p]), oppLeft = f(g.S - c[o]);
    const fixed = [], agg = [];
    if (!st.facing) {
      fixed.push({ kind: A.CHECK, to: c[p] });
      const donk = p === 0 && street >= 1 && st.prevAgg === 1 && !!g.donk;
      const szs = donk ? g.donk[street] : g.bet[street][p];
      if (left > f(1e-6) && st.nBets < g.maxBets) for (let i = 0; i < szs.length && agg.length < 24; i++) {
        const sz = szs[i]; let amt;
        if (sz === SZ_ALLIN) amt = left;
        else if (sz === SZ_GEO) { const k = 3 - street; amt = f((Math.pow(1.0 + 2.0 * left / pot, 1.0 / k) - 1.0) / 2.0 * pot); }
        else amt = f(f(sz / f(100)) * pot);
        const mn = left < 1 ? left : f(1); if (amt < mn) amt = mn;
        const to = allinRule(g, f(c[p] + amt));
        agg.push({ kind: to >= f(g.S - f(1e-6)) ? A.ALLIN : A.BET, to });
      }
    } else {
      fixed.push({ kind: A.FOLD, to: c[p] });
      fixed.push({ kind: A.CALL, to: c[o] < g.S ? c[o] : g.S });
      const toCall = f(c[o] - c[p]);
      const onlyAllin = g.reraiseAllin && st.nBets >= 2, list = onlyAllin ? [SZ_ALLIN] : g.raise[street][p];
      if (st.nBets < g.maxBets && left > f(toCall + f(1e-6)) && oppLeft > f(1e-6)) for (let i = 0; i < list.length && agg.length < 24; i++) {
        const sz = list[i]; let to;
        if (sz === SZ_ALLIN) to = g.S;
        else if (SZ_IS_X(sz)) to = f(st.base + f(SZ_XMUL(sz) * f(c[o] - st.base)));
        else to = f(c[o] + f(f(sz / f(100)) * f(pot + toCall)));
        const inc = st.lastInc > 1 ? st.lastInc : f(1);
        if (to < f(c[o] + inc)) to = f(c[o] + inc);
        if (to > g.S) to = g.S;
        to = allinRule(g, to);
        agg.push({ kind: to >= f(g.S - f(1e-6)) ? A.ALLIN : A.RAISE, to });
      }
    }
    // qsort by amount (ties keep the input order here; tied entries are merged below anyway)
    const sorted = agg.map((x, i) => [x, i]).sort((a, b) => (a[0].to < b[0].to ? -1 : a[0].to > b[0].to ? 1 : a[1] - b[1])).map((x) => x[0]);
    const out = fixed.slice();
    for (const a of sorted) if (out.length === fixed.length || f(a.to - out[out.length - 1].to) > f(DCFR_DEDUPE)) out.push(a);
    return out;
  }
  /** Walk path (action indices at player nodes, card numbers at chance nodes) through the DCFR tree of cfg. */
  function huEmulate(cfg, path) {
    try {
      const g = huGame(cfg);
      if (!g) return { ok: false, reason: 'a size list does not parse (cfg.c parse_sizes)' };
      const used = new Set(cfg.board);
      let st = { kind: 'player', street: cfg.board.length - 3, base: 0, c0: 0, c1: 0, actor: 0, nBets: 0, facing: false, lastInc: 0, prevAgg: -1, agg: -1 };
      const hist = [];
      const end = (s, c, agg) => {
        if (c >= f(g.S - f(1e-6)) && s.street < 2) return { kind: 'allin', street: s.street, c0: c, c1: c, base: c };
        if (s.street === 2) return { kind: 'showdown', street: 2, c0: c, c1: c, base: c };
        return { kind: 'chance', street: s.street, c0: c, c1: c, base: c, agg };
      };
      for (let i = 0; i <= path.length; i++) {
        if (i === path.length) break;
        const k = path[i];
        if (st.kind === 'player') {
          const acts = huActions(g, st);
          if (!(isInt(k) && k >= 0 && k < acts.length)) return { ok: false, reason: 'Bad action in path at step ' + i + ' (' + acts.length + ' actions)' };
          const a = acts[k], p = st.actor, o = 1 - p, c = [st.c0, st.c1];
          hist.push({ player: p, street: st.street, slot: k, kind: a.kind, to: a.to, amt: f(a.to - st.base), pot: f(f(g.P0 + st.c0) + st.c1) });
          if (a.kind === A.CHECK) st = p === 0 ? Object.assign({}, st, { actor: 1, facing: false }) : end(st, c[0], -1);
          else if (a.kind === A.FOLD) st = { kind: 'fold', street: st.street, c0: st.c0, c1: st.c1, base: st.base, folder: p };
          else if (a.kind === A.CALL) st = end(st, a.to, st.agg);
          else { const nc = c.slice(); nc[p] = a.to; st = Object.assign({}, st, { c0: nc[0], c1: nc[1], actor: o, nBets: st.nBets + 1, facing: true, lastInc: f(a.to - c[o]), agg: p }); }
        } else if (st.kind === 'chance') {
          if (!(isInt(k) && k >= 0 && k < 52) || used.has(k)) return { ok: false, reason: 'Card not available at step ' + i };
          used.add(k); hist.push({ chance: true, street: st.street + 1, card: k });
          st = { kind: 'player', street: st.street + 1, base: st.c0, c0: st.c0, c1: st.c0, actor: 0, nBets: 0, facing: false, lastInc: 0, prevAgg: st.agg, agg: -1 };
        } else return { ok: false, reason: 'Path goes past the end of the hand at step ' + i };
      }
      const acts = st.kind === 'player' ? huActions(g, st) : [];
      return { ok: true, kind: st.kind, street: st.street, actor: st.kind === 'player' ? st.actor : -1, facing: !!st.facing, pot: f(f(g.P0 + st.c0) + st.c1), c: [st.c0, st.c1], base: st.base,
        toCall: st.kind === 'player' ? f((st.actor === 0 ? st.c1 : st.c0) - (st.actor === 0 ? st.c0 : st.c1)) : 0, stack: [f(g.S - st.c0), f(g.S - st.c1)], nBets: st.nBets || 0, S: g.S, P0: g.P0,
        actions: acts.map((a, i) => ({ slot: i, kind: a.kind, name: A_NAME[a.kind], to: a.to, amt: f(a.to - st.base) })), history: hist, state: st };
    } catch (e) { return { ok: false, reason: 'emulation failed: ' + e.message }; }
  }

  // ------------------------------------------------------------------ options
  function checkCommon(dp, opts) {
    if (!isObj(dp) || dp.kind !== 'eightmax-workbench-decision-point' || dp.ok !== true || !isObj(dp.format) || !Array.isArray(dp.seats) || !Array.isArray(dp.history) || !isObj(dp.hero) || !isObj(dp.legal))
      refuse('invalid-decision-point', 'Not a valid decision point (kind eightmax-workbench-decision-point, ok:true)');
    if (!STREETS.includes(dp.street) || !Array.isArray(dp.board)) refuse('invalid-decision-point', 'street / board missing');
    if (!isObj(opts)) refuse('invalid-options', 'opts must be an object');
    const rs = opts.rootStreet === undefined ? 'auto' : opts.rootStreet;
    if (rs !== 'auto' && !STREETS.includes(rs)) refuse('invalid-options', 'opts.rootStreet is preflop, flop, turn, river or auto');
    const root = rs === 'auto' ? dp.street : rs;
    if (STREETS.indexOf(root) > STREETS.indexOf(dp.street)) refuse('unsupported-street-root', 'The root street ' + root + ' is after the decision street ' + dp.street);
    if (opts.route !== undefined && opts.route !== 'auto' && !ROUTES.includes(opts.route)) refuse('invalid-options', 'opts.route is auto, preflop-mccfr, mw-mccfr-postflop or hu-dcfr');
    if (opts.heroFloor !== undefined && !(fin(opts.heroFloor) && opts.heroFloor > 0 && opts.heroFloor <= 1)) refuse('invalid-options', 'opts.heroFloor is a number in (0, 1]');
    if (opts.features !== undefined && !isObj(opts.features)) refuse('invalid-options', 'opts.features is an object of engine capability flags');
    return root;
  }
  const featureMissing = (opts, name) => isObj(opts.features) && opts.features[name] === false;

  /** Route for a root street: preflop -> preflop-mccfr; postflop 2 live -> hu-dcfr; 3..6 -> mw-mccfr-postflop. */
  function routeOf(dp, root, opts) {
    if (root === 'preflop') return 'preflop-mccfr';
    const R = rootOf(dp, root), n = R.live.length;
    if (n < 2) refuse('no-decision', 'Fewer than two live seats at the start of the ' + root);
    if (n > MAX_POSTFLOP_SEATS) refuse('unsupported-players', n + ' live seats at the start of the ' + root + ' (a postflop root takes at most ' + MAX_POSTFLOP_SEATS + ')', { live: n });
    return n === 2 ? 'hu-dcfr' : 'mw-mccfr-postflop';
  }

  // ------------------------------------------------------------------ common postflop setup
  function postflopSetup(dp, root, opts, route) {
    const R = rootOf(dp, root), bb = R.bb, L = LEN[root], f0 = dp.format;
    const hero = R.live.find((x) => x.seat === dp.hero.seat);
    if (!hero) refuse('invalid-decision-point', 'The hero folded before the ' + root);
    if (!opts.ranges || !isObj(opts.ranges)) refuse('missing-ranges', 'A ' + root + ' root needs opts.ranges for every live seat (' + R.live.map((x) => x.position).join(', ') + ')');
    if (dp.board.length < L) refuse('invalid-decision-point', 'The decision point has fewer board cards than the root street needs');
    const payoff = opts.payoff === undefined ? 'chip' : opts.payoff;
    if (payoff !== 'chip') refuse('unsupported-payoff', 'A postflop root uses chip EV (payoff ' + payoff + ' is not translated for postflop roots)');
    const tc = dp.tournamentContext;
    if (tc !== null && tc !== undefined && isObj(tc)) for (const k of Object.keys(tc)) if (!['payouts', 'playersLeft', 'otherStacks'].includes(k)) refuse('unsupported-payoff', 'tournamentContext.' + k + ' is not supported');
    const assumptions = [];
    let rake = null;
    if (f0.classification === 'cash' && f0.rake && f0.rake.percent > 0) {
      const rate = f0.rake.percent / 100;
      if (!(rate > 0 && rate <= 0.25)) refuse('unsupported-cash-feature', 'Rake ' + f0.rake.percent + '% is outside the engine range (above 0, at most 25%)');
      const cbp = f0.rake.capsByPlayers, own = isObj(cbp) && Object.prototype.hasOwnProperty.call(cbp, String(f0.dealtIn)), capChips = own ? cbp[String(f0.dealtIn)] : f0.rake.cap;
      if (!(isInt(capChips) && capChips >= 0)) refuse('unsupported-cash-feature', 'The rake cap must be whole chips');
      rake = capChips > 0 ? { rate, cap: capChips / bb } : { rate };
      assumptions.push('rake ' + f0.rake.percent + '%' + (rake.cap ? ' capped at ' + rake.cap + ' bb' : ' uncapped') + ' of the whole pot (including the chips before the root), continuous (the Workbench rounds the rake down to whole chips)');
    }
    // antes: individual antes are side-pot layers in the Workbench ledger; common is exact only when every live seat paid the largest ante
    if (f0.anteType !== 'big-blind') {
      const maxAnte = Math.max(0, ...R.info.map((x) => x.ante)), short = R.live.filter((x) => x.ante < maxAnte);
      if (short.length) refuse('unsupported-ante-side-pot', 'Individual antes: ' + short.map((x) => x.position + ' paid an ante of ' + x.ante / bb + ' bb').join(', ') + ', less than the ' + maxAnte / bb + ' bb another seat paid; the Workbench layers antes into side pots, the postflop root keeps them in the common pot (only exact when every live seat paid the full ante)', { short: short.map((x) => ({ seat: x.seat, position: x.position, ante: x.ante })), maxAnte });
    }
    // dead money: antes + folded wagers (merged into common when <= every live prior: exact)
    const minPrior = Math.min(...R.live.map((x) => x.prior)), topPrior = Math.max(...R.live.map((x) => x.prior));
    let commonChips = R.anteChips; const folded = [], merged = [];
    for (const d of R.dead) {
      const w = d.prior; if (w <= 0) continue;
      if (w > topPrior) refuse('engine-rules-mismatch', 'A folded seat (' + d.position + ') put in more than any live seat before the ' + root);
      if (w <= minPrior) { commonChips += w; merged.push({ seat: d.seat, position: d.position, chips: w }); } else folded.push({ seat: d.seat, position: d.position, chips: w });
    }
    const priorChips = R.live.reduce((a, x) => a + x.prior, 0), foldedChips = folded.reduce((a, x) => a + x.chips, 0);
    const potChips = commonChips + priorChips + foldedChips;
    assumptions.push('postflop root at the ' + root + ': ' + R.live.length + ' live seats in postflop order ' + R.live.map((x) => x.position).join(', ') + '; pot at the root ' + potChips / bb + ' bb (antes ' + R.anteChips / bb + ' bb in the common pot: every live seat paid the full ante, so each is eligible for all of them; earlier wagers as prior)');
    if (merged.length) assumptions.push('folded wagers merged into the common pot (exact: each is at most every live seat\'s earlier contribution, so every live seat is eligible for it either way): ' + merged.map((m) => m.position + ' ' + m.chips / bb + ' bb').join(', '));
    if (folded.length) assumptions.push('folded wagers kept as side-pot layers (rules.folded): ' + folded.map((m) => m.position + ' ' + m.chips / bb + ' bb').join(', '));
    // ranges
    const boardRoot = dp.board.slice(0, L).map(cardIndex), heroCards = dp.hero.cards.map(cardIndex), heroCombo = comboId(Math.min(...heroCards), Math.max(...heroCards));
    const floor = opts.heroFloor === undefined ? HERO_FLOOR : opts.heroFloor;
    const ranges = R.live.map((x) => {
      const rg = rangeOf(opts.ranges[x.seat] !== undefined ? opts.ranges[x.seat] : opts.ranges[String(x.seat)], x.seat);
      const hl = handList(rg.weights, boardRoot, x.seat === dp.hero.seat ? heroCombo : null, floor);
      if (!hl.list.length) refuse('invalid-ranges', 'The range of ' + x.position + ' (seat ' + x.seat + ') has no weight on the board');
      const w = rg.weights.slice(); for (const id of Array.from({ length: 1326 }, (_, i) => i)) { const [a, b] = combos()[id]; if (boardRoot.includes(a) || boardRoot.includes(b)) w[id] = 0; }
      if (hl.floored) w[heroCombo] = hl.floored.used;
      const mass = hl.list.reduce((s, h) => s + h[3], 0);
      if (rg.source.kind === 'uniform') assumptions.push('assumption: uniform ranges (' + x.position + ', seat ' + x.seat + ')');
      if (hl.floored) assumptions.push('hero-hand-weight-floored ' + JSON.stringify({ original: hl.floored.original, used: hl.floored.used }) + ': the hero hand had ' + (hl.floored.original === 0 ? 'no weight' : 'a weight below ' + floor + ' x the mean weight') + ' in its range; it is kept at that floor so the hand has a strategy');
      return { tableSeat: x.seat, position: x.position, source: rg.source, list: hl.list, weights: w, mass, count: hl.list.length, heroFloored: hl.floored };
    });
    return { R, bb, L, hero, heroCards, heroCombo, boardRoot, commonChips, folded, merged, priorChips, potChips, ranges, rake, assumptions, payoff, route };
  }

  /** Recorded actions on streets >= root (table seats) and the hero's own recorded action. */
  function stepsFrom(dp, root) {
    const r = STREETS.indexOf(root);
    return dp.history.map((h, i) => Object.assign({ historyIndex: i }, h)).filter((h) => STREETS.indexOf(h.street) >= r);
  }

  // ------------------------------------------------------------------ multiway postflop route
  function menusFrom(opts, root) {
    const src = opts.menus === undefined ? {} : opts.menus;
    if (!isObj(src)) refuse('invalid-options', 'opts.menus is an object {flop, turn, river}');
    const out = {};
    for (const st of POSTFLOP_STREETS) {
      if (LEN[st] < LEN[root]) continue;
      const m = src[st] === undefined ? T5.DEFAULTS.menus[st] : src[st], d = T5.DEFAULTS.menus[st];
      if (!isObj(m)) refuse('invalid-options', 'opts.menus.' + st + ' is {cap, bets, raises}');
      const cap = m.cap === undefined ? d.cap : m.cap;
      if (!isInt(cap) || cap < 1 || cap > 8) refuse('invalid-options', 'opts.menus.' + st + '.cap is 1..8');
      const list = (name) => { const l = m[name] === undefined ? d[name] : m[name]; if (!Array.isArray(l) || l.length > 5) refuse('invalid-options', 'opts.menus.' + st + '.' + name + ' is at most 5 [kind, value]');
        return l.map((e) => { if (!Array.isArray(e) || e.length !== 2 || !isInt(e[0]) || e[0] < 0 || e[0] > 4 || !fin(e[1]) || e[1] < 0) refuse('invalid-options', 'opts.menus.' + st + '.' + name + ': [kind 0..4, value >= 0]'); return { kind: e[0], value: e[1], origin: 'menu' }; }); };
      out[st] = { cap, bets: list('bets'), raises: list('raises') };
    }
    return out;
  }
  function mwSpec(S, menus, opts) {
    const n = S.R.live.length, bb = S.bb, seed = opts.seed === undefined ? T5.DEFAULTS.seed : opts.seed, rng = opts.rng === undefined ? T5.DEFAULTS.rng : opts.rng, abstraction = opts.abstraction || 'compact';
    const sizes = {};
    for (const st of Object.keys(menus)) { const m = menus[st]; sizes[String(LEN[st])] = { cap: m.cap, bets: m.bets.map((e) => [e.kind, e.value]), raises: m.raises.map((e) => [e.kind, e.value]) }; }
    const z = () => new Array(n).fill(0);
    const spec = { protocol: 4, algorithm: 'external', engine: 'EightMax multiway', n, board: S.boardRoot.slice(), anteOf: z(), device: 'cpu', gpuMiB: 512,
      hands: S.ranges.map((r) => r.list.map((h) => h.slice())),
      rules: { stacks: S.R.live.map((x) => x.behind / bb), prior: S.R.live.map((x) => x.prior / bb), folded: S.folded.map((x) => x.chips / bb), common: S.commonChips / bb, pot0: S.potChips / bb,
        ownAnte: z(), posted: z(), open: new Array(n).fill(true), pre: false, shove: false, noLimp: false, sizes },
      batchDeals: opts.batchDeals === undefined ? 1 : opts.batchDeals, weighting: 'linear', regretMatching: 'standard', actionStreams: opts.actionStreams || 'shared', actionSeed: seed,
      state: { rng, actionRng: seed, iterations: 0, trainingDeals: 0, stateVisits: 0 } };
    if (abstraction !== 'exact') { spec.abstraction = abstraction; spec.groupKeys = { abstraction, small: new Array(n).fill(false) }; }
    if (S.rake) { spec.protocol = 5; spec.baseProtocol = 4; spec.cash = { model: 'cash-5.20-v1', rake: S.rake.cap !== undefined ? { rate: S.rake.rate, cap: S.rake.cap } : { rate: S.rake.rate } }; }
    return spec;
  }
  /** The engine size that puts `target` at node em (535 sizeFor, postflop). */
  function sizeForMW(em, target) {
    const p = em.actor, remaining = em.behind[p] + em.put[p];
    if (Math.abs(target - remaining) <= TOL) return { kind: 0, value: 0 };
    if (!em.facing) return { kind: 2, value: (target - em.price) / em.pot };
    return { kind: 3, value: target / em.price };
  }
  function translateMW(dp, root, opts, S) {
    const menus = menusFrom(opts, root), steps = stepsFrom(dp, root), changes = [], bb = S.bb;
    const engineOf = (seat) => S.R.live.findIndex((x) => x.seat === seat);
    const L = S.L, extraBoard = dp.board.slice(L).map(cardIndex);
    const heroRec = dp.recordedAction && opts.includeHeroAction !== false ? dp.recordedAction : null;
    const items = steps.map((h) => ({ step: h, hero: false })).concat([{ hero: true }]);
    let spec = null, res = null;
    for (let guard = 0; guard < 80 && !res; guard++) {
      spec = mwSpec(S, menus, opts);
      const path = []; let need = null; const out = [];
      for (let i = 0; i < items.length && !need; i++) {
        const it = items[i], em = T5.emulate(spec, path);
        if (!em.ok) refuse('engine-rules-mismatch', 'Emulation failed: ' + em.reason);
        const want = it.hero ? dp.street : it.step.street, wantE = it.hero ? engineOf(dp.hero.seat) : engineOf(it.step.seat);
        if (em.kind !== 'decision') refuse(it.hero ? 'no-decision' : 'engine-rules-mismatch', 'The engine reaches a ' + em.kind + ' node before ' + (it.hero ? 'the hero decision' : 'step ' + i + ' (' + it.step.position + ' ' + it.step.type + ')'), { step: i });
        if (em.street !== want || em.actor !== wantE) refuse('engine-rules-mismatch', 'The engine has engine seat ' + em.actor + ' to act on the ' + em.street + ' where the record has ' + (it.hero ? dp.hero.position : it.step.position) + ' (engine seat ' + wantE + ') on the ' + want, { step: i });
        const type = it.hero ? (heroRec ? heroRec.type : null) : it.step.type;
        const toChips = it.hero ? (heroRec && (heroRec.type === 'raise' || heroRec.type === 'call') ? heroRec.to : null) : it.step.to;
        const target = toChips === null || toChips === undefined ? null : toChips / bb;
        let slot = null;
        const raiseSlot0 = em.facing ? 2 : 1;
        if (type === 'fold') { if (!em.facing) refuse('engine-rules-mismatch', 'A fold where the engine has nothing to call', { step: i }); slot = 0; }
        else if (type === 'check') { if (em.facing) refuse('engine-rules-mismatch', 'A check where the engine has a bet to call', { step: i }); slot = 0; }
        else if (type === 'call') { if (!em.facing || Math.abs(em.actions[1].to - target) > TOL) refuse('engine-rules-mismatch', 'The engine calls to ' + (em.actions[1] ? em.actions[1].to : '-') + ' bb where the record calls to ' + target + ' bb', { step: i }); slot = 1; }
        else if (type === 'raise') {
          for (let j = raiseSlot0; j < em.actions.length; j++) if (Math.abs(em.actions[j].to - target) <= TOL) { slot = j; break; }
          if (slot === null) {
            const street = em.street, row = menus[street], cap = row.cap;
            if (em.count >= cap) { if (cap >= 8) { if (it.hero) slot = -1; else refuse('unsupported-size', 'More than 8 raises on the ' + street, { step: i }); } else need = { cap: { street, value: em.count + 1 }, step: i }; }
            else need = { size: { street, which: em.facing ? 'raises' : 'bets', size: sizeForMW(em, target), target, em, path: path.slice() }, step: i, hero: it.hero };
          }
        }
        if (need) break;
        if (it.hero) {
          // the hero may raise in the Workbench: give the hero the raise options a cap would cut (only when raising the cap adds one)
          const row = menus[em.street];
          if (dp.legal.canRaise && em.count >= row.cap && row.cap < 8 && !em.actions.slice(raiseSlot0).length) {
            const trial = clone(menus); trial[em.street].cap = em.count + 1;
            const em2 = T5.emulate(mwSpec(S, trial, opts), path);
            if (em2.ok && em2.actions.length > em.actions.length) { need = { cap: { street: em.street, value: em.count + 1 }, step: i }; break; }
          }
          res = { em, heroSlot: slot, path, steps: out };
          break;
        }
        out.push({ historyIndex: it.step.historyIndex, street: it.step.street, tableSeat: it.step.seat, engineSeat: wantE, position: it.step.position, type: it.step.type, toChips: toChips === undefined ? null : toChips, toBB: target, slot, engineTo: em.actions[slot].to });
        path.push(slot);
      }
      if (res) break;
      if (!need) refuse('engine-rules-mismatch', 'The path does not reach the hero decision');
      if (need.cap) { menus[need.cap.street].cap = need.cap.value; changes.push({ change: 'cap', street: need.cap.street, value: need.cap.value }); continue; }
      const nd = need.size, list = menus[nd.street][nd.which];
      const entry = { kind: nd.size.kind, value: nd.size.value, origin: 'recorded' };
      // an unused menu size within one chip of the recorded size at this node is replaced by it (one Workbench action)
      const near = nd.em.actions.slice(nd.em.facing ? 2 : 1).filter((a) => Math.abs(a.to - nd.target) * bb < 1 && Math.abs(a.to - nd.target) > TOL);
      for (const a of near) {
        for (let j = list.length - 1; j >= 0; j--) {
          if (list[j].origin !== 'menu' || list[j].kind === 0) continue;
          const trial = clone(menus); trial[nd.street][nd.which].splice(j, 1);
          const em2 = T5.emulate(mwSpec(S, trial, opts), nd.path);
          if (em2.ok && !em2.actions.some((b) => Math.abs(b.to - a.to) <= TOL) && prefixOk(S, trial, opts, items, need.step, engineOf, bb)) { changes.push({ change: 'replace', street: nd.street, which: nd.which, kind: list[j].kind, value: list[j].value, target: nd.target, step: need.step }); list.splice(j, 1); break; }
        }
      }
      if (list.length >= 5) {
        let drop = -1;
        for (let j = list.length - 1; j >= 0 && drop < 0; j--) {
          if (list[j].origin !== 'menu' || list[j].kind === 0) continue;
          const trial = clone(menus); trial[nd.street][nd.which].splice(j, 1);
          if (prefixOk(S, trial, opts, items, need.step, engineOf, bb)) drop = j;
        }
        if (drop < 0) refuse('unsupported-size', 'The ' + nd.street + ' ' + nd.which + ' list already holds 5 sizes the line needs', { step: need.step });
        changes.push({ change: 'drop', street: nd.street, which: nd.which, kind: list[drop].kind, value: list[drop].value }); list.splice(drop, 1);
      }
      list.push(entry);
      changes.push({ change: 'add', street: nd.street, which: nd.which, kind: entry.kind, value: entry.value, target: nd.target, step: need.step });
      const em3 = T5.emulate(mwSpec(S, menus, opts), nd.path);
      if (!(em3.ok && em3.actions.some((b) => Math.abs(b.to - nd.target) <= TOL))) {
        if (entry.kind !== 4) { entry.kind = 4; entry.value = nd.target; const c = changes[changes.length - 1]; c.kind = 4; c.value = nd.target; }
        const em4 = T5.emulate(mwSpec(S, menus, opts), nd.path);
        if (!(em4.ok && em4.actions.some((b) => Math.abs(b.to - nd.target) <= TOL))) {
          if (need.hero) { list.pop(); changes.pop(); changes.push({ change: 'hero-size-not-in-tree', street: nd.street, target: nd.target }); res = null; opts = Object.assign({}, opts, { includeHeroAction: false }); return translateMW(dp, root, opts, S); }
          refuse('unsupported-size', 'The engine offers no raise to ' + nd.target + ' bb at step ' + need.step + ' (no opponent can respond, or not reopened)', { step: need.step });
        }
      }
    }
    if (!res) refuse('unsupported-size', 'The size search did not settle');
    spec = mwSpec(S, menus, opts);
    const em = res.em, heroE = engineOf(dp.hero.seat);
    // expected node, cross-checked with the decision point (Workbench amounts)
    const expected = { actor: heroE, street: dp.street, pot: em.pot, price: em.price, toCall: em.price - em.put[heroE], behind: em.behind.slice(), committed: em.committed.slice(), prior: spec.rules.prior.slice(),
      board: dp.board.map(cardIndex), actions: em.actions.map((a) => ({ slot: a.slot, kind: a.kind, to: a.to })) };
    const near = (a, b) => Math.abs(a - b) <= TOL, mism = [];
    if (!near(expected.pot, dp.pot / bb)) mism.push('pot ' + expected.pot + ' bb vs ' + dp.pot / bb);
    if (!near(expected.price, dp.currentBet / bb)) mism.push('price ' + expected.price + ' bb vs ' + dp.currentBet / bb);
    if (!near(expected.toCall, dp.legal.toCall / bb)) mism.push('to call ' + expected.toCall + ' vs ' + dp.legal.toCall / bb);
    S.R.live.forEach((x, e) => {
      const s = dp.seats.find((y) => y.seat === x.seat);
      if (!near(expected.behind[e], s.stack / bb)) mism.push(x.position + ' behind ' + expected.behind[e] + ' vs ' + s.stack / bb);
      if (!near(expected.committed[e] + expected.prior[e], (s.committed - s.ante) / bb)) mism.push(x.position + ' committed ' + (expected.committed[e] + expected.prior[e]) + ' vs ' + (s.committed - s.ante) / bb);
      if ((s.status === 'folded') !== !em.live[e]) mism.push(x.position + ' live ' + em.live[e] + ' vs ' + s.status);
    });
    if (mism.length) refuse('engine-rules-mismatch', 'The engine node differs from the decision point: ' + mism.slice(0, 4).join('; '), { mismatches: mism });
    const rangeIndex = S.ranges[heroE].list.findIndex((h) => h[0] === S.heroCombo);
    const node = { path: res.path.slice(), board: extraBoard.slice(), rangeSeat: heroE, offset: rangeIndex, limit: 1 };
    const evo = Object.assign({}, T5.DEFAULTS.ev, opts.ev || {});
    const ev = { path: res.path.slice(), board: extraBoard.slice(), hands: [rangeIndex], policy: 'average', method: evo.method, samples: evo.samples, seed: evo.seed, timeLimitMs: evo.timeLimitMs };
    const ra = dp.recordedAction; let recordedAction = null;
    if (ra) {
      const tBB = ra.to === null || ra.to === undefined ? null : ra.to / bb; let slot = null;
      if (ra.type === 'fold' && em.facing) slot = 0; else if (ra.type === 'check' && !em.facing) slot = 0; else if (ra.type === 'call' && em.facing && near(em.actions[1].to, tBB)) slot = 1;
      else if (ra.type === 'raise') for (let j = em.facing ? 2 : 1; j < em.actions.length; j++) if (near(em.actions[j].to, tBB)) { slot = j; break; }
      recordedAction = { type: ra.type, toChips: ra.to === undefined ? null : ra.to, toBB: tBB, slot, inTree: slot !== null };
    }
    // street boundaries along the path (for range propagation): the slots of each street and the cards that follow it
    const streets = []; for (const st of POSTFLOP_STREETS) { if (LEN[st] < S.L || LEN[st] > LEN[dp.street]) continue; const idx = res.steps.map((x, i) => (x.street === st ? i : -1)).filter((i) => i >= 0);
      streets.push({ street: st, pathFrom: idx.length ? idx[0] : null, pathTo: idx.length ? idx[idx.length - 1] + 1 : null, boardAfter: dp.board.slice(0, LEN[st]).map(cardIndex) }); }
    const menusOut = {}; for (const st of Object.keys(menus)) menusOut[st] = { cap: menus[st].cap, bets: menus[st].bets.map((e) => ({ kind: e.kind, value: e.value, origin: e.origin })), raises: menus[st].raises.map((e) => ({ kind: e.kind, value: e.value, origin: e.origin })) };
    const tree = changes.map((c) => (c.change === 'add' ? 'recorded size added to the tree: ' + c.street + ' ' + (c.which === 'bets' ? 'bet' : 'raise') + ' [' + c.kind + ', ' + c.value + '] (to ' + c.target + ' bb)' : c.change === 'cap' ? 'raise cap on the ' + c.street + ' set to ' + c.value : c.change === 'replace' ? 'menu size replaced by the recorded size: ' + c.street + ' [' + c.kind + ', ' + c.value + ']' : c.change === 'drop' ? 'menu size dropped to make room: ' + c.street + ' [' + c.kind + ', ' + c.value + ']' : c.change));
    return {
      ok: true, version: VERSION, route: 'mw-mccfr-postflop', rootStreet: root, engine: ENGINE_MW, spec, specCanonical: T5.canonicalJSON(spec), node, ev, heroComboId: S.heroCombo, heroRangeIndex: rangeIndex,
      liveSeats: S.R.live.map((x, e) => ({ engineSeat: e, tableSeat: x.seat, position: x.position })), expected, steps: res.steps, streets, recordedAction, menus: menusOut, changes,
      ranges: S.ranges.map((r, e) => ({ engineSeat: e, tableSeat: r.tableSeat, position: r.position, source: r.source, count: r.count, mass: r.mass, heroFloored: r.heroFloored })),
      model: { rootAt: { street: root, boardCards: S.L }, deadMoney: { anteChips: S.R.anteChips, commonBB: S.commonChips / bb, merged: S.merged, folded: S.folded }, potAtRootBB: S.potChips / bb,
        assumptions: S.assumptions.concat(['every live seat plays its given range (weighted); abstraction ' + (opts.abstraction || 'compact') + ' (grouped hands share one strategy row; EVs use the real cards)', 'side pots and all-in seats as the engine computes them from prior + street contributions (an all-in seat stays live)'], tree),
        payoff: S.rake ? 'chip-after-rake' : 'chip', protocol: spec.protocol, chipsPerBB: bb, abstraction: opts.abstraction || 'compact' },
    };
  }
  /** Do steps 0..upTo-1 still match the tree with these menus? */
  function prefixOk(S, menus, opts, items, upTo, engineOf, bb) {
    const spec = mwSpec(S, menus, opts), path = [];
    for (let i = 0; i < upTo; i++) {
      const it = items[i]; if (it.hero) return true;
      const em = T5.emulate(spec, path); if (!em.ok || em.kind !== 'decision' || em.actor !== engineOf(it.step.seat)) return false;
      const t = it.step.type, target = it.step.to === null || it.step.to === undefined ? null : it.step.to / bb; let slot = -1;
      if (t === 'fold' || t === 'check') slot = 0; else if (t === 'call') slot = 1; else for (let j = em.facing ? 2 : 1; j < em.actions.length; j++) if (Math.abs(em.actions[j].to - target) <= TOL) { slot = j; break; }
      if (slot < 0 || slot >= em.actions.length) return false;
      path.push(slot);
    }
    return true;
  }

  // ------------------------------------------------------------------ heads-up DCFR route
  const fmtNum = (x) => { const s = String(Number(x.toPrecision(12))); return s; };
  function huSizesFrom(opts) {
    const src = opts.huSizes === undefined ? {} : opts.huSizes;
    if (!isObj(src)) refuse('invalid-options', 'opts.huSizes is {flop|turn|river: {bet, raise}} with cfg.c size strings');
    const out = { bet: [], raise: [] };
    POSTFLOP_STREETS.forEach((st, s) => {
      const d = HU_DEFAULT_SIZES[st], m = src[st] === undefined ? {} : src[st];
      if (!isObj(m)) refuse('invalid-options', 'opts.huSizes.' + st + ' is {bet, raise}');
      const bet = m.bet === undefined ? d.bet : m.bet, raise = m.raise === undefined ? d.raise : m.raise;
      if (!parseSizes(bet, false) || !parseSizes(raise, true)) refuse('invalid-options', 'opts.huSizes.' + st + ': size strings as cfg.c reads them ("33,66,a", "3x,a")');
      const toks = (t) => t.split(/[ ,;\t]+/).filter((x) => x.length).map((x) => ({ text: x, origin: 'menu' }));
      out.bet[s] = [toks(bet), toks(bet)]; out.raise[s] = [toks(raise), toks(raise)];
    });
    return out;
  }
  function huCfg(S, sz, maxBets, opts) {
    const bb = S.bb, live = S.R.live, eff = Math.min(live[0].behind, live[1].behind);
    const cfg = { board: S.boardRoot.slice(), pot: S.potChips / bb, stack: eff / bb, ranges: [S.ranges[0].weights.slice(), S.ranges[1].weights.slice()],
      sizes: { bet: sz.bet.map((r) => r.map((l) => l.map((t) => t.text).join(','))), raise: sz.raise.map((r) => r.map((l) => l.map((t) => t.text).join(','))) },
      maxBets, forceAllin: opts.forceAllin === undefined ? HU_DEFAULTS.forceAllin : opts.forceAllin, gpu: opts.gpu === true ? 1 : 0 };
    if (S.rake) cfg.rake = S.rake.cap !== undefined ? { rate: S.rake.rate, cap: S.rake.cap } : { rate: S.rake.rate };
    return cfg;
  }
  function translateHU(dp, root, opts, S) {
    const bb = S.bb, live = S.R.live;
    if (live[0].prior !== live[1].prior) refuse('engine-rules-mismatch', 'The two live seats put in different amounts before the ' + root + ' (one is all-in): no heads-up decision');
    const effChips = Math.min(live[0].behind, live[1].behind);
    if (!(effChips > 0)) refuse('no-decision', 'A live seat is all-in at the start of the ' + root + ': nobody acts');
    if (opts.forceAllin !== undefined && !(fin(opts.forceAllin) && opts.forceAllin >= 0 && opts.forceAllin <= 1)) refuse('invalid-options', 'opts.forceAllin is 0..1');
    let maxBets = opts.maxBets === undefined ? HU_DEFAULTS.maxBets : opts.maxBets;
    if (!(isInt(maxBets) && maxBets >= 1 && maxBets <= 8)) refuse('invalid-options', 'opts.maxBets is 1..8');
    const sz = huSizesFrom(opts), changes = [], steps = stepsFrom(dp, root), sideOf = (seat) => live.findIndex((x) => x.seat === seat);
    const heroSide = sideOf(dp.hero.seat), heroRec = dp.recordedAction && opts.includeHeroAction !== false ? dp.recordedAction : null;
    const boardAll = dp.board.map(cardIndex), effBB = effChips / bb;
    let res = null, includeHero = !!heroRec;
    for (let guard = 0; guard < 80 && !res; guard++) {
      const cfg = huCfg(S, sz, maxBets, opts), path = [], out = []; let need = null, lastStreet = STREETS.indexOf(root);
      const items = steps.map((h) => ({ step: h })).concat([{ hero: true }]);
      for (let i = 0; i < items.length && !need; i++) {
        const it = items[i], street = it.hero ? dp.street : it.step.street, si = STREETS.indexOf(street);
        // chance cards between streets
        let em = huEmulate(cfg, path);
        if (!em.ok) refuse('engine-rules-mismatch', 'DCFR emulation failed: ' + em.reason);
        while (em.kind === 'chance' && lastStreet < si) { lastStreet++; path.push(boardAll[LEN[STREETS[lastStreet]] - 1]); em = huEmulate(cfg, path); if (!em.ok) refuse('engine-rules-mismatch', 'DCFR emulation failed: ' + em.reason); }
        if (em.kind !== 'player') refuse(it.hero ? 'no-decision' : 'engine-rules-mismatch', 'The DCFR tree reaches a ' + em.kind + ' node before ' + (it.hero ? 'the hero decision' : 'step ' + i), { step: i });
        const wantSide = it.hero ? heroSide : sideOf(it.step.seat);
        if (em.street !== si - 1 || em.actor !== wantSide) refuse('engine-rules-mismatch', 'The DCFR tree has player ' + em.actor + ' on street ' + em.street + ' where the record has ' + (it.hero ? dp.hero.position : it.step.position), { step: i });
        if (it.hero) { res = { em, path, steps: out, cfg }; if (includeHero) { /* the hero's own recorded size: added below like a step */ } }
        const rec = it.hero ? (includeHero ? heroRec : null) : it.step;
        if (!rec) break;
        const type = rec.type, W = rec.to === null || rec.to === undefined ? null : rec.to / bb;
        let target = W === null ? null : f(em.base) + W, kindWanted = type;
        if (type === 'raise' && target >= effBB - DCFR_TOL) { target = em.S; kindWanted = 'all-in'; }
        if (type === 'call' && target > effBB) target = effBB;
        let slot = null;
        const acts = em.actions;
        if (type === 'fold') slot = acts.findIndex((a) => a.kind === A.FOLD);
        else if (type === 'check') slot = acts.findIndex((a) => a.kind === A.CHECK);
        else if (type === 'call') { slot = acts.findIndex((a) => a.kind === A.CALL); if (slot >= 0 && Math.abs(acts[slot].to - target) > DCFR_TOL) refuse('engine-rules-mismatch', 'The DCFR call is to ' + acts[slot].to + ' bb, the record calls to ' + target + ' bb', { step: i }); }
        else {
          slot = acts.findIndex((a) => a.kind >= A.BET && Math.abs(a.to - target) <= DCFR_TOL);
          if (slot < 0) {
            const facing = em.facing, s = em.street, p = em.actor;
            if (em.nBets >= maxBets) { if (maxBets >= 8) { if (it.hero) { includeHero = false; res = null; need = { retry: true }; break; } refuse('unsupported-size', 'More than 8 bets on a street', { step: i }); } need = { maxBets: em.nBets + 1, step: i }; break; }
            let text = null;
            if (kindWanted === 'all-in') text = 'a';
            else if (!facing) { const pct = 100 * W / em.pot; if (!(pct > 0) || pct > 2000) { if (it.hero) { includeHero = false; res = null; need = { retry: true }; break; } refuse('unsupported-size', 'A bet of ' + W + ' bb is ' + pct + '% of the pot (cfg.c takes up to 2000%)', { step: i }); } text = fmtNum(pct); }
            else {
              const opp = f(em.c[1 - p] - em.base), m = W / opp;
              if (m >= 1.5 && m <= 20) text = fmtNum(m) + 'x';
              else { const pct = 100 * (target - em.c[1 - p]) / (em.pot + em.toCall); if (!(pct > 0) || pct > 2000) { if (it.hero) { includeHero = false; res = null; need = { retry: true }; break; } refuse('unsupported-size', 'The raise to ' + W + ' bb cannot be written as a cfg.c size', { step: i }); } text = fmtNum(pct); }
            }
            need = { add: { which: facing ? 'raise' : 'bet', s, p, text, target, kind: kindWanted }, step: i, hero: !!it.hero };
            break;
          }
        }
        if (slot < 0) refuse('engine-rules-mismatch', 'The DCFR tree has no ' + type + ' at step ' + i, { step: i });
        if (it.hero) { res.heroSlot = slot; break; }
        out.push({ historyIndex: rec.historyIndex, street: rec.street, tableSeat: rec.seat, side: wantSide, position: rec.position, type: rec.type, toChips: rec.to === undefined ? null : rec.to, toBB: W,
          slot, pathIndex: path.length, engineTo: acts[slot].to, engineAmt: acts[slot].amt, kind: A_NAME[acts[slot].kind] });
        path.push(slot);
      }
      if (res && !need) break;
      if (need && need.retry) continue;
      if (!need) refuse('engine-rules-mismatch', 'The path does not reach the hero decision');
      res = null;
      if (need.maxBets) { maxBets = need.maxBets; changes.push({ change: 'maxBets', value: maxBets }); continue; }
      const a = need.add, list = sz[a.which][a.s][a.p];
      if (list.some((t) => t.text === a.text)) {
        if (need.hero) { includeHero = false; changes.push({ change: 'hero-size-not-in-tree', street: POSTFLOP_STREETS[a.s], target: a.target }); continue; }
        refuse('unsupported-size', 'The size ' + a.text + ' is in the ' + POSTFLOP_STREETS[a.s] + ' list but the tree does not reach ' + a.target + ' bb exactly (float32 / minimum rules)', { step: need.step });
      }
      if (list.length >= 8) {
        const j = list.map((t, k) => (t.origin === 'menu' && t.text !== 'a' ? k : -1)).filter((k) => k >= 0).pop();
        if (j === undefined) refuse('unsupported-size', 'The ' + POSTFLOP_STREETS[a.s] + ' ' + a.which + ' list already holds 8 sizes', { step: need.step });
        changes.push({ change: 'drop', street: POSTFLOP_STREETS[a.s], which: a.which, player: a.p, text: list[j].text }); list.splice(j, 1);
      }
      list.push({ text: a.text, origin: 'recorded' });
      changes.push({ change: 'add', street: POSTFLOP_STREETS[a.s], which: a.which, player: a.p === 0 ? 'OOP' : 'IP', text: a.text, target: a.target, step: need.step, hero: need.hero });
    }
    if (!res) refuse('unsupported-size', 'The size search did not settle');
    const cfg = huCfg(S, sz, maxBets, opts), em = res.em;
    const near = (a, b) => Math.abs(a - b) <= DCFR_TOL, mism = [];
    // cross-check with the decision point (Workbench chips; the DCFR tree uses the effective stack)
    const hero = dp.seats.find((y) => y.seat === dp.hero.seat), opp = dp.seats.find((y) => y.seat === live[1 - heroSide].seat);
    const streetStart = em.base, heroStreet = f(em.c[heroSide] - streetStart), oppStreet = f(em.c[1 - heroSide] - streetStart);
    const oppStreetWB = opp.streetBet / bb, excess = Math.max(0, oppStreetWB - oppStreet);   // an uncalled amount above the effective stack
    if (!near(em.pot, dp.pot / bb - excess)) mism.push('pot ' + em.pot + ' bb vs ' + (dp.pot / bb - excess) + ' (Workbench pot ' + dp.pot / bb + ' minus the uncallable excess ' + excess + ')');
    if (!near(heroStreet, hero.streetBet / bb)) mism.push('hero street wager ' + heroStreet + ' vs ' + hero.streetBet / bb);
    if (!near(em.toCall, Math.min(dp.legal.toCall, dp.legal.callAmount) / bb)) mism.push('to call ' + em.toCall + ' vs ' + Math.min(dp.legal.toCall, dp.legal.callAmount) / bb);
    const heroRoot = live[heroSide].behind;   // the hero's chips behind at the root; the tree gives it the effective stack
    if (!near(em.stack[heroSide], (hero.stack - (heroRoot - effChips)) / bb)) mism.push('hero behind ' + em.stack[heroSide] + ' bb (effective) vs ' + (hero.stack - (heroRoot - effChips)) / bb);
    if (mism.length) refuse('engine-rules-mismatch', 'The DCFR node differs from the decision point: ' + mism.slice(0, 4).join('; '), { mismatches: mism });
    const heroList = S.ranges[heroSide].list, heroIndex = heroList.findIndex((h) => h[0] === S.heroCombo);
    const expected = { player: heroSide, street: em.street, pot: em.pot, c: em.c.slice(), toCall: em.toCall, stack: em.stack.slice(), board: dp.board.map(cardIndex), uncalledExcessBB: excess, heroExtraBB: (heroRoot - effChips) / bb,
      actions: em.actions.map((a) => ({ slot: a.slot, kind: a.kind, name: a.name, to: a.to, amt: a.amt })) };
    const ra = dp.recordedAction; let recordedAction = null;
    if (ra) recordedAction = { type: ra.type, toChips: ra.to === undefined ? null : ra.to, toBB: ra.to === null || ra.to === undefined ? null : ra.to / bb, slot: res.heroSlot === undefined || res.heroSlot < 0 ? null : res.heroSlot, inTree: res.heroSlot !== undefined && res.heroSlot >= 0 };
    const streets = []; for (const st of POSTFLOP_STREETS) { if (LEN[st] < S.L || LEN[st] > LEN[dp.street]) continue; const idx = res.steps.filter((x) => x.street === st);
      streets.push({ street: st, actions: idx.map((x) => ({ pathIndex: x.pathIndex, side: x.side, slot: x.slot })), nextCard: LEN[st] < 5 && LEN[st] < LEN[dp.street] ? boardAll[LEN[st]] : null }); }
    const tree = changes.map((c) => (c.change === 'add' ? 'recorded size added to the tree: ' + c.street + ' ' + c.player + ' ' + c.which + ' "' + c.text + '" (to ' + c.target + ' bb since the root)' : c.change === 'maxBets' ? 'maxBets raised to ' + c.value + ' to reach the recorded line' : c.change === 'drop' ? 'size dropped to make room: ' + c.street + ' ' + c.which + ' "' + c.text + '"' : c.change));
    const assumptions = S.assumptions.concat([
      'heads-up DCFR (solver.c): OOP = ' + live[0].position + ' (seat ' + live[0].seat + '), IP = ' + live[1].position + ' (seat ' + live[1].seat + '); effective stack ' + effBB + ' bb (' + (live[0].behind === live[1].behind ? 'equal stacks' : 'the larger stack\'s extra chips cannot be won or lost') + ')',
      'bet-size abstraction: flop ' + cfg.sizes.bet[0].join(' / ') + ' bets, ' + cfg.sizes.raise[0].join(' / ') + ' raises; turn ' + cfg.sizes.bet[1].join(' / ') + ' / ' + cfg.sizes.raise[1].join(' / ') + '; river ' + cfg.sizes.bet[2].join(' / ') + ' / ' + cfg.sizes.raise[2].join(' / ') + '; maxBets ' + maxBets + ' per street; forceAllin ' + cfg.forceAllin,
      'every combo of both ranges keeps its own strategy (no card abstraction); amounts in float32 (compared within ' + DCFR_TOL + ' bb)']).concat(tree);
    return {
      ok: true, version: VERSION, route: 'hu-dcfr', rootStreet: root, engine: ENGINE_HU, cfg, cfgCanonical: T5.canonicalJSON(cfg), node: { path: res.path.slice() }, heroComboId: S.heroCombo, heroRangeIndex: heroIndex, heroSide,
      liveSeats: live.map((x, e) => ({ side: e, sideName: e === 0 ? 'OOP' : 'IP', tableSeat: x.seat, position: x.position })), expected, steps: res.steps, streets, recordedAction, sizes: clone(sz), maxBets, changes,
      effectiveStackBB: effBB, ranges: S.ranges.map((r, e) => ({ side: e, tableSeat: r.tableSeat, position: r.position, source: r.source, count: r.count, mass: r.mass, heroFloored: r.heroFloored })),
      model: { rootAt: { street: root, boardCards: S.L }, deadMoney: { anteChips: S.R.anteChips, merged: S.merged, folded: S.folded }, potAtRootBB: S.potChips / bb, effectiveStackBB: effBB, assumptions, payoff: S.rake ? 'chip-after-rake' : 'chip', chipsPerBB: bb, tolerance: DCFR_TOL },
    };
  }

  // ------------------------------------------------------------------ entry
  function translateInner(dp, opts) {
    const root = checkCommon(dp, opts);
    let route = opts.route === undefined || opts.route === 'auto' ? routeOf(dp, root, opts) : opts.route;
    if (route === 'preflop-mccfr') {
      if (root !== 'preflop') refuse('invalid-route', 'preflop-mccfr needs rootStreet preflop');
      const o = Object.assign({}, opts); delete o.rootStreet; delete o.route; delete o.ranges; delete o.heroFloor; delete o.features; delete o.huSizes;
      const tr = T5.translate(dp, o);
      if (!tr.ok) return tr;
      return Object.assign({}, tr, { route, rootStreet: 'preflop', version536: VERSION });
    }
    if (root === 'preflop') refuse('invalid-route', route + ' needs a postflop root street');
    const auto = routeOf(dp, root, opts);
    if (route === 'hu-dcfr' && auto !== 'hu-dcfr') refuse('invalid-route', 'hu-dcfr needs exactly 2 live seats at the start of the ' + root);
    if (route === 'hu-dcfr' && featureMissing(opts, 'huSolver')) refuse('engine-feature-missing', 'The engine has no heads-up DCFR solver (capabilities.huSolver): the hu-dcfr route is not used, and nothing is approximated silently');
    if (route === 'mw-mccfr-postflop' && (featureMissing(opts, 'postflopRoot') || featureMissing(opts, 'weightedRanges'))) refuse('engine-feature-missing', 'The engine has no postflop roots with weighted ranges');
    const S = postflopSetup(dp, root, opts, route);
    if (route === 'mw-mccfr-postflop' && auto === 'hu-dcfr') S.assumptions.push('heads-up decision solved by the multiway MCCFR engine (opts.route mw-mccfr-postflop): labelled; the heads-up route is the DCFR solver');
    return route === 'hu-dcfr' ? translateHU(dp, root, opts, S) : translateMW(dp, root, opts, S);
  }
  function translate536(dp, opts) {
    try { return translateInner(dp, opts || {}); }
    catch (e) { if (e instanceof Refusal) return { ok: false, code: e.code, reason: e.message, details: e.details }; return { ok: false, code: 'invalid-decision-point', reason: 'Translation error: ' + (e && e.message ? e.message : String(e)), details: null }; }
  }

  // ------------------------------------------------------------------ engine output checks
  /** checkNode for postflop roots. mw: the mwcli --node answer (actor, street, pot, price, behind, committed, prior, board, history, actions,
   *  hero item); hu: the --hu-node (node_info) answer (type, player, street, pot, c, toCall, board, line, actions, hero combo in the range). */
  function checkNode536(tr, out, opts) {
    const problems = [], bad = (code, message) => problems.push({ code, message }), o = opts || {};
    try {
      if (!tr || tr.ok !== true) return { ok: false, problems: [{ code: 'no-translation', message: 'translation is not ok' }] };
      if (tr.route === 'preflop-mccfr') return T5.checkNode(tr, out, o);
      if (!isObj(out)) return { ok: false, problems: [{ code: 'node-missing', message: 'no node output' }] };
      const x = tr.expected;
      if (tr.route === 'mw-mccfr-postflop') {
        const n = out.node, near = (a, b) => fin(a) && fin(b) && Math.abs(a - b) <= TOL;
        if (!isObj(n)) return { ok: false, problems: [{ code: 'node-missing', message: 'no node in the output' }] };
        if (n.kind !== 'decision') bad('node-kind', 'node.kind ' + n.kind);
        if (n.actor !== x.actor) bad('node-actor', 'actor ' + n.actor + ' expected ' + x.actor);
        if (n.street !== x.street) bad('node-street', 'street ' + n.street + ' expected ' + x.street);
        if (!near(n.pot, x.pot)) bad('node-pot', 'pot ' + n.pot + ' expected ' + x.pot);
        if (!near(n.price, x.price)) bad('node-price', 'price ' + n.price + ' expected ' + x.price);
        for (const k of ['behind', 'committed', 'prior']) if (!Array.isArray(n[k]) || n[k].length !== x[k].length || n[k].some((v, i) => !near(v, x[k][i]))) bad('node-' + k, k + ' ' + JSON.stringify(n[k]) + ' expected ' + JSON.stringify(x[k]));
        if (JSON.stringify(n.board) !== JSON.stringify(x.board)) bad('node-board', 'board ' + JSON.stringify(n.board) + ' expected ' + JSON.stringify(x.board));
        const acts = Array.isArray(out.actions) ? out.actions : [];
        if (acts.length !== x.actions.length || acts.some((a, i) => a.slot !== i || !near(a.to, x.actions[i].to))) bad('node-actions', 'actions ' + JSON.stringify(acts.map((a) => [a.slot, a.to])) + ' expected ' + JSON.stringify(x.actions.map((a) => [a.slot, a.to])));
        const hist = (Array.isArray(out.history) ? out.history : []).filter((h) => !h.chance);
        if (hist.length !== tr.steps.length) bad('history-length', 'history has ' + hist.length + ' decisions, the recorded line from the root ' + tr.steps.length);
        tr.steps.forEach((st, i) => { const h = hist[i]; if (!h) return; if (h.seat !== st.engineSeat || h.slot !== st.slot) bad('history-step', 'step ' + i + ': engine seat ' + h.seat + ' slot ' + h.slot + ', expected ' + st.engineSeat + ' slot ' + st.slot);
          if (st.toBB !== null && !near(h.to, st.toBB)) bad('history-amount', 'step ' + i + ': engine to ' + h.to + ' bb, recorded ' + st.toBB + ' bb'); });
        const items = out.hands && Array.isArray(out.hands.items) ? out.hands.items : [], it = items.find((h) => h.i === tr.heroRangeIndex);
        if (!it) bad('hero-item-missing', 'no hand item ' + tr.heroRangeIndex);
        else {
          const c = it.cards.slice().sort((p, q) => p - q), want = tr.spec.hands[tr.node.rangeSeat][tr.heroRangeIndex].slice(1, 3);
          if (c[0] !== want[0] || c[1] !== want[1]) bad('hero-cards', 'hand item cards ' + JSON.stringify(it.cards) + ' expected ' + JSON.stringify(want));
          if (it.blocked) bad('hero-blocked', 'the hero hand is blocked by the board');
          if (o.requireRow && it.row !== true) bad('hero-row-not-visited', 'the hero hand has no strategy row at this node yet (budget)');
        }
        if (out.hands && out.hands.seat !== undefined && out.hands.seat !== tr.node.rangeSeat) bad('hero-seat', 'hands.seat ' + out.hands.seat + ' expected ' + tr.node.rangeSeat);
        return { ok: problems.length === 0, problems };
      }
      // hu-dcfr: node_info prints pot / c / amt with 3 decimals
      const near3 = (a, b) => fin(a) && fin(b) && Math.abs(a - b) <= DCFR_TOL;
      if (out.type !== 'player') bad('node-kind', 'type ' + out.type);
      if (out.player !== x.player) bad('node-actor', 'player ' + out.player + ' expected ' + x.player);
      if (out.street !== x.street) bad('node-street', 'street ' + out.street + ' expected ' + x.street);
      if (!near3(out.pot, x.pot)) bad('node-pot', 'pot ' + out.pot + ' expected ' + x.pot);
      if (!Array.isArray(out.c) || out.c.length !== 2 || out.c.some((v, i) => !near3(v, x.c[i]))) bad('node-committed', 'c ' + JSON.stringify(out.c) + ' expected ' + JSON.stringify(x.c));
      if (!near3(out.toCall, x.toCall)) bad('node-price', 'toCall ' + out.toCall + ' expected ' + x.toCall);
      if (JSON.stringify(out.board) !== JSON.stringify(x.board)) bad('node-board', 'board ' + JSON.stringify(out.board) + ' expected ' + JSON.stringify(x.board));
      const acts = Array.isArray(out.actions) ? out.actions : [];
      if (acts.length !== x.actions.length || acts.some((a, i) => a.kind !== x.actions[i].kind || !near3(a.amt, x.actions[i].amt))) bad('node-actions', 'actions ' + JSON.stringify(acts.map((a) => [a.kind, a.amt])) + ' expected ' + JSON.stringify(x.actions.map((a) => [a.kind, Math.round(a.amt * 1000) / 1000])));
      const line = Array.isArray(out.line) ? out.line : null;
      if (line) {
        const dec = line.filter((l) => l.card === undefined);
        if (dec.length !== tr.steps.length) bad('history-length', 'line has ' + dec.length + ' actions, the recorded line from the root ' + tr.steps.length);
        tr.steps.forEach((st, i) => { const l = dec[i]; if (l && (l.player !== st.side || !(Math.abs(l.amt - st.engineAmt) <= 0.006))) bad('history-step', 'step ' + i + ': player ' + l.player + ' amt ' + l.amt + ', expected ' + st.side + ' ' + st.engineAmt); });
      }
      if (!Array.isArray(out.stack) || out.stack.length !== 2 || out.stack.some((v, i) => !near3(v, x.stack[i]))) bad('node-behind', 'stack ' + JSON.stringify(out.stack) + ' expected ' + JSON.stringify(x.stack));
      const nq = tr.ranges[x.player].count;
      if (Array.isArray(out.strategy) && out.strategy.length !== nq * acts.length) bad('strategy-shape', 'strategy has ' + out.strategy.length + ' entries, expected ' + nq + ' x ' + acts.length);
      if (!(tr.heroRangeIndex >= 0 && tr.heroRangeIndex < nq)) bad('hero-item-missing', 'the hero combo is not in its range list');
      else {
        const list = listOfCfg(tr.cfg, tr.heroSide);
        if (list.length !== nq) bad('hero-list', 'the cfg range list of side ' + tr.heroSide + ' has ' + list.length + ' combos, the translation ' + nq);
        else if (list[tr.heroRangeIndex] !== tr.heroComboId) bad('hero-cards', 'range index ' + tr.heroRangeIndex + ' of side ' + tr.heroSide + ' is combo ' + list[tr.heroRangeIndex] + ', the hero combo is ' + tr.heroComboId);
      }
      if (x.player !== tr.heroSide) bad('node-actor', 'the expected actor ' + x.player + ' is not the hero side ' + tr.heroSide);
    } catch (e) { bad('check-error', e.message); }
    return { ok: problems.length === 0, problems };
  }

  /** The hero node in Workbench terms FROM THE ENGINE OUTPUT (node_info prints 3 decimals): pot = engine pot + the uncalled excess above the
   *  effective stack; price (the street's highest wager) = the hero's street wager (amt of the engine's check / fold action) + toCall + that
   *  excess; heroStack = the engine's remaining (effective) stack + the hero's chips above the effective stack. Each value is snapped to whole
   *  chips when it is within DCFR_TOL of a whole chip (else left as printed), so src/decision-validator.js compares the ENGINE values with the
   *  decision point at chip resolution. Returns {ok, pot, price, heroStack, engine:{...unsnapped}, problems}. */
  function huNodeValues(tr, out, bb) {
    const problems = [];
    try {
      const x = tr.expected, side = tr.heroSide, acts = isObj(out) && Array.isArray(out.actions) ? out.actions : [];
      if (!acts.length || !(acts[0].kind === A.CHECK || acts[0].kind === A.FOLD)) return { ok: false, problems: [{ code: 'node-actions', message: 'the first engine action is not check / fold' }] };
      if (!fin(out.pot) || !fin(out.toCall) || !Array.isArray(out.stack) || !fin(out.stack[side]) || !fin(acts[0].amt)) return { ok: false, problems: [{ code: 'node-missing', message: 'pot / toCall / stack / amt missing' }] };
      const snap = (v) => { const c = v * bb, r = Math.round(c); return Math.abs(c - r) <= DCFR_TOL * bb ? r / bb : v; };
      const raw = { pot: out.pot + x.uncalledExcessBB, price: acts[0].amt + out.toCall + x.uncalledExcessBB, heroStack: out.stack[side] + x.heroExtraBB, uncalledExcessBB: x.uncalledExcessBB, heroExtraBB: x.heroExtraBB };
      return { ok: true, pot: snap(raw.pot), price: snap(raw.price), heroStack: snap(raw.heroStack), engine: raw, problems };
    } catch (e) { return { ok: false, problems: [{ code: 'check-error', message: e.message }] }; }
  }

  /** DCFR actions at the hero node -> Workbench actions (same shape as 535 mapNodeActions). The engine's all-in is to the EFFECTIVE stack: when the
   *  hero covers the opponent it maps to the Workbench action that puts the opponent all-in (all-in, or a raise to the covering amount). */
  function mapNodeActionsHU(dp, tr, out) {
    const problems = [], actions = [], notInTree = [];
    try {
      const acts = isObj(out) && Array.isArray(out.actions) ? out.actions : null;
      if (!acts) return { ok: false, actions, notInTree, problems: [{ code: 'no-actions', message: 'no engine actions' }] };
      const bb = dp.format.bb, L = dp.legal, bet = dp.hero.streetBet;
      for (let i = 0; i < acts.length; i++) {
        const a = acts[i], exp = tr.expected.actions[i] || null, amt = exp ? exp.amt : a.amt;   // the emulated float32 amount (the output prints 3 decimals)
        const exact = amt * bb, chips = Math.round(exact), isWhole = Math.abs(exact - chips) <= 0.01;
        const m = { slot: i, name: a.label || A_NAME[a.kind], engineKind: a.kind, engineTo: amt, kind: null, id: null, toChips: null, toBB: null, exactChips: exact, rounded: false, legal: false, legalReason: '', note: null };
        if (a.kind === A.FOLD) { m.kind = 'fold'; m.id = 'fold'; m.toChips = bet; m.legal = !!L.canFold; m.legalReason = m.legal ? '' : 'fold when checking is free'; }
        else if (a.kind === A.CHECK) { m.kind = 'check'; m.id = 'check'; m.toChips = bet; m.legal = !!L.canCheck; m.legalReason = m.legal ? '' : 'check facing a bet'; }
        else if (a.kind === A.CALL) { m.kind = 'call'; m.id = 'call'; m.toChips = bet + L.callAmount; m.legal = !!L.canCall && isWhole && (chips === bet + L.callAmount); m.legalReason = m.legal ? '' : 'call to ' + exact + ' chips, the Workbench calls to ' + (bet + L.callAmount);
          if (!m.legal && L.canCall && isWhole && chips < bet + L.callAmount && chips >= bet) { m.legal = true; m.legalReason = ''; m.note = 'the DCFR call is to the effective stack; the Workbench call puts in ' + L.callAmount + ' chips'; } }
        else if (a.kind === A.ALLIN) {
          const cover = Math.max(chips, L.minRaiseTo);
          if (!L.canRaise) { m.kind = 'all-in'; m.id = 'all-in'; m.toChips = L.maxRaiseTo; m.legal = false; m.legalReason = 'raising is not open'; }
          else if (Math.abs(exact - L.maxRaiseTo) <= 0.01 || cover >= L.maxRaiseTo) { m.kind = 'all-in'; m.id = 'all-in'; m.toChips = L.maxRaiseTo; m.legal = true; m.rounded = Math.abs(exact - L.maxRaiseTo) > 0.01;
            if (m.rounded) m.note = 'the DCFR all-in is to the effective stack (' + amt + ' bb on this street); the Workbench all-in puts in ' + L.maxRaiseTo / bb + ' bb (chips the opponent cannot match)'; }
          else { m.kind = 'raise'; m.toChips = cover; m.id = 'raise:' + cover; m.legal = cover >= L.minRaiseTo && cover <= L.maxRaiseTo; m.note = 'the DCFR all-in to the effective stack: a raise to ' + cover / bb + ' bb puts the opponent all-in'; }
        } else {
          m.kind = Math.abs(exact - L.maxRaiseTo) <= 0.01 ? 'all-in' : 'raise'; m.toChips = m.kind === 'all-in' ? L.maxRaiseTo : chips; m.id = m.kind === 'all-in' ? 'all-in' : 'raise:' + chips; m.rounded = !isWhole;
          m.legal = !!L.canRaise && m.toChips >= L.minRaiseTo && m.toChips <= L.maxRaiseTo; m.legalReason = m.legal ? '' : 'raise to ' + chips + ' outside ' + L.minRaiseTo + '..' + L.maxRaiseTo;
        }
        m.toBB = m.toChips / bb;
        actions.push(m);
      }
      const ids = new Set(actions.map((a) => a.id));
      if (ids.size !== actions.length) problems.push({ code: 'duplicate-action', message: 'two engine actions map to one Workbench action' });
      if (L.canFold && !ids.has('fold')) notInTree.push({ id: 'fold', kind: 'fold', reason: 'the tree has no fold here' });
      if (L.canCheck && !ids.has('check')) notInTree.push({ id: 'check', kind: 'check', reason: 'the tree has no check here' });
      if (L.canCall && !ids.has('call')) notInTree.push({ id: 'call', kind: 'call', reason: 'the tree has no call here' });
      if (L.canRaise) { const r = actions.filter((a) => a.kind === 'raise' || a.kind === 'all-in'); if (!r.length) notInTree.push({ id: 'raise', kind: 'raise', reason: 'the tree has no raise here (maxBets)' }); else if (!L.allInOnly) notInTree.push({ id: 'raise-other-sizes', kind: 'raise', reason: 'raise sizes other than ' + r.map((x) => x.toChips).join(', ') + ' chips are not in the tree' }); }
      for (const a of actions) if (!a.legal) problems.push({ code: 'engine-action-illegal', message: 'slot ' + a.slot + ' (' + a.name + '): ' + a.legalReason });
    } catch (e) { problems.push({ code: 'map-error', message: e.message }); }
    return { ok: problems.length === 0, actions, notInTree, problems };
  }

  // ------------------------------------------------------------------ range propagation (DCFR stage)
  /** weights (1326, one side) x the actor's probability of the recorded slot at a DCFR node (node_info strategy: action-major x combos of the
   *  side's list, which is the root list: weight > 0, not on the root board, ascending comboId). Returns {ok, weights, rounding}. */
  function nextStreetWeights(weights, nodeOut, slot, side, tr) {
    try {
      if (!Array.isArray(weights) || weights.length !== 1326) return { ok: false, reason: 'weights must be 1326 numbers' };
      if (!isObj(nodeOut) || !Array.isArray(nodeOut.strategy) || !Array.isArray(nodeOut.actions)) return { ok: false, reason: 'node output without strategy / actions' };
      if (nodeOut.player !== side) return { ok: false, reason: 'the node actor is ' + nodeOut.player + ', not ' + side };
      const list = listOfCfg(tr.cfg, side), nA = nodeOut.actions.length, nq = list.length;
      if (nodeOut.strategy.length !== nA * nq) return { ok: false, reason: 'strategy has ' + nodeOut.strategy.length + ' entries, expected ' + nA + ' x ' + nq };
      if (!(isInt(slot) && slot >= 0 && slot < nA)) return { ok: false, reason: 'slot ' + slot + ' is not an action' };
      const out = weights.slice();
      for (let h = 0; h < nq; h++) out[list[h]] = weights[list[h]] * nodeOut.strategy[slot * nq + h];
      return { ok: true, weights: out, rounding: 'node_info prints strategies with 4 decimals: a probability below 5e-5 counts as 0' };
    } catch (e) { return { ok: false, reason: e.message }; }
  }
  // solver.c suit isomorphism (s_build / the chance node builder, cfg.iso): suit permutations PERM[0..23] in solver.c order (0 = identity)
  const SUIT_PERMS = (() => { const out = []; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) for (let d = 0; d < 4; d++) {
    if (a === b || a === c || a === d || b === c || b === d || c === d) continue; out.push(Object.freeze([a, b, c, d])); } return Object.freeze(out); })();
  const pcard = (pm, c) => (c & ~3) | pm[c & 3];
  const permCombo = (pm, id) => { const [a, b] = combos()[id], x = pcard(pm, a), y = pcard(pm, b); return comboId(Math.min(x, y), Math.max(x, y)); };
  /** The suit isomorphism solver.c applies at the FIRST chance node after the cfg's street (the card dealt after a DCFR stage street):
   *  the group of suit permutations that keep cfg.board and both ranges unchanged (float32 difference within 1e-6, every listed hand's
   *  image listed), the dealt card's canonical twin (the smallest image) and the permutations relating card and twin. After a
   *  non-canonical card the engine walks the canonical card's shared subtree, so --hu-node prints each hand's reach as that of its suit
   *  twin (the merged subtree). {iso, canonical, pid (the CHP permutation, 0 for a canonical card), stored (suit map user -> stored
   *  hand = PINV[pid], null for a canonical card), group (PERM indices)}. */
  function huChanceIso(cfg, card) {
    const isoOn = !isObj(cfg) || cfg.iso === undefined ? HU_DEFAULTS.iso : cfg.iso;   // cfg.c: iso defaults to 1 when the key is absent
    if (!isObj(cfg) || !isoOn || !Array.isArray(cfg.board) || !Array.isArray(cfg.ranges)) return { iso: false, canonical: card, pid: 0, stored: null, group: [] };
    const onB = new Set(cfg.board), C = combos(), group = [];
    const listed = (p, i) => { const w = cfg.ranges[p][i]; return w > 0 && Number.isFinite(w) && f(w) > 0 && !onB.has(C[i][0]) && !onB.has(C[i][1]); };
    const F6 = f(1e-6);
    for (let si = 1; si < 24; si++) {
      const pm = SUIT_PERMS[si], inv = [0, 0, 0, 0]; pm.forEach((x, k) => { inv[x] = k; });
      if (!cfg.board.every((b) => onB.has(pcard(pm, b)))) continue;
      let ok = true;
      for (let p = 0; ok && p < 2; p++) for (let i = 0; ok && i < 1326; i++) { const d = f(f(cfg.ranges[p][i]) - f(cfg.ranges[p][permCombo(pm, i)])); if (d > F6 || d < -F6) ok = false; }
      for (let p = 0; ok && p < 2; p++) for (let i = 0; ok && i < 1326; i++) if (listed(p, i) && !listed(p, permCombo(inv, i))) ok = false;
      if (ok) group.push(si);
    }
    let can = card; for (const si of group) { const x = pcard(SUIT_PERMS[si], card); if (x < can) can = x; }
    if (can === card) return { iso: true, canonical: can, pid: 0, stored: null, group };
    // CHP = the first group permutation (PERM order) taking the canonical card to the dealt one; walk() sets tau = PERM[pid], and
    // node_info prints user hand h with the arrays of its stored twin PINV[pid](h)
    const pid = group.find((si) => pcard(SUIT_PERMS[si], can) === card), inv = [0, 0, 0, 0]; SUIT_PERMS[pid].forEach((x, k) => { inv[x] = k; });
    return { iso: true, canonical: can, pid, stored: inv, group };
  }

  /** Zero the combos that hold a dealt card. */
  function chanceWeights(weights, cards) { const C = combos(), out = weights.slice(); for (let i = 0; i < 1326; i++) if (cards.includes(C[i][0]) || cards.includes(C[i][1])) out[i] = 0; return out; }
  /** The DCFR range list of a side (solver.c s_build: weight > 0, finite, not on the board, ascending comboId). */
  function listOfCfg(cfg, side) { const C = combos(), b = new Set(cfg.board), out = []; for (let i = 0; i < 1326; i++) { const w = cfg.ranges[side][i]; if (w > 0 && Number.isFinite(w) && f(w) > 0 && !b.has(C[i][0]) && !b.has(C[i][1])) out.push(i); } return out; }

  return Object.freeze({ VERSION, ENGINE_MW, ENGINE_HU, ROUTES, CODES, MAX_POSTFLOP_SEATS, HERO_FLOOR, TOL, DCFR_TOL, DCFR_DEDUPE, HU_DEFAULT_SIZES, HU_DEFAULTS, A_KIND: A, A_NAME,
    translate536, checkNode536, huNodeValues, mapNodeActionsHU, huEmulate, huActions, parseSizes, nextStreetWeights, chanceWeights, listOfCfg, huChanceIso, permCombo, SUIT_PERMS, comboCards: (id) => combos()[id].slice(), rootOf, routeOf: (dp, root) => { try { return { ok: true, route: routeOf(dp, root, {}) }; } catch (e) { return { ok: false, code: e.code, reason: e.message }; } },
    cardIndex, comboId, canonicalJSON: T5.canonicalJSON, translate535: T5.translate, emulate: T5.emulate, mapNodeActions: T5.mapNodeActions });
});
