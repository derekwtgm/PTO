/* EightMax Test Workbench 0.37.0 Milestone 6.4: NATIVE TRANSLATION - a decision point (hand-replay.js) to an EightMax 5.35 multiway
 * study (mwcli spec protocol 4, cash: protocol 5 / cash-5.20-v1) and the node request of the hero's decision. OFFLINE replay only.
 *
 *   translate(dp, opts) -> { ok:true, spec, specCanonical, node:{path, board, rangeSeat, offset, limit:1}, ev:{...}, heroComboId, heroRangeIndex,
 *                            liveSeats:[{engineSeat, tableSeat, position}], expected:{actor, street, pot, price, toCall, behind[], committed[], actions[]},
 *                            steps:[...], recordedAction, menus, model:{rootAt, deadMoney, assumptions[], ...} }
 *                        | { ok:false, code, reason, details }      (never throws; nothing is substituted)
 *   checkNode(tr, nodeOutput, {requireKey, requireRow}) -> { ok, problems[] }  the mwcli --node answer is the translated decision (actor,
 *                                      street, pot, price, behind, committed, the recorded line in history[], actions, the hero hand item)
 *   mapNodeActions(dp, nodeOutput)  -> { ok, actions:[{slot, name, engineTo, id, kind, toChips, toBB, exactChips, rounded, legal}], notInTree[], problems[] }
 *   emulate(spec, path, board?)     -> the betting state the engine reaches (an independent JS model of mw_es.hpp Rules::build/advance/nextStreet)
 *   canonicalJSON(value)            -> sorted keys, every number as round(x * 1e9) / 1e9 written from the integer (JS/Python comparison)
 *   cardIndex('Ah') = rank*4+suit (ranks 23456789TJQKA, suits cdhs); comboId(a,b) = sum_{i<a}(51-i) + (b-a-1); fullRange()
 *
 * ROOT RULE. The study starts preflop. Root = the first voluntary preflop action (the first action that is not a fold), or the hero's decision
 * when it comes first. Live seats = every dealt-in seat that did not fold before the root, in preflop order (engine seat 0 = earliest; SB = n-2,
 * BB = n-1); seats that folded before the root are not modelled (their cards stay in the deck) and their antes are dead money (rules.common).
 * Two exceptions, both written into model.assumptions:
 *   - blind versus blind at a table of 3+ players: the seat before the SB (normally the BTN) is kept as a live seat whose fold is the first
 *     step of the path, so n = 3 and the SB acts first after the flop (a two-seat study is played in heads-up order: BB first postflop);
 *   - a cash straddle (protocol 5 allows it only as a 2 bb straddle by seat 0): every dealt seat is live, earlier folds are path steps.
 * UNITS: big blinds (chips / bb). rules.stacks = start stack - ante paid (before blinds); posted = blinds paid (straddle 2); ownAnte = anteOf =
 * the ante each live seat paid (BB ante: the BB only - EightMax counts it as the BB's own side-pot contribution); common = antes of the seats
 * that folded before the root; pot0 = common + sum(ownAnte); prior 0; folded []; open all true; pre true; shove false.
 * noLimp = true unless the path (or the hero's recorded action) holds a limp or an SB complete; opts.noLimp:true with a limp on the path is
 * refused (unsupported-limp-line).
 *
 * DEFAULT MENUS (DEFAULTS.menus; replace per street with opts.menus = {preflop|flop|turn|river: {cap, bets:[[kind,value]...], raises:[...]}}).
 * Kinds as in mw_es.hpp Rules::build: 0 all-in, 1 geometric, 2 pot fraction (a raise: of the pot after the call), 3 multiple of the price,
 * 4 absolute (bb). to = min(stack, max(price + full raise, size)).
 *   preflop  cap 4 (open, 3-bet, 4-bet, 5-bet); bets (unopened: open / iso-raise) [[4, 2.2], [0, 0]]; raises [[3, 3], [0, 0]] (3x the price, all-in)
 *   flop, turn, river  cap 2; bets [[2, 0.33], [2, 0.66], [2, 1], [0, 0]] (33/66/100% pot, all-in); raises [[3, 3], [0, 0]]
 * EVERY RECORDED ACTION ON THE PATH IS IN THE TREE with its exact amount (1e-9 bb): a recorded size the menu does not produce at its node is
 * ADDED to that street's list (preflop opens: absolute; preflop re-raises and postflop raises: multiple of the price; postflop bets: pot fraction;
 * all-in: kind 0; an absolute size when the formula is not exact) and the cap is raised to the number of raises needed (at most 8). With
 * opts.includeHeroAction (default true) the hero's own recorded raise size (or limp) is added the same way, so it is one of the hero's options.
 * A list holds at most 5 sizes: unused default sizes are dropped from the end to make room; otherwise unsupported-size. An unused menu
 * size that comes within one chip of the recorded size at that node is replaced by it (both would be one Workbench action).
 * MENU_PRESETS.light (opts.menus = MENU_PRESETS.light): preflop cap 3, opens [abs 2.2, all-in], raises [3x, all-in]; postflop cap 2, bets
 * [50% pot, all-in], raises [all-in] - a smaller tree for long budgets (measured below).
 * MODEL: full uniform 1326-hand ranges for every live seat at the root; compact abstraction (169 classes preflop, strength groups later; EVs
 * use the real cards); chip EV, or ICM with opts.payoff:'icm' and dp.tournamentContext (start = live seats' hand-start stacks, then the other
 * players: seats that folded before the root, then dp.tournamentContext.otherStacks; at most 16); cash rake/straddle = protocol 5 cash-5.20-v1
 * (rake continuous, the Workbench rounds down to chips; no-flop-no-drop only; a 2 bb straddle only). Seeds: actionSeed = state.actionRng =
 * opts.seed (default 1899539349), state.rng = opts.rng (default 1).
 * CODES (ok:false): invalid-decision-point, invalid-options, unsupported-players, unsupported-street-root, unsupported-limp-line, unsupported-size,
 * unsupported-payoff, unsupported-cash-feature, engine-rules-mismatch (the engine rules give another actor/street/amount than the record),
 * unsupported-ante-side-pot (a big-blind-ante hand with a live stack below bb + ante, where the engine's and the Workbench's pots differ).
 *
 * MEASURED (tools/translate-sweep-0370m64.cjs --measure; Linux mwcli build 2e68f567199245a4 from EIGHTMAX_M64_MWCLI, a shared 4-CPU machine,
 * threads 2, memory argument 2048 MiB; seconds = mwcli wallSeconds). The first-integration spot: examples/solver-analysis/hands/
 * first-integration-bb-vs-co-open-2.5.jsonl, the BB decision (8-max MTT 25 bb, ante 0.1; UTG..HJ fold, CO opens 2.5, BTN and SB fold): n = 4,
 * path [2, 0, 0], hero actions fold / call 2.5 / raise 7.5 / all-in 24.9 (the recorded 2.5 open is added to the preflop opens).
 *   default menus  100,000 deals:   2.34 s (42,775 deals/s), 1,548,008 rows, 106,978 states, table 171.2 MiB, peak RSS 259 MiB, state 90.8 MB
 *                  500,000 deals:  16.35 s (30,574 deals/s), 7,447,111 rows, 132,248 states, table 740.1 MiB, peak RSS 859 MiB, state 437.2 MB
 *                1,000,000 deals:  NOT REACHED at 2048 MiB - mwcli hit its table limit after 731,132 deals (25.0 s; 10,632,932 rows, 136,777
 *                                  states, table 1157.5 MiB, peak RSS 1312 MiB). 1M deals of this tree need a larger memory argument or
 *                                  MENU_PRESETS.light.
 *   light menus    100,000 deals:   1.52 s (65,982 deals/s),   817,562 rows,  34,139 states, table  90.0 MiB, peak RSS 165 MiB, state 43.4 MB
 *                1,000,000 deals:  23.15 s (43,200 deals/s), 5,603,774 rows,  41,092 states, table 588.8 MiB, peak RSS 690 MiB, state 305.7 MB
 * Small budgets (tools/translate-sweep-0370m64.cjs over the 37 supported scenarios of tests/fixtures/m64/translate/scenarios.json; 3,000
 * deals, 12,000 / 20,000 while the hero hand has no strategy row yet): 0.013-2.7 s and 2.3-206 MiB of table per study (largest: the 5-bet
 * jam line at 20,000 deals).
 *
 * Pure: no I/O. Node and the browser (global WorkbenchSolverTranslate535). Never throws.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchSolverTranslate535 = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = 1, ENGINE = 'EightMax 5.35 multiway (mwcli spec protocol 4)', BUILD = '2e68f567199245a4';
  const EPS = 1e-8;          // the engine's own epsilon (mw_es.hpp)
  const TOL = 1e-9;          // amount equality with the record, in big blinds
  const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river']);
  const LEN = Object.freeze({ preflop: 0, flop: 3, turn: 4, river: 5 });
  const STREET_OF_LEN = Object.freeze({ 0: 'preflop', 3: 'flop', 4: 'turn', 5: 'river' });
  const CODES = Object.freeze({
    'invalid-decision-point': 'The decision point is missing, failed (ok:false) or malformed',
    'invalid-options': 'The translation options are malformed',
    'unsupported-players': 'More than 8 live seats (or folded + live > 8), or fewer than 2',
    'unsupported-street-root': 'Only a preflop root is supported',
    'unsupported-limp-line': 'A limp on the path cannot be represented (noLimp forced on)',
    'unsupported-size': 'A recorded size cannot be put exactly into the tree',
    'unsupported-payoff': 'The payoff (bounty, satellite, ICM without context, ICM for cash, > 16 players) is not supported',
    'unsupported-cash-feature': 'A cash rule the engine cannot model (straddle other than 2 bb, no-flop-no-drop off, ...)',
    'engine-rules-mismatch': 'The engine rules reach another actor, street or amount than the recorded hand',
    'unsupported-ante-side-pot': 'A big-blind-ante hand with a live stack below the big blind plus the ante: the engine and the Workbench split the ante differently there',
  });
  const DEFAULTS = Object.freeze({
    seed: 1899539349, rng: 1, abstraction: 'compact', actionStreams: 'shared', batchDeals: 1, weighting: 'linear', regretMatching: 'standard',
    payoff: 'chip', includeHeroAction: true,
    menus: Object.freeze({
      preflop: Object.freeze({ cap: 4, bets: Object.freeze([[4, 2.2], [0, 0]]), raises: Object.freeze([[3, 3], [0, 0]]) }),
      flop: Object.freeze({ cap: 2, bets: Object.freeze([[2, 0.33], [2, 0.66], [2, 1], [0, 0]]), raises: Object.freeze([[3, 3], [0, 0]]) }),
      turn: Object.freeze({ cap: 2, bets: Object.freeze([[2, 0.33], [2, 0.66], [2, 1], [0, 0]]), raises: Object.freeze([[3, 3], [0, 0]]) }),
      river: Object.freeze({ cap: 2, bets: Object.freeze([[2, 0.33], [2, 0.66], [2, 1], [0, 0]]), raises: Object.freeze([[3, 3], [0, 0]]) }),
    }),
    ev: Object.freeze({ method: 'sampled', samples: 20000, seed: 7, timeLimitMs: 600000 }),
  });
  // Named menu sets for opts.menus. 'light': a smaller tree for long budgets (one postflop bet size and all-in; raises all-in only).
  const MENU_PRESETS = Object.freeze({
    default: DEFAULTS.menus,
    light: Object.freeze({
      preflop: Object.freeze({ cap: 3, bets: Object.freeze([[4, 2.2], [0, 0]]), raises: Object.freeze([[3, 3], [0, 0]]) }),
      flop: Object.freeze({ cap: 2, bets: Object.freeze([[2, 0.5], [0, 0]]), raises: Object.freeze([[0, 0]]) }),
      turn: Object.freeze({ cap: 2, bets: Object.freeze([[2, 0.5], [0, 0]]), raises: Object.freeze([[0, 0]]) }),
      river: Object.freeze({ cap: 2, bets: Object.freeze([[2, 0.5], [0, 0]]), raises: Object.freeze([[0, 0]]) }),
    }),
  });
  // From real runs (tools/translate-sweep-0370m64.cjs --measure, see the header); seconds = mwcli wallSeconds.
  const MEASURED_FIRST_INTEGRATION = Object.freeze({
    solverBuild: '2e68f567199245a4', program: 'Linux mwcli (EIGHTMAX_M64_MWCLI)', machine: 'shared 4-CPU Linux machine', threads: 2, memMiB: 2048,
    spot: 'examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl, BB decision (action 7)', n: 4, path: Object.freeze([2, 0, 0]),
    defaultMenus: Object.freeze([
      Object.freeze({ deals: 100000, completed: true, seconds: 2.338, dealsPerSecond: 42775, rows: 1548008, states: 106978, tableMiB: 171.165, peakRssMiB: 259.4, stateBytes: 90840117 }),
      Object.freeze({ deals: 500000, completed: true, seconds: 16.354, dealsPerSecond: 30574, rows: 7447111, states: 132248, tableMiB: 740.108, peakRssMiB: 858.5, stateBytes: 437177588 }),
      Object.freeze({ deals: 1000000, completed: false, dealsDone: 731132, seconds: 24.982, rows: 10632932, states: 136777, tableMiB: 1157.469, peakRssMiB: 1312,
        note: 'mwcli reached its table limit at the 2048 MiB memory argument' }),
    ]),
    lightMenus: Object.freeze([
      Object.freeze({ deals: 100000, completed: true, seconds: 1.516, dealsPerSecond: 65982, rows: 817562, states: 34139, tableMiB: 90.033, peakRssMiB: 165, stateBytes: 43418770 }),
      Object.freeze({ deals: 1000000, completed: true, seconds: 23.148, dealsPerSecond: 43200, rows: 5603774, states: 41092, tableMiB: 588.802, peakRssMiB: 689.7, stateBytes: 305690566 }),
    ]),
  });

  // ------------------------------------------------------------------ cards
  const RANKS = '23456789TJQKA', SUITS = 'cdhs';
  function cardIndex(s) {
    if (typeof s !== 'string' || s.length !== 2) return -1;
    const r = RANKS.indexOf(s[0]), u = SUITS.indexOf(s[1]);
    return r < 0 || u < 0 ? -1 : r * 4 + u;
  }
  function comboId(a, b) {
    if (a > b) { const t = a; a = b; b = t; }
    let id = 0; for (let i = 0; i < a; i++) id += 51 - i;
    return id + (b - a - 1);
  }
  let RANGE = null;
  function fullRange() {
    if (!RANGE) { RANGE = []; for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) RANGE.push([comboId(a, b), a, b, 1]); RANGE.sort((x, y) => x[0] - y[0]); }
    return RANGE.map((h) => h.slice());
  }

  // ------------------------------------------------------------------ canonical JSON (numbers to 1e-9, sorted keys)
  function canonNumber(x) {
    const k = Math.round(x * 1e9);
    if (k === 0) return '0';
    const neg = k < 0, a = Math.abs(k), ip = Math.floor(a / 1e9), fp = a - ip * 1e9;
    let s = String(ip);
    if (fp) s += '.' + String(fp).padStart(9, '0').replace(/0+$/, '');
    return (neg ? '-' : '') + s;
  }
  function canonicalJSON(v) {
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'number') return Number.isFinite(v) ? canonNumber(v) : 'null';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'string') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(canonicalJSON).join(',') + ']';
    if (typeof v === 'object') return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canonicalJSON(v[k])).join(',') + '}';
    return 'null';
  }

  // ------------------------------------------------------------------ the engine's betting rules (independent JS model of mw_es.hpp)
  /** Rules from a spec (protocol 4, or 5 with baseProtocol 4). */
  function rulesOf(spec) {
    const r = spec.rules, n = spec.n, sizes = {};
    for (const L of [0, 3, 4, 5]) {
      const row = r.sizes[String(L)];
      if (row) sizes[L] = { cap: row.cap, bets: row.bets.map((x) => ({ kind: x[0], value: x[1] })), raises: row.raises.map((x) => ({ kind: x[0], value: x[1] })) };
    }
    const cash = spec.protocol === 5 && spec.cash ? spec.cash : null;
    return { n, pre: !!r.pre, shove: !!r.shove, noLimp: !!r.noLimp, stacks: r.stacks.slice(), prior: r.prior.slice(), ownAnte: r.ownAnte.slice(), posted: r.posted.slice(),
      common: r.common, pot0: r.pot0, open: r.open.slice(), sizes, rootLength: spec.board.length, straddle: !!(cash && cash.straddle) };
  }
  function sizeTo(R, s, p, size, facing, remaining) {
    let to = remaining;
    if (size.kind === 4) to = size.value;
    if (size.kind === 3) to = size.value * s.price;
    if (size.kind === 2) to = s.price + size.value * (s.pot + (facing ? s.price - s.put[p] : 0));
    if (size.kind === 1) {
      let mo = -Infinity;
      for (let i = 0; i < R.n; i++) mo = Math.max(mo, s.live[i] && i !== p ? s.behind[i] : 0);
      const eff = Math.min(s.behind[p], mo), kk = s.length === 0 ? 1 : 6 - s.length;
      to = s.price + (Math.pow(1 + 2 * eff / s.pot, 1 / kk) - 1) / 2 * s.pot;
    }
    return Math.min(remaining, Math.max(s.price + s.full, to));
  }
  function build(R, length, previous, put, live, acted, price, full, count, last) {
    const n = R.n, s = { length, count, full, kind: 0, actor: -1, k: 0, facing: false, price: 0, pot: 0, previous: [], put: [], acted: [], live: [], total: [], behind: [], to: [],
      gate: null, callRemoved: false, sizesUsed: [] };
    const acting = []; let liveCount = 0, left = 0, sum = 0;
    for (let p = 0; p < n; p++) {
      s.previous[p] = previous[p]; s.put[p] = put[p]; s.acted[p] = acted[p]; s.live[p] = live[p];
      s.total[p] = previous[p] + put[p]; sum += s.total[p];
      s.behind[p] = Math.max(0, R.stacks[p] - s.total[p]);
      acting[p] = live[p] && s.behind[p] > EPS; liveCount += live[p] ? 1 : 0; left += acting[p] ? 1 : 0;
    }
    if (length === 0 && left <= 1) { let m = -Infinity; for (let p = 0; p < n; p++) if (live[p]) m = Math.max(m, put[p]); price = Math.min(price, m); }
    s.pot = R.pot0 + sum; s.price = price;
    let next = last;
    if (liveCount > 1) for (let i = 0; i < n; i++) {
      if (++next === n) next = 0;
      const p = next;
      if (acting[p] && (put[p] < price - EPS || (left > 1 && acted[p] < 0))) { s.actor = p; break; }
    }
    if (s.actor < 0) { s.kind = (liveCount > 1 && left >= 2 && length < 5 && !(R.shove && length === 0)) ? 1 : 2; return s; }
    const p = s.actor, remaining = R.stacks[p] - previous[p], call = Math.min(price, remaining), facing = price > put[p] + EPS;
    s.facing = facing; s.remaining = remaining;
    const to = [];
    if (facing) { to.push(put[p]); to.push(call); } else to.push(put[p]);
    let allInOpponent = false, respondent = false;
    for (let i = 0; i < n; i++) if (live[i] && i !== p) {
      if (s.behind[i] <= EPS && put[i] > EPS) allInOpponent = true;
      if (R.stacks[i] - previous[i] > price + EPS) respondent = true;
    }
    if (length === 0 && count === 0 && facing && remaining > price + EPS && left > 1 && !allInOpponent && (R.shove || R.noLimp)) { to.length = 1; s.callRemoved = true; }
    const row = R.sizes[length];
    const which = length === 0 ? (count ? 'raises' : 'bets') : (facing ? 'raises' : 'bets');
    s.gate = { respondent, capOk: count < row.cap, openOk: facing || R.open[p], reopenOk: acted[p] < 0 || price - acted[p] >= full - EPS, which, cap: row.cap };
    s.firstRaiseSlot = to.length;
    if (respondent && count < row.cap && (facing || R.open[p]) && (acted[p] < 0 || price - acted[p] >= full - EPS)) {
      const amounts = [];
      row[which].forEach((size, idx) => {
        const v = sizeTo(R, s, p, size, facing, remaining);
        s.sizesUsed.push({ idx, to: v });
        let dup = false; for (const a of amounts) if (Math.abs(a - v) < EPS) dup = true;
        if (v > price + EPS && !dup) amounts.push(v);
      });
      amounts.sort((a, b) => a - b);
      for (const a of amounts) to.push(a);
    }
    s.to = to; s.k = to.length;
    return s;
  }
  function rootState(R) {
    const z = new Array(R.n).fill(0), a = new Array(R.n).fill(-1), live = new Array(R.n).fill(true);
    if (R.straddle) return build(R, R.rootLength, z, R.posted, live, a, 2, 2, 0, 0);
    return build(R, R.rootLength, z, R.posted, live, a, R.pre ? 1 : 0, 1, 0, -1);
  }
  function advance(R, t, slot) {
    const live = t.live.slice(), put = t.put.slice(), acted = t.acted.slice(), p = t.actor, to = t.to[slot];
    if (t.facing && slot === 0) live[p] = false;
    put[p] = to; acted[p] = to;
    const increase = to > t.price + EPS;
    return build(R, t.length, t.previous, put, live, acted, increase ? to : t.price, increase ? Math.max(t.full, to - t.price) : t.full, t.count + (increase ? 1 : 0), p);
  }
  function nextStreet(R, t) {
    const first = R.pre ? (R.n === 2 ? 1 : R.n - 2) : 0, z = new Array(R.n).fill(0), a = new Array(R.n).fill(-1);
    return build(R, t.length === 0 ? 3 : t.length + 1, t.total, z, t.live, a, 0, 1, 0, first - 1);
  }
  function actionKind(s, slot) {
    if (s.facing) { if (slot === 0) return 'fold'; if (slot === 1 && !s.callRemoved) return 'call'; }
    else if (slot === 0) return 'check';
    return s.to[slot] >= s.behind[s.actor] + s.put[s.actor] - 1e-9 ? 'all-in' : 'raise';
  }
  /** The decision the engine reaches after path (decision slots) and board (chance nodes advance when the path needs the next street). */
  function emulate(spec, path, board) {   // board: carried through for the caller (the betting does not depend on the cards)
    try {
      const R = rulesOf(spec); let s = rootState(R); const hist = [];
      for (let i = 0; i <= path.length; i++) {
        while (s.kind === 1) { s = nextStreet(R, s); hist.push({ chance: true, street: STREET_OF_LEN[s.length] }); }
        if (i === path.length) break;
        if (s.kind !== 0) return { ok: false, reason: 'The path reaches a terminal at step ' + i };
        const slot = path[i]; if (!(slot >= 0 && slot < s.k)) return { ok: false, reason: 'Slot ' + slot + ' is not an action at step ' + i + ' (k ' + s.k + ')' };
        hist.push({ seat: s.actor, street: STREET_OF_LEN[s.length], slot, kind: actionKind(s, slot), to: s.to[slot] });
        s = advance(R, s, slot);
      }
      return { ok: true, kind: s.kind === 0 ? 'decision' : s.kind === 1 ? 'chance' : 'terminal', street: STREET_OF_LEN[s.length], actor: s.actor, facing: s.facing, price: s.price, pot: s.pot,
        behind: s.behind.slice(), put: s.put.slice(), committed: s.total.slice(), live: s.live.slice(), count: s.count, full: s.full, board: Array.isArray(board) ? board.slice() : [],
        actions: s.kind === 0 ? s.to.map((to, slot) => ({ slot, kind: actionKind(s, slot), to })) : [], history: hist };
    } catch (e) { return { ok: false, reason: 'emulation failed: ' + e.message }; }
  }

  // ------------------------------------------------------------------ helpers
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const isInt = Number.isSafeInteger;
  function fail(code, reason, details) { return { ok: false, code, reason, details: details || null }; }
  class Refusal extends Error { constructor(code, reason, details) { super(reason); this.code = code; this.details = details || null; } }
  const refuse = (code, reason, details) => { throw new Refusal(code, reason, details); };

  function checkDP(dp) {
    if (!isObj(dp) || dp.kind !== 'eightmax-workbench-decision-point' || dp.version !== 1) refuse('invalid-decision-point', 'Not a decision point (kind eightmax-workbench-decision-point, version 1)');
    if (dp.ok !== true) refuse('invalid-decision-point', 'The decision point failed: ' + (Array.isArray(dp.problems) ? dp.problems.slice(0, 3).map((p) => p.code + ' ' + p.message).join('; ') : 'no problems listed'));
    const f = dp.format;
    if (!isObj(f) || !isInt(f.bb) || f.bb <= 0 || !isInt(f.sb) || f.sb < 0 || !isInt(f.ante) || f.ante < 0) refuse('invalid-decision-point', 'format.sb / bb / ante must be whole chips');
    if (!['individual', 'big-blind', 'none'].includes(f.anteType)) refuse('invalid-decision-point', 'format.anteType is individual, big-blind or none');
    if (!['tournament', 'cash'].includes(f.classification)) refuse('invalid-decision-point', 'format.classification is tournament or cash');
    if (!STREETS.includes(dp.street)) refuse('invalid-decision-point', 'street is preflop, flop, turn or river');
    if (!Array.isArray(dp.seats) || dp.seats.length < 2) refuse('invalid-decision-point', 'seats: the dealt-in seats in preflop order');
    for (const s of dp.seats) if (!isObj(s) || !isInt(s.seat) || !isInt(s.startStack) || !isInt(s.ante) || !isInt(s.blind) || !isInt(s.stack) || !isInt(s.committed) || !isInt(s.streetBet) || typeof s.position !== 'string') refuse('invalid-decision-point', 'every seat needs whole-chip startStack, ante, blind, stack, streetBet, committed');
    if (new Set(dp.seats.map((s) => s.seat)).size !== dp.seats.length) refuse('invalid-decision-point', 'duplicate seats');
    if (!isObj(dp.hero) || !Array.isArray(dp.hero.cards) || dp.hero.cards.length !== 2 || dp.hero.cards.some((c) => cardIndex(c) < 0) || cardIndex(dp.hero.cards[0]) === cardIndex(dp.hero.cards[1])) refuse('invalid-decision-point', 'hero.cards: two different cards');
    if (!dp.seats.some((s) => s.seat === dp.hero.seat)) refuse('invalid-decision-point', 'the hero is not a dealt-in seat');
    if (!Array.isArray(dp.board) || dp.board.some((c) => cardIndex(c) < 0) || dp.board.length !== [0, 3, 4, 5][STREETS.indexOf(dp.street)]) refuse('invalid-decision-point', 'board does not fit the street');
    const all = dp.board.concat(dp.hero.cards).map(cardIndex); if (new Set(all).size !== all.length) refuse('invalid-decision-point', 'a card is repeated between the board and the hero');
    if (!Array.isArray(dp.history)) refuse('invalid-decision-point', 'history is missing');
    for (const h of dp.history) {
      if (!isObj(h) || !STREETS.includes(h.street) || !['fold', 'check', 'call', 'raise'].includes(h.type) || !dp.seats.some((s) => s.seat === h.seat)) refuse('invalid-decision-point', 'malformed history entry ' + JSON.stringify(h));
      if ((h.type === 'raise' || h.type === 'call') && !(isInt(h.to) && h.to > 0)) refuse('invalid-decision-point', 'a raise or call in history needs its street wager "to" in chips');
    }
    if (!isObj(dp.legal) || !fin(dp.pot) || !fin(dp.currentBet)) refuse('invalid-decision-point', 'legal / pot / currentBet missing');
  }

  function menusFrom(opts) {
    const out = {}, src = opts.menus === undefined ? {} : opts.menus;
    if (!isObj(src)) refuse('invalid-options', 'opts.menus is an object {preflop, flop, turn, river}');
    for (const k of Object.keys(src)) if (!STREETS.includes(k)) refuse('invalid-options', 'opts.menus: unknown street "' + k + '"');
    for (const st of STREETS) {
      const m = src[st] === undefined ? DEFAULTS.menus[st] : src[st], d = DEFAULTS.menus[st];
      if (!isObj(m)) refuse('invalid-options', 'opts.menus.' + st + ' is {cap, bets, raises}');
      const cap = m.cap === undefined ? d.cap : m.cap;
      if (!isInt(cap) || cap < 1 || cap > 8) refuse('invalid-options', 'opts.menus.' + st + '.cap is 1..8');
      const list = (name) => {
        const l = m[name] === undefined ? d[name] : m[name];
        if (!Array.isArray(l) || l.length > 5) refuse('invalid-options', 'opts.menus.' + st + '.' + name + ' is a list of at most 5 [kind, value]');
        return l.map((e) => {
          if (!Array.isArray(e) || e.length !== 2 || !isInt(e[0]) || e[0] < 0 || e[0] > 4 || !fin(e[1]) || e[1] < 0) refuse('invalid-options', 'opts.menus.' + st + '.' + name + ': a size is [kind 0..4, value >= 0]');
          return { kind: e[0], value: e[1], origin: 'menu' };
        });
      };
      out[st] = { cap, bets: list('bets'), raises: list('raises') };
    }
    return out;
  }

  const bbOf = (chips, bb) => chips / bb;

  /** The rules and everything fixed before the size search. */
  function setup(dp, opts) {
    const f = dp.format, bb = f.bb, order = dp.seats, hist = dp.history, cash = f.classification === 'cash';
    // payoff
    const payoff = opts.payoff === undefined ? DEFAULTS.payoff : opts.payoff;
    if (!['chip', 'icm'].includes(payoff)) refuse('unsupported-payoff', 'Payoff "' + payoff + '" is not supported (chip or icm; bounty and satellite models are not translated)');
    const tc = dp.tournamentContext;
    if (tc !== null && tc !== undefined) {
      if (!isObj(tc)) refuse('invalid-decision-point', 'tournamentContext is an object');
      for (const k of Object.keys(tc)) if (!['payouts', 'playersLeft', 'otherStacks'].includes(k)) refuse('unsupported-payoff', 'tournamentContext.' + k + ' (bounty, satellite or another payoff) is not supported');
    }
    if (payoff === 'icm' && cash) refuse('unsupported-payoff', 'ICM is a tournament payoff; a cash hand uses chip EV');
    if (payoff === 'icm' && !(tc && Array.isArray(tc.payouts))) refuse('unsupported-payoff', 'ICM needs dp.tournamentContext.payouts');
    // cash features
    const straddle = cash && f.straddle && dp.straddleSeat >= 0;
    let rake = null;
    if (cash && f.rake && f.rake.percent > 0) {
      const rate = f.rake.percent / 100;
      if (!(rate > 0 && rate <= 0.25)) refuse('unsupported-cash-feature', 'Rake ' + f.rake.percent + '% is outside the engine range (above 0, at most 25%)');
      if (f.rake.noFlopNoDrop === false) refuse('unsupported-cash-feature', 'The engine rakes no pot that ends before the flop (no flop, no drop); this hand rakes them');
      if (!(isInt(f.rake.cap) && f.rake.cap >= 0)) refuse('unsupported-cash-feature', 'The rake cap must be whole chips (0 = no cap)');
      // the cap the ledger applies: capsByPlayers[players dealt in] when given (0 = no cap), else cap
      const cbp = f.rake.capsByPlayers;
      if (cbp !== undefined && cbp !== null && !isObj(cbp)) refuse('unsupported-cash-feature', 'rake.capsByPlayers must map a number of players to a cap in chips');
      const own = isObj(cbp) && Object.prototype.hasOwnProperty.call(cbp, String(f.dealtIn));
      const capChips = own ? cbp[String(f.dealtIn)] : f.rake.cap;
      if (!(isInt(capChips) && capChips >= 0)) refuse('unsupported-cash-feature', 'The rake cap for ' + f.dealtIn + ' players dealt in must be whole chips (0 = no cap)');
      rake = capChips > 0 ? { rate, cap: bbOf(capChips, bb) } : { rate };
      if (own) rake.capFrom = 'capsByPlayers[' + f.dealtIn + ']';
    }
    if (straddle) {
      if (!f.straddle || f.straddle.amount !== 2 * bb) refuse('unsupported-cash-feature', 'The engine supports only a 2 bb straddle (this hand: ' + (f.straddle ? f.straddle.amount / bb : '?') + ' bb)');
      if (f.sb * 2 !== bb) refuse('unsupported-cash-feature', 'A straddled study needs the small blind to be exactly 0.5 bb');
      if (order[0].seat !== dp.straddleSeat) refuse('unsupported-cash-feature', 'The straddler must be the first seat in preflop order');
    }
    // root and live seats
    const firstVoluntary = hist.findIndex((h) => h.street === 'preflop' && h.type !== 'fold');
    const beforeRoot = firstVoluntary < 0 ? hist : hist.slice(0, firstVoluntary);
    const foldedBefore = new Set(straddle ? [] : beforeRoot.filter((h) => h.type === 'fold').map((h) => h.seat));
    let live = order.filter((s) => !foldedBefore.has(s.seat));
    const assumptions = [];
    let bvb = false;
    if (!straddle && live.length === 2 && order.length > 2) {
      const i0 = order.indexOf(live[0]);
      if (i0 > 0) { const keep = order[i0 - 1]; foldedBefore.delete(keep.seat); live = order.filter((s) => !foldedBefore.has(s.seat)); bvb = true;
        assumptions.push('blind-vs-blind: ' + keep.position + ' (seat ' + keep.seat + ') is kept as a live seat whose fold is the first path step, so that the small blind acts first after the flop (a two-seat study is played in heads-up order)'); }
    }
    if (live.length < 2) refuse('unsupported-players', 'Fewer than two live seats');
    if (live.length > 8) refuse('unsupported-players', live.length + ' live seats (the engine takes 2..8)');
    const n = live.length, heroE = live.findIndex((s) => s.seat === dp.hero.seat);
    if (heroE < 0) refuse('invalid-decision-point', 'The hero folded before the root');
    // big-blind ante: EightMax counts it as the big blind's own side-pot contribution, the Workbench as dead money in the main pot. The
    // two give other pots only when a live seat can be all-in for less than the big blind plus the ante: refused, never approximated.
    if (f.anteType === 'big-blind' && f.ante > 0) {
      const short = live.filter((s) => s.startStack < f.bb + f.ante);
      if (short.length) refuse('unsupported-ante-side-pot', 'Big-blind ante: ' + short.map((s) => s.position + ' starts with ' + s.startStack / bb + ' bb').join(', ') + ', below the big blind plus the ante (' + (f.bb + f.ante) / bb + ' bb); the engine and the Workbench split the ante differently in that case');
    }
    const folded = order.filter((s) => foldedBefore.has(s.seat));
    // amounts in bb
    const stacks = live.map((s) => bbOf(s.startStack - s.ante, bb)), ownAnte = live.map((s) => bbOf(s.ante, bb)), posted = live.map((s) => bbOf(s.blind, bb));
    const deadChips = folded.reduce((a, s) => a + s.ante, 0), liveAnteChips = live.reduce((a, s) => a + s.ante, 0);
    const common = bbOf(deadChips, bb), pot0 = bbOf(deadChips + liveAnteChips, bb);
    if (ownAnte.some((x) => x > 10)) refuse('unsupported-size', 'An ante above 10 bb is outside the engine range');
    if (live.some((s) => s.blind > s.startStack - s.ante)) refuse('invalid-decision-point', 'A blind above the stack');
    if (straddle) {
      const want = live.map((s, e) => e === 0 ? 2 : e === n - 1 ? Math.min(stacks[e], 1) : e === n - 2 ? Math.min(stacks[e], 0.5) : 0);
      if (want.some((w, e) => w !== posted[e])) refuse('unsupported-cash-feature', 'The posted blinds do not match the engine straddle rule [2, 0, ..., 0.5, 1]');
      if (!(stacks[0] > 2)) refuse('unsupported-cash-feature', 'The straddler needs more than 2 bb');
      assumptions.push('straddle (cash-5.20-v1): every dealt seat is a live seat from the straddler (engine seat 0) on; earlier folds are steps of the path');
    } else if ((rake || straddle) && n >= 3 && posted[0] !== 0) refuse('unsupported-cash-feature', 'A protocol-5 study of 3+ seats needs posted[0] = 0');
    // path steps: every action of a live seat, in order
    const steps = [];
    hist.forEach((h, i) => { if (!foldedBefore.has(h.seat)) steps.push({ historyIndex: i, street: h.street, tableSeat: h.seat, engineSeat: live.findIndex((s) => s.seat === h.seat), position: h.position, type: h.type, toChips: h.type === 'raise' || h.type === 'call' ? h.to : null }); });
    // ICM
    let icm = null;
    if (payoff === 'icm') {
      const others = folded.map((s) => bbOf(s.stack, bb)).concat((tc.otherStacks || []).map((x) => bbOf(x, bb)));
      const count = n + others.length;
      if (count > 16) refuse('unsupported-payoff', 'ICM over ' + count + ' players (the engine takes at most 16)');
      if (others.some((x) => !(x > 0))) refuse('unsupported-payoff', 'ICM needs a positive stack for every other player');
      const payouts = tc.payouts.slice(0, count);
      if (!(payouts[0] > 0) || payouts.some((x, i) => !fin(x) || x < 0 || (i && x > payouts[i - 1]))) refuse('unsupported-payoff', 'ICM payouts must be descending with a positive first prize');
      icm = { start: live.map((s) => bbOf(s.startStack, bb)).concat(others), payouts, others };   // mw.cpp: start = study seats, then the others
      assumptions.push('ICM utility (prize units of tournamentContext.payouts): start = the live seats\' hand-start stacks, then ' + folded.length + ' seat(s) that folded before the root and ' + (tc.otherStacks || []).length + ' player(s) at other tables');
    } else assumptions.push(cash ? (rake ? 'chip EV after rake (cash-5.20-v1)' : 'chip EV') : 'chip EV (no ICM: opts.payoff is chip' + (tc ? '; a tournament context exists' : '') + ')');
    assumptions.push(folded.length ? folded.length + ' seat(s) folded before the root: not modelled (their cards stay in the deck); their antes (' + deadChips + ' chips) are dead money every live seat can win' : 'no seat folded before the root');
    assumptions.push('every live seat starts with the full uniform range of 1326 hands; the recorded line narrows them only through the solved strategy');
    assumptions.push('abstraction ' + (opts.abstraction || DEFAULTS.abstraction) + ': hands of one class (169 classes preflop, strength groups later) share one strategy row; EVs use the real cards');
    if (f.anteType === 'big-blind' && f.ante > 0) assumptions.push('big-blind ante: counted as the big blind\'s own side-pot contribution (EightMax); the Workbench keeps it as dead money in the main pot - the two differ only when a live seat is all-in for less than the big blind plus its ante');
    if (rake) assumptions.push('rake ' + f.rake.percent + '%' + (rake.cap ? ' capped at ' + rake.cap + ' bb' : ' uncapped') + (rake.capFrom ? ' (the cap for ' + f.dealtIn + ' players dealt in, rake.capsByPlayers)' : '') + ', continuous (the Workbench rounds the rake down to whole chips), no flop no drop');
    return { bb, n, heroE, live, folded, stacks, ownAnte, posted, common, pot0, deadChips, steps, firstVoluntary, bvb, straddle: !!straddle, rake, icm, payoff, cash, assumptions };
  }

  /** Human-readable model assumptions of the tree itself: no open limp, and every change the translation made to the size menus. */
  function sizeText(e) { return e.kind === 0 ? 'all-in' : e.kind === 2 ? Math.round(e.value * 1000) / 10 + '% of the pot' : e.kind === 3 ? e.value + 'x' : e.kind === 4 ? 'to ' + e.value + ' bb' : 'kind ' + e.kind + ' ' + e.value; }
  function treeAssumptions(noLimp, changes, menusOut) {
    const out = [];
    if (noLimp) out.push('no open limp in the tree (noLimp): before the first raise a player folds or raises; calling the big blind (a limp) or completing the small blind is not an option, although the Workbench rules allow it');
    for (const c of changes) {
      const word = c.which === 'bets' ? (c.street === 'preflop' ? 'open' : 'bet') : 'raise', menu = (((menusOut[c.street] || {})[c.which]) || []).filter((e) => e.origin === 'menu').map(sizeText);
      if (c.change === 'add') out.push('recorded size added to the tree: ' + c.street + ' ' + word + ' ' + sizeText(c) + ' (the hand\'s recorded size), next to the menu sizes ' + menu.join(', '));
      else if (c.change === 'replace') out.push('menu size replaced by the recorded size: ' + c.street + ' ' + word + ' ' + sizeText(c) + ' (step ' + c.step + ')');
      else if (c.change === 'drop') out.push('menu size dropped to make room: ' + c.street + ' ' + word + ' ' + sizeText(c));
      else if (c.change === 'cap') out.push('raise cap on the ' + c.street + ' set to ' + c.value + ' to reach the recorded line');
      else if (c.change === 'noLimp') out.push('limps are in the tree (noLimp off): ' + c.reason);
    }
    return out;
  }

  function specOf(S, menus, noLimp, opts) {
    const n = S.n, seed = opts.seed === undefined ? DEFAULTS.seed : opts.seed, rng = opts.rng === undefined ? DEFAULTS.rng : opts.rng, abstraction = opts.abstraction || DEFAULTS.abstraction;
    const sizes = {};
    for (const st of STREETS) { const m = menus[st]; sizes[String(LEN[st])] = { cap: m.cap, bets: m.bets.map((e) => [e.kind, e.value]), raises: m.raises.map((e) => [e.kind, e.value]) }; }
    const range = fullRange();
    const spec = { protocol: 4, algorithm: 'external', engine: 'EightMax multiway', n, board: [], anteOf: S.ownAnte.slice(), device: 'cpu', gpuMiB: 512,
      hands: Array.from({ length: n }, () => range.map((h) => h.slice())),
      rules: { stacks: S.stacks.slice(), prior: new Array(n).fill(0), folded: [], common: S.common, pot0: S.pot0, ownAnte: S.ownAnte.slice(), posted: S.posted.slice(),
        open: new Array(n).fill(true), pre: true, shove: false, noLimp, sizes },
      batchDeals: opts.batchDeals === undefined ? DEFAULTS.batchDeals : opts.batchDeals, weighting: DEFAULTS.weighting, regretMatching: DEFAULTS.regretMatching,
      actionStreams: opts.actionStreams || DEFAULTS.actionStreams, actionSeed: seed,
      state: { rng, actionRng: seed, iterations: 0, trainingDeals: 0, stateVisits: 0 } };
    if (abstraction !== 'exact') { spec.abstraction = abstraction; spec.groupKeys = { abstraction, small: new Array(n).fill(false) }; }
    if (S.icm) spec.icm = { start: S.icm.start.slice(), payouts: S.icm.payouts.slice(), others: S.icm.others.slice() };
    if (S.rake || S.straddle) {
      spec.protocol = 5; spec.baseProtocol = 4;
      spec.cash = { model: 'cash-5.20-v1' };
      if (S.rake) spec.cash.rake = S.rake.cap !== undefined ? { rate: S.rake.rate, cap: S.rake.cap } : { rate: S.rake.rate };
      if (S.straddle) spec.cash.straddle = { seat: 0, amount: 2 };
    }
    return spec;
  }

  /** The size [kind, value] that puts `target` at node s (see the header). */
  function sizeFor(s, target, street) {
    if (Math.abs(target - s.remaining) <= TOL) return { kind: 0, value: 0 };
    if (street === 'preflop') return s.count === 0 ? { kind: 4, value: target } : { kind: 3, value: target / s.price };
    if (!s.facing) return { kind: 2, value: (target - s.price) / s.pot };
    return { kind: 3, value: target / s.price };
  }

  /** Walk the steps; returns {ok, ...} or {need: {...}} (a change of menus / cap / noLimp) or throws a Refusal. */
  function walk(S, spec, menus, dp, opts) {
    const R = rulesOf(spec); let s = rootState(R);
    const out = [], used = new Set();
    const hero = { recorded: dp.recordedAction && opts.includeHeroAction !== false ? dp.recordedAction : null };
    const items = S.steps.concat([{ hero: true }]);
    for (let i = 0; i < items.length; i++) {
      const st = items[i], want = st.hero ? dp.street : st.street;
      while (s.kind === 1) s = nextStreet(R, s);
      if (s.kind !== 0) refuse('engine-rules-mismatch', 'The engine reaches a terminal before ' + (st.hero ? 'the hero decision' : 'step ' + i + ' (' + st.position + ' ' + st.type + ')'));
      const street = STREET_OF_LEN[s.length], wantE = st.hero ? S.heroE : st.engineSeat;
      if (street !== want || s.actor !== wantE) refuse('engine-rules-mismatch', 'The engine has ' + (S.live[s.actor] ? S.live[s.actor].position : 'seat ' + s.actor) + ' to act on the ' + street + ' where the record has ' + (S.live[wantE] ? S.live[wantE].position : '?') + ' on the ' + want,
        { step: i, engineActor: s.actor, engineStreet: street });
      const type = st.hero ? (hero.recorded ? hero.recorded.type : null) : st.type;
      const toChips = st.hero ? (hero.recorded && (hero.recorded.type === 'raise' || hero.recorded.type === 'call') ? hero.recorded.to : null) : st.toChips;
      const target = toChips === null ? null : toChips / S.bb;
      let slot = null;
      if (type === 'fold') { if (!s.facing) refuse('engine-rules-mismatch', 'A fold where the engine has nothing to call', { step: i }); slot = 0; }
      else if (type === 'check') { if (s.facing) refuse('engine-rules-mismatch', 'A check where the engine has a bet to call', { step: i }); slot = 0; }
      else if (type === 'call') {
        if (!s.facing) refuse('engine-rules-mismatch', 'A call where the engine has nothing to call', { step: i });
        if (s.callRemoved) return { need: { noLimp: false, step: i }, used };
        if (Math.abs(s.to[1] - target) > TOL) refuse('engine-rules-mismatch', 'The engine calls to ' + s.to[1] + ' bb where the record calls to ' + target + ' bb', { step: i });
        slot = 1;
      } else if (type === 'raise') {
        for (let j = s.firstRaiseSlot; j < s.k; j++) if (Math.abs(s.to[j] - target) <= TOL) { slot = j; break; }
        if (slot === null) {
          const g = s.gate;
          if (!g.respondent || !g.openOk || !g.reopenOk) {
            if (st.hero) slot = -1;   // the hero's own recorded raise cannot be in the tree: reported, not refused
            else refuse('unsupported-size', 'The engine offers no raise to ' + (S.live[s.actor] || {}).position + ' at step ' + i + ' (' + (!g.respondent ? 'no opponent can respond' : !g.reopenOk ? 'not reopened' : 'opening not allowed') + ')', { step: i });
          } else if (!g.capOk) {
            if (s.count + 1 > 8) { if (st.hero) slot = -1; else refuse('unsupported-size', 'More than 8 raises on the ' + street, { step: i }); }
            else return { need: { cap: { street, value: s.count + 1 }, step: i }, used };
          } else {
            // menu sizes within one chip of the recorded size at this node (they would map to the same Workbench action)
            const near = s.sizesUsed.filter((u) => Math.abs(u.to - target) * S.bb < 1).map((u) => u.idx);
            return { need: { size: { street, which: g.which, size: sizeFor(s, target, street), target, near }, step: i }, used };
          }
        }
        if (slot >= 0) s.sizesUsed.forEach((u) => { if (Math.abs(u.to - target) < EPS) used.add(street + ':' + s.gate.which + ':' + u.idx); });
      }
      if (st.hero) {
        // the hero may raise in the Workbench: give the hero the raise options the cap would cut
        if (dp.legal.canRaise && s.gate && s.gate.respondent && s.gate.openOk && s.gate.reopenOk && !s.gate.capOk && s.count + 1 <= 8) return { need: { cap: { street, value: s.count + 1 }, step: i }, used };
        return { ok: true, heroState: s, heroSlot: slot, steps: out, used };
      }
      out.push(Object.assign({}, st, { slot, engineTo: s.to[slot], toBB: target }));
      s = advance(R, s, slot);
    }
    return null;
  }

  function translateInner(dp, opts) {
    checkDP(dp);
    if (opts.rootStreet !== undefined && opts.rootStreet !== 'preflop') refuse('unsupported-street-root', 'Only a preflop root is supported (opts.rootStreet ' + opts.rootStreet + ')');
    if (opts.seed !== undefined && !(isInt(opts.seed) && opts.seed >= 0 && opts.seed <= 4294967295)) refuse('invalid-options', 'opts.seed is a whole number 0..4294967295');
    if (opts.rng !== undefined && !(isInt(opts.rng) && opts.rng >= 0 && opts.rng <= 4294967295)) refuse('invalid-options', 'opts.rng is a whole number 0..4294967295');
    if (opts.abstraction !== undefined && !['exact', 'compact', 'detailed'].includes(opts.abstraction)) refuse('invalid-options', 'opts.abstraction is exact, compact or detailed');
    if (opts.actionStreams !== undefined && !['shared', 'deal'].includes(opts.actionStreams)) refuse('invalid-options', 'opts.actionStreams is shared or deal');
    if (opts.batchDeals !== undefined && !(isInt(opts.batchDeals) && opts.batchDeals >= 1 && opts.batchDeals <= 64)) refuse('invalid-options', 'opts.batchDeals is 1..64');
    if (opts.noLimp !== undefined && typeof opts.noLimp !== 'boolean') refuse('invalid-options', 'opts.noLimp is a boolean');
    const S = setup(dp, opts), menus = menusFrom(opts);
    let noLimp = opts.noLimp === undefined ? true : opts.noLimp;
    const added = [];
    let res = null;
    for (let guard = 0; guard < 64; guard++) {
      const spec = specOf(S, menus, noLimp, opts);
      res = walk(S, spec, menus, dp, opts);
      if (!res) refuse('engine-rules-mismatch', 'The path does not reach the hero decision');
      if (res.ok) { res.spec = spec; break; }
      const nd = res.need;
      if (nd.noLimp === false) {
        if (opts.noLimp === true) refuse('unsupported-limp-line', 'The path holds a limp (or a small-blind complete) and opts.noLimp forces limps out of the tree', { step: nd.step });
        noLimp = false; added.push({ change: 'noLimp', value: false, reason: 'a limp on the path or the hero\'s recorded limp' }); continue;
      }
      if (nd.cap) { menus[nd.cap.street].cap = nd.cap.value; added.push({ change: 'cap', street: nd.cap.street, value: nd.cap.value }); continue; }
      if (nd.size) {
        const list = menus[nd.size.street][nd.size.which];
        const entry = { kind: nd.size.size.kind, value: nd.size.size.value, origin: 'recorded' };
        // the recorded size replaces an unused menu size within one chip of it at this node
        for (const j of nd.size.near.slice().sort((a, b) => b - a)) {
          if (list[j] && list[j].origin === 'menu' && list[j].kind !== 0 && !res.used.has(nd.size.street + ':' + nd.size.which + ':' + j)) {
            added.push({ change: 'replace', street: nd.size.street, which: nd.size.which, kind: list[j].kind, value: list[j].value, target: nd.size.target, step: nd.step });
            list.splice(j, 1);
          }
        }
        if (list.length >= 5) {
          // drop the last menu size that no recorded action uses (never an all-in)
          let drop = -1;
          for (let j = list.length - 1; j >= 0 && drop < 0; j--) if (list[j].origin === 'menu' && list[j].kind !== 0 && !res.used.has(nd.size.street + ':' + nd.size.which + ':' + j)) drop = j;
          if (drop < 0) refuse('unsupported-size', 'The ' + nd.size.street + ' ' + nd.size.which + ' list already holds 5 sizes the line needs', { step: nd.step });
          added.push({ change: 'drop', street: nd.size.street, which: nd.size.which, kind: list[drop].kind, value: list[drop].value });
          list.splice(drop, 1);
        }
        list.push(entry);
        added.push({ change: 'add', street: nd.size.street, which: nd.size.which, kind: entry.kind, value: entry.value, target: nd.size.target, step: nd.step });
        // the formula must give the target exactly; otherwise use an absolute size
        const spec2 = specOf(S, menus, noLimp, opts), chk = walk(S, spec2, menus, dp, opts);
        if (chk && chk.need && chk.need.size && chk.need.step === nd.step && entry.kind !== 4) { entry.kind = 4; entry.value = nd.size.target; added[added.length - 1].kind = 4; added[added.length - 1].value = nd.size.target; }
        else if (chk && chk.need && chk.need.size && chk.need.step === nd.step) refuse('unsupported-size', 'The size ' + nd.size.target + ' bb cannot be put exactly into the tree', { step: nd.step });
        continue;
      }
      refuse('engine-rules-mismatch', 'The translation did not settle');
    }
    if (!res || !res.ok) refuse('unsupported-size', 'The size search did not settle');
    // a dropped size must not be one a recorded step needs (re-walk proves every step)
    const spec = res.spec, hs = res.heroState;
    // expected node and cross-check with the decision point
    const bb = S.bb, live = S.live, near = (a, b) => Math.abs(a - b) <= TOL;
    const expected = { actor: S.heroE, street: dp.street, pot: hs.pot, price: hs.price, toCall: hs.price - hs.put[S.heroE], behind: hs.behind.slice(), committed: hs.total.slice(),
      actions: hs.to.map((to, slot) => ({ slot, kind: actionKind(hs, slot), to })) };
    const mism = [];
    if (!near(expected.pot, dp.pot / bb)) mism.push('pot ' + expected.pot + ' bb vs ' + dp.pot / bb);
    if (!near(expected.price, dp.currentBet / bb)) mism.push('price ' + expected.price + ' bb vs ' + dp.currentBet / bb);
    if (!near(expected.toCall, dp.legal.toCall / bb)) mism.push('to call ' + expected.toCall + ' bb vs ' + dp.legal.toCall / bb);
    live.forEach((s, e) => {
      if (!near(expected.behind[e], s.stack / bb)) mism.push(s.position + ' behind ' + expected.behind[e] + ' vs ' + s.stack / bb);
      if (!near(expected.committed[e], (s.committed - s.ante) / bb)) mism.push(s.position + ' committed ' + expected.committed[e] + ' vs ' + (s.committed - s.ante) / bb);
      if ((s.status === 'folded') !== !hs.live[e]) mism.push(s.position + ' live ' + hs.live[e] + ' vs status ' + s.status);
    });
    if (mism.length) refuse('engine-rules-mismatch', 'The engine node differs from the decision point: ' + mism.slice(0, 4).join('; '), { mismatches: mism });
    const heroCards = dp.hero.cards.map(cardIndex), heroComboId = comboId(heroCards[0], heroCards[1]);
    const path = res.steps.map((x) => x.slot), board = dp.board.map(cardIndex);
    const node = { path, board, rangeSeat: S.heroE, offset: heroComboId, limit: 1 };
    const evo = Object.assign({}, DEFAULTS.ev, opts.ev || {});
    const ev = { path: path.slice(), board: board.slice(), hands: [heroComboId], policy: 'average', method: evo.method, samples: evo.samples, seed: evo.seed, timeLimitMs: evo.timeLimitMs };
    const ra = dp.recordedAction;
    let recordedAction = null;
    if (ra) {
      const tBB = ra.to === null || ra.to === undefined ? null : ra.to / bb;
      let slot = null;
      if (ra.type === 'fold' && hs.facing) slot = 0;
      else if (ra.type === 'check' && !hs.facing) slot = 0;
      else if (ra.type === 'call' && hs.facing && !hs.callRemoved && near(hs.to[1], tBB)) slot = 1;
      else if (ra.type === 'raise') for (let j = hs.firstRaiseSlot; j < hs.k; j++) if (near(hs.to[j], tBB)) { slot = j; break; }
      recordedAction = { type: ra.type, toChips: ra.to === undefined ? null : ra.to, toBB: tBB, slot, inTree: slot !== null };
    }
    const menusOut = {};
    for (const st of STREETS) menusOut[st] = { cap: menus[st].cap, bets: menus[st].bets.map((e) => ({ kind: e.kind, value: e.value, origin: e.origin })), raises: menus[st].raises.map((e) => ({ kind: e.kind, value: e.value, origin: e.origin })) };
    const rootH = S.straddle ? (dp.history.length ? 0 : -1) : S.bvb ? (S.steps.length ? S.steps[0].historyIndex : -1) : S.firstVoluntary;
    const rootAt = rootH >= 0 && rootH < dp.history.length ? { historyIndex: rootH, seat: dp.history[rootH].seat, position: dp.history[rootH].position, type: dp.history[rootH].type, street: 'preflop' }
      : { historyIndex: -1, seat: dp.hero.seat, position: dp.hero.position, type: 'hero-decision', street: 'preflop' };
    return {
      ok: true, version: VERSION, engine: ENGINE, build: BUILD, spec, specCanonical: canonicalJSON(spec), node, ev, heroComboId, heroRangeIndex: heroComboId,
      liveSeats: live.map((s, e) => ({ engineSeat: e, tableSeat: s.seat, position: s.position })),
      expected, steps: res.steps.map((x) => ({ historyIndex: x.historyIndex, street: x.street, tableSeat: x.tableSeat, engineSeat: x.engineSeat, position: x.position, type: x.type, toChips: x.toChips, toBB: x.toBB, slot: x.slot, engineTo: x.engineTo })),
      recordedAction, menus: menusOut, changes: added,
      model: { rootAt, deadMoney: { chips: S.deadChips, bb: S.common, seats: S.folded.map((s) => ({ seat: s.seat, position: s.position, ante: s.ante })) }, assumptions: S.assumptions.concat(treeAssumptions(spec.rules.noLimp, added, menusOut)),
        payoff: S.icm ? 'icm' : S.rake ? 'chip-after-rake' : 'chip', protocol: spec.protocol, noLimp: spec.rules.noLimp, blindVersusBlind: S.bvb, straddle: S.straddle, chipsPerBB: bb },
    };
  }

  /** Translate a decision point. Never throws. */
  function translate(dp, opts) {
    try { return translateInner(dp, opts || {}); }
    catch (e) { if (e instanceof Refusal) return fail(e.code, e.message, e.details); return fail('invalid-decision-point', 'Translation error: ' + (e && e.message ? e.message : String(e))); }
  }

  // ------------------------------------------------------------------ engine output checks and action mapping
  /** The mwcli --node answer against the translation: the node is the hero's decision on the recorded line.
   *  opts: {requireKey: the hero hand's abstraction key must be in the table, requireRow: the hero hand must have a strategy row}. */
  function checkNode(tr, out, opts) {
    const problems = [], bad = (code, message) => problems.push({ code, message }), o = opts || {};
    try {
      if (!tr || tr.ok !== true) return { ok: false, problems: [{ code: 'no-translation', message: 'translation is not ok' }] };
      if (!isObj(out) || !isObj(out.node)) return { ok: false, problems: [{ code: 'node-missing', message: 'no node in the output' }] };
      const n = out.node, x = tr.expected, near = (a, b) => fin(a) && fin(b) && Math.abs(a - b) <= TOL;
      if (n.kind !== 'decision') bad('node-kind', 'node.kind ' + n.kind);
      if (n.actor !== x.actor) bad('node-actor', 'actor ' + n.actor + ' expected ' + x.actor);
      if (n.street !== x.street) bad('node-street', 'street ' + n.street + ' expected ' + x.street);
      if (!near(n.pot, x.pot)) bad('node-pot', 'pot ' + n.pot + ' expected ' + x.pot);
      if (!near(n.price, x.price)) bad('node-price', 'price ' + n.price + ' expected ' + x.price);
      for (const [k, kk] of [['behind', 'behind'], ['committed', 'committed']]) {
        if (!Array.isArray(n[k]) || n[k].length !== x[kk].length || n[k].some((v, i) => !near(v, x[kk][i]))) bad('node-' + k, k + ' ' + JSON.stringify(n[k]) + ' expected ' + JSON.stringify(x[kk]));
      }
      const acts = Array.isArray(out.actions) ? out.actions : [];
      if (acts.length !== x.actions.length || acts.some((a, i) => a.slot !== i || !near(a.to, x.actions[i].to))) bad('node-actions', 'actions ' + JSON.stringify(acts.map((a) => [a.slot, a.to])) + ' expected ' + JSON.stringify(x.actions.map((a) => [a.slot, a.to])));
      const hist = (Array.isArray(out.history) ? out.history : []).filter((h) => !h.chance);
      if (hist.length !== tr.steps.length) bad('history-length', 'history has ' + hist.length + ' decisions, the recorded line ' + tr.steps.length);
      tr.steps.forEach((st, i) => {
        const h = hist[i]; if (!h) return;
        if (h.seat !== st.engineSeat || h.slot !== st.slot) bad('history-step', 'step ' + i + ': engine seat ' + h.seat + ' slot ' + h.slot + ', expected ' + st.engineSeat + ' slot ' + st.slot);
        if (st.toBB !== null && !near(h.to, st.toBB)) bad('history-amount', 'step ' + i + ' (' + st.position + ' ' + st.type + '): engine to ' + h.to + ' bb, recorded ' + st.toBB + ' bb (' + st.toChips + ' chips)');
        if (st.type === 'fold' && h.action !== 'Fold') bad('history-step', 'step ' + i + ' is a fold, the engine says ' + h.action);
      });
      const boardOut = Array.isArray(n.board) ? n.board.slice() : [], b = tr.node.board.slice();
      const norm = (a) => a.length >= 3 ? a.slice(0, 3).sort((p, q) => p - q).concat(a.slice(3)) : a;
      if (JSON.stringify(norm(boardOut)) !== JSON.stringify(norm(b))) bad('node-board', 'board ' + JSON.stringify(boardOut) + ' expected ' + JSON.stringify(b));
      const items = out.hands && Array.isArray(out.hands.items) ? out.hands.items : [];
      const it = items.find((h) => h.i === tr.heroRangeIndex);
      if (!it) bad('hero-item-missing', 'no hand item ' + tr.heroRangeIndex + ' in the output');
      else {
        const c = it.cards.slice().sort((p, q) => p - q), want = tr.spec.hands[tr.node.rangeSeat][tr.heroRangeIndex].slice(1, 3);
        if (c[0] !== want[0] || c[1] !== want[1]) bad('hero-cards', 'hand item cards ' + JSON.stringify(it.cards) + ' expected ' + JSON.stringify(want));
        if (it.blocked) bad('hero-blocked', 'the hero hand is blocked by the board');
        if (o.requireKey && !(it.key && it.key.found)) bad('hero-key-not-found', 'the hero hand\'s abstraction key is not in the table');
        if (o.requireRow && it.row !== true) bad('hero-row-not-visited', 'the hero hand has no strategy row at this node yet (budget)');
      }
      if (out.hands && out.hands.seat !== undefined && out.hands.seat !== tr.node.rangeSeat) bad('hero-seat', 'hands.seat ' + out.hands.seat + ' expected ' + tr.node.rangeSeat);
    } catch (e) { bad('check-error', e.message); }
    return { ok: problems.length === 0, problems };
  }

  /** Workbench action ids for the engine's actions at the hero node (nodeOutput: the mwcli --node answer or {actions, node}). */
  function mapNodeActions(dp, out) {
    const problems = [], actions = [], notInTree = [];
    try {
      if (!isObj(dp) || !isObj(dp.legal) || !isObj(dp.hero) || !isObj(dp.format)) return { ok: false, actions, notInTree, problems: [{ code: 'invalid-decision-point', message: 'decision point missing' }] };
      const acts = isObj(out) && Array.isArray(out.actions) ? out.actions : Array.isArray(out) ? out : null;
      if (!acts) return { ok: false, actions, notInTree, problems: [{ code: 'no-actions', message: 'no engine actions' }] };
      const bb = dp.format.bb, L = dp.legal, bet = dp.hero.streetBet, facing = L.toCall > 0;
      const node = isObj(out) && isObj(out.node) ? out.node : null;
      if (node && typeof node.facing === 'boolean' && node.facing !== facing) problems.push({ code: 'facing-mismatch', message: 'the engine node ' + (node.facing ? 'faces' : 'does not face') + ' a bet; the decision point ' + (facing ? 'does' : 'does not') });
      for (const a of acts) {
        const exact = a.to * bb, chips = Math.round(exact), isWhole = Math.abs(exact - chips) <= 1e-6;
        let kind;
        if (a.name === 'Fold' || (facing && a.slot === 0)) kind = 'fold';
        else if (a.name === 'Check' || (!facing && a.slot === 0)) kind = 'check';
        else if (a.name === 'Call') kind = 'call';
        else kind = Math.abs(exact - L.maxRaiseTo) <= 1e-6 || a.name === 'All-in' ? 'all-in' : 'raise';
        const m = { slot: a.slot, name: a.name, engineTo: a.to, kind, id: null, toChips: null, toBB: null, exactChips: exact, rounded: false, legal: false, legalReason: '' };
        if (kind === 'fold') { m.id = 'fold'; m.toChips = bet; m.toBB = bet / bb; m.legal = !!L.canFold && facing; m.legalReason = m.legal ? '' : 'fold when checking is free'; }
        else if (kind === 'check') { m.id = 'check'; m.toChips = bet; m.toBB = bet / bb; m.legal = !!L.canCheck; m.legalReason = m.legal ? '' : 'check facing a bet'; }
        else if (kind === 'call') {
          m.id = 'call'; m.toChips = isWhole ? chips : exact; m.toBB = m.toChips / bb; m.rounded = false;
          m.legal = !!L.canCall && facing && isWhole && chips === bet + L.callAmount; m.legalReason = m.legal ? '' : 'call to ' + exact + ' chips, the decision point calls to ' + (bet + L.callAmount);
        } else if (kind === 'all-in') { m.id = 'all-in'; m.toChips = L.maxRaiseTo; m.toBB = L.maxRaiseTo / bb; m.rounded = Math.abs(exact - L.maxRaiseTo) > 1e-6;
          m.legal = !!L.canRaise && !m.rounded; m.legalReason = m.legal ? '' : !L.canRaise ? 'raising is not open' : 'the engine all-in ' + exact + ' chips is not maxRaiseTo ' + L.maxRaiseTo; }
        else {
          m.toChips = chips; m.toBB = chips / bb; m.rounded = !isWhole; m.id = 'raise:' + chips;
          m.legal = !!L.canRaise && chips >= L.minRaiseTo && chips <= L.maxRaiseTo; m.legalReason = m.legal ? '' : !L.canRaise ? 'raising is not open' : 'raise to ' + chips + ' outside ' + L.minRaiseTo + '..' + L.maxRaiseTo;
        }
        actions.push(m);
      }
      const ids = new Set(actions.map((a) => a.id));
      if (actions.filter((a) => a.id).length !== ids.size) problems.push({ code: 'duplicate-action', message: 'two engine actions map to one Workbench action' });
      if (facing && L.canFold && !ids.has('fold')) notInTree.push({ id: 'fold', kind: 'fold', reason: 'the tree has no fold here' });
      if (L.canCheck && !ids.has('check')) notInTree.push({ id: 'check', kind: 'check', reason: 'the tree has no check here' });
      if (facing && L.canCall && !ids.has('call')) notInTree.push({ id: 'call', kind: 'call', reason: 'the tree has no call here (noLimp: limps are not in the tree)' });
      if (L.canRaise) {
        const raises = actions.filter((a) => a.kind === 'raise' || a.kind === 'all-in');
        if (!raises.length) notInTree.push({ id: 'raise', kind: 'raise', minRaiseTo: L.minRaiseTo, maxRaiseTo: L.maxRaiseTo, reason: 'the tree has no raise here (raise cap, or no opponent can respond in the engine)' });
        else {
          if (!ids.has('all-in')) notInTree.push({ id: 'all-in', kind: 'all-in', toChips: L.maxRaiseTo, reason: 'the tree has no all-in here' });
          if (!L.allInOnly) notInTree.push({ id: 'raise-other-sizes', kind: 'raise', minRaiseTo: L.minRaiseTo, maxRaiseTo: L.maxRaiseTo, reason: 'raise sizes other than ' + raises.map((r) => r.toChips).join(', ') + ' chips are not in the tree' });
        }
      }
      for (const a of actions) if (!a.legal) problems.push({ code: 'engine-action-illegal', message: 'slot ' + a.slot + ' (' + a.name + ' ' + a.engineTo + ' bb): ' + a.legalReason });
    } catch (e) { problems.push({ code: 'map-error', message: e.message }); }
    return { ok: problems.length === 0, actions, notInTree, problems };
  }

  return Object.freeze({ VERSION, ENGINE, BUILD, EPS, TOL, CODES, DEFAULTS, MENU_PRESETS, MEASURED_FIRST_INTEGRATION, STREETS, cardIndex, comboId, fullRange, canonicalJSON, emulate,
    translate, checkNode, mapNodeActions });
});
