(function (EM) {
'use strict';
// Preflop game-tree model for MTTs: 2-8 players, 10-100bb+ (approximate).
// Tree: first-in players fold, raise or (when shallow) jam. Facing a raise, players fold, call, raise to the
// next level or jam. Levels: open, 3-bet (a squeeze when someone has called), 4-bet, 5-bet all-in.
// At most three players enter a pot, and players who haven't put money in voluntarily fold to 3-bets.
// Preflop is solved with vector CFR over the 169 hand classes, with pairwise card removal. Pots that end
// without an all-in are valued with an equity-realization model (position, playability, stack-to-pot
// ratio) instead of a postflop solve; all-ins use exact heads-up equities; three-way pots combine the
// pairwise results.
const NC = 169;
const MODEL19 = 'pf-5.19-v1';
const MODEL20 = 'cash-5.20-v1';
// 5.27 (plan-5.27.json item 13(b)), for measurement only: cash-5.20-v1 with a straddle in which the small blind and the
// big blind may limp (complete to 2 bb) when nobody has entered, and the straddler closes a limped pot (check, raise, all-in)
const MODEL27SL = 'cash-5.27-sl-v1';
// 5.28 (plan-5.28.json item 3): cash-5.20-v1 with a rake growth factor per pot type, chosen by the raise level of the pot
// when it sees the flop: limped (level 0), single-raised (1), 3-bet including squeezes (2), 4-bet and above (3 and 4).
// Values from 5.27 item 11 (rule R11): single-raised CONSISTENT with 2.4 at 6 and 8 seats and 100 to 250 bb, kept; 3-bet
// pot DIFFERS, 1.856 [1.825, 1.883] ('BTN Raise 2.5, SB 3-bet 10, BTN Call', 6 seats, 100 bb); limped UNRESOLVED (2.561,
// all 16 flops stopped at the iteration limit), kept at 2.4; 4-bet and above not measured, kept at 2.4. No straddle: the
// straddled charts stay cash-5.20-v1 (item 4).
const MODEL28PT = 'cash-5.28-pt-v1';
const PT_TYPES = ['limped', 'raised', 'threeBet', 'fourBet'];
const PT_GROWTH = Object.freeze({ limped: 2.4, raised: 2.4, threeBet: 1.856, fourBet: 2.4 });
// 5.29 (plan-5.29.json item 8): the 5.18 model (the rules of the shipped library) with ONE correction in three-way pots
// that see a flop: for the first seat to act after the flop, F, the logit of every pairwise share of F against another
// player is lowered by first3 and the share of that player against F raised by first3 (the two still add up to one).
// Pairs without F, heads-up pots, all-in pots and four-way pots are unchanged; ICM is refused (the correction was
// measured in chip pots). With first3 = 0 it is the 5.18 model, value for value and byte for byte.
const MODEL29 = 'pf-5.29-3w-v1';
const FOLD = 0, CALL = 1, RAISE = 2, JAM = 3;
const TRAIN = 0, REC = 1, EXPL = 2;
const ALPH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

// Playability features of a hand class (index 0 = ace): pair, suited, suited ace, connector,
// one-gapper, two-gapper, disconnected offsuit (grows with the gap), weak offsuit kicker, offsuit
// with no card above ten.
const BONUS_DEFAULT = [0.12, 0.22, 0.06, 0.12, 0.07, 0.03, -0.08, -0.06, -0.05];   // 2.4 hand-tuned
const BONUS_FIT = [0.242, 0.158, -0.022, 0.081, 0.072, 0.068, 0.056, -0.08, 0.181]; // fitted to flop solves
function playFeatures(k) {
  const r = (k / 13) | 0, c = k % 13, f = new Float64Array(9);
  if (r === c) { f[0] = 1; return f; }
  const hi = Math.min(r, c), lo = Math.max(r, c), suited = r < c, gap = lo - hi - 1;
  if (suited) { f[1] = 1; if (hi === 0) f[2] = 1; }
  if (gap === 0) f[3] = 1; else if (gap === 1) f[4] = 1; else if (gap === 2) f[5] = 1;
  if (!suited) { if (gap >= 3) f[6] = 1 + 0.5 * Math.min(5, gap - 3); if (lo >= 8) f[7] = lo - 7; if (hi >= 4) f[8] = 1; }
  return f;
}
function playBonus(k, w = BONUS_DEFAULT) {
  // how well a hand plays postflop beyond its raw equity (logit units at full depth)
  const f = playFeatures(k); let b = 0;
  for (let i = 0; i < 9; i++) b += f[i] * w[i];
  return b;
}
const f1 = (x) => (Math.round(x * 10) / 10).toString();

function defaultSizes(S) {
  return { open: S <= 30 ? 2 : S <= 60 ? 2.2 : 2.3, sbOpen: 3, iso: S <= 30 ? 3 : 3.5, threeBetIP: S <= 40 ? 2.75 : 3, threeBetOOP: S <= 40 ? 3.5 : 4, fourBet: 2.3 };
}
// 5.20: the sizes of the cash model at every depth; with a straddle the default opens are doubled
function cashSizes(straddle) {
  return { open: straddle ? 5 : 2.5, sbOpen: straddle ? 6 : 3, iso: 4, threeBetIP: 3, threeBetOOP: 4, fourBet: 2.3, fiveBet: 2.2 };
}
// 5.20: the rake growth factor at depth S: a number, or a table {S: g} read in log S between two of its depths and
// beyond the deepest two, the value of its shallowest depth below that depth; never below 1
function growthAt(gr, S) {
  const bad = () => new Error('The rake growth is a number of at least 1 or a table {stack: growth} of such numbers');
  if (gr == null) return 1;
  if (typeof gr === 'number') { if (!(gr >= 1 && Number.isFinite(gr))) throw bad(); return gr; }
  if (typeof gr !== 'object' || Array.isArray(gr)) throw bad();
  const pts = Object.keys(gr).map(k => [+k, gr[k]]).sort((a, b) => a[0] - b[0]);
  if (!pts.length || pts.some(([s, g]) => !(s > 0 && Number.isFinite(s)) || typeof g !== 'number' || !(g >= 1 && Number.isFinite(g)))) throw bad();
  const hit = pts.find(x => x[0] === S);
  let g;
  if (hit) g = hit[1];
  else if (S < pts[0][0] || pts.length === 1) g = pts[0][1];
  else {
    let i = 1; while (i < pts.length - 1 && S > pts[i][0]) i++;
    const [s0, g0] = pts[i - 1], [s1, g1] = pts[i];
    g = g0 + (g1 - g0) * Math.log(S / s0) / Math.log(s1 / s0);
  }
  return g < 1 ? 1 : g;
}

function DeepTree(cfg) {
  const TB = EM.initPushFoldTables();
  const n = cfg.n | 0;
  if (n < 2 || n > 8) throw new Error('Choose 2 to 8 players');
  // 5.20, option model:'cash-5.20-v1' (cash games): no ante by default, the cash sizes with a 5-bet level, a straddle
  // by seat 0 (straddle: true) and rake {rate, cap, growth} at every pot that sees a flop (mkShow, showVals).
  const SL = cfg.model === MODEL27SL, PT = cfg.model === MODEL28PT, CASH = cfg.model === MODEL20 || SL || PT, STRAD = CASH && cfg.straddle === true;
  if (SL && !STRAD) throw new Error('Model "' + MODEL27SL + '" is a straddled tree: give straddle: true');
  if (PT && STRAD) throw new Error('Model "' + MODEL28PT + '" has no straddle: straddled charts stay ' + MODEL20);
  // stacks: one depth for everyone, or one per seat (used with ICM)
  const ST = Float64Array.from({ length: n }, (_, p) => cfg.stacks && cfg.stacks[p] != null ? +cfg.stacks[p] : +cfg.stack);
  if (ST.some(x => !(x >= 5 && x <= 250))) throw new Error('Stacks must be between 5 and 250bb');
  const S = cfg.stacks ? ST.reduce((a, b) => a + b, 0) / n : +cfg.stack;   // table depth for default sizes
  const sbSeat = n - 2, bbSeat = n - 1;
  const anteType = cfg.anteType || (CASH ? 'none' : EM.MTT_ANTE.anteType), anteAmt = cfg.ante == null ? EM.MTT_ANTE.ante : +cfg.ante;
  const dead = new Float64Array(n), blind = new Float64Array(n), L = new Float64Array(n);
  for (let p = 0; p < n; p++) {
    const bl = p === bbSeat ? 1 : p === sbSeat ? 0.5 : STRAD && p === 0 ? 2 : 0;
    if (anteType === 'classic') { dead[p] = Math.min(anteAmt, ST[p]); blind[p] = Math.min(bl, ST[p] - dead[p]); }
    else if (anteType === 'bba') { blind[p] = Math.min(bl, ST[p]); dead[p] = p === bbSeat ? Math.min(anteAmt, ST[p] - blind[p]) : 0; }
    else blind[p] = Math.min(bl, ST[p]);
    L[p] = ST[p] - dead[p];            // chips that can be bet
  }
  if (STRAD && !(L[0] > 2 + 1e-9)) throw new Error('The straddler needs more than 2 bb');
  // effective depth for jam options: your stack or the biggest other stack, whichever is smaller
  const effS = Float64Array.from({ length: n }, (_, x) => { let m = 0; for (let y = 0; y < n; y++) if (y !== x) m = Math.max(m, ST[y]); return Math.min(ST[x], m); });
  const pos = EM.pfPositions(n);
  const isBlind = (x) => x === sbSeat || x === bbSeat || (STRAD && x === 0);   // 5.20: the straddler is sized as a blind
  const postOrder = (s) => EM.postflopOrder(s, n);
  const D = CASH ? cashSizes(STRAD) : defaultSizes(S);
  const sz = {
    open: +cfg.open || D.open, sbOpen: +cfg.sbOpen || D.sbOpen, iso: +cfg.iso || D.iso,
    m3ip: +cfg.threeBetIP || D.threeBetIP, m3oop: +cfg.threeBetOOP || D.threeBetOOP, m4: +cfg.fourBet || D.fourBet
  };
  if (CASH) sz.m5 = +cfg.fiveBet || D.fiveBet;
  // 5.20: sizes given with a straddle are raise-to amounts (from above 2 to below 4 they merge into the raise to 4)
  if (STRAD && ((+cfg.open && +cfg.open <= 2) || (+cfg.sbOpen && +cfg.sbOpen <= 2))) throw new Error('With a straddle the opening size must be above 2 bb');
  const openJamMax = cfg.openJamMax != null ? +cfg.openJamMax : 30;
  const threeJamMax = cfg.threeJamMax != null ? +cfg.threeJamMax : 50;
  const GAMMA = cfg.gamma || 3;
  // 5.19, option model:'pf-5.19-v1' (without it this is the model of 5.18, bit for bit): up to four players may
  // enter a pot, a player who has not entered may call or re-raise a 3-bet, and heads-up pots listed in cfg.solved
  // are valued with hand values taken from postflop solves (see showVals).
  if (cfg.model != null && cfg.model !== MODEL19 && cfg.model !== MODEL29 && !CASH) throw new Error('Unknown preflop model "' + cfg.model + '" (this program knows ' + MODEL19 + ', ' + MODEL29 + ', ' + MODEL20 + ' and ' + MODEL28PT + ')');
  const M19 = cfg.model === MODEL19, W3 = cfg.model === MODEL29;
  if (!W3 && cfg.first3 != null) throw new Error('first3 needs model "' + MODEL29 + '"');
  if (W3 && !(typeof cfg.first3 === 'number' && cfg.first3 >= -3 && cfg.first3 <= 3)) throw new Error('Model "' + MODEL29 + '" needs first3, a number from -3 to 3');
  if (W3 && cfg.icm != null) throw new Error('ICM is not available with model "' + MODEL29 + '": its correction was measured in chip pots');
  const F3 = W3 ? +cfg.first3 : 0;
  if (!M19 && !CASH && (cfg.maxIn != null || cfg.cold != null || cfg.solved != null)) throw new Error('maxIn, cold and solved need model "' + MODEL19 + '"');
  // 5.20: the cash model has the 5.18 rules by default (maxIn 3, cold false) and accepts maxIn 4 and cold true
  if (!CASH && (cfg.rake != null || cfg.straddle != null || cfg.fiveBet != null)) throw new Error('rake, straddle and fiveBet need model "' + MODEL20 + '"');
  if (CASH && cfg.straddle != null && cfg.straddle !== true && cfg.straddle !== false) throw new Error('straddle is true or false');
  if (STRAD && n < 3) throw new Error('A straddle needs three or more players');
  if (CASH && cfg.solved != null) throw new Error('Solved values are not available with model "' + (PT ? MODEL28PT : MODEL20) + '"');
  if (CASH && cfg.icm != null) throw new Error('ICM is not available with model "' + (PT ? MODEL28PT : MODEL20) + '": it values chips');
  const MAXIN = M19 ? (cfg.maxIn == null ? 4 : +cfg.maxIn) : CASH ? (cfg.maxIn == null ? 3 : +cfg.maxIn) : 3, COLD = (M19 && cfg.cold !== false) || (CASH && cfg.cold === true);
  if (MAXIN !== 3 && MAXIN !== 4) throw new Error('maxIn is 3 or 4');
  if (MAXIN === 4 && cfg.icm && cfg.icm.payouts && cfg.icm.payouts.length) throw new Error('Four-way pots are available with chip values only: use maxIn 3 with ICM');
  const RAISECAP = 0.45, flatCall = cfg.flatCall !== false, flatRaise = cfg.flatRaise === true, sbLimp = cfg.sbLimp !== false && !STRAD;   // 5.20: no limps in a straddled pot
  // realization model parameters, fitted (2.5) to EightMax's own postflop solves: 80 flop solves
  // (20 stratified flops x BTN-vs-BB and SB-vs-BB single-raised pots at 25bb and 60bb, 0.5% pot
  // exploitability), least squares on each hand class's pot share. Out-of-sample error on held-out
  // flops fell 14-19% against the 2.4 hand-tuned values (delta .05, aK .6, gK 2.2, kDeep .1, agg 0).
  const RZ = Object.assign({ delta: 0.055, aK: 0.272, gK: 2.233, kDeep: 0.113, agg: 0.041, kRef: 4.5, mK: 0.142, bonus: BONUS_FIT }, cfg.realization || {});
  // ICM payoffs (payout units): prize equity of every seat at each terminal, with players at other tables included
  const ICM = cfg.icm && cfg.icm.payouts && cfg.icm.payouts.length ? { payouts: cfg.icm.payouts.map(Number), others: (cfg.icm.others || []).map(Number).filter(x => x > 0) } : null;
  if (ICM && n + ICM.others.length > 16) throw new Error('ICM supports up to 16 players in total');
  // 5.20: the rake of the cash model
  let RK = null;
  if (CASH && cfg.rake != null) {
    const r = cfg.rake, rate = +r.rate;
    if (typeof r !== 'object' || !(rate > 0 && rate <= 0.25)) throw new Error('The rake rate must be above 0 and at most 0.25');
    if (r.cap != null && !(+r.cap > 0 && Number.isFinite(+r.cap))) throw new Error('The rake cap must be above 0 bb');
    if (!PT) RK = { rate, capped: r.cap != null, cap: r.cap == null ? Infinity : +r.cap, g: growthAt(r.growth, S) };
    else {
      // 5.28: growth {limped, raised, threeBet, fourBet}, each a number or a depth table as growthAt reads it; absent = PT_GROWTH
      const gr = r.growth == null ? PT_GROWTH : r.growth;
      if (typeof gr !== 'object' || Array.isArray(gr) || Object.keys(gr).length !== 4 || PT_TYPES.some(k => gr[k] == null)) throw new Error('Model "' + MODEL28PT + '" takes a rake growth for each pot type: {limped, raised, threeBet, fourBet}');
      const byType = {}; for (const k of PT_TYPES) byType[k] = growthAt(gr[k], S);
      RK = { rate, capped: r.cap != null, cap: r.cap == null ? Infinity : +r.cap, byType, byLevel: [byType.limped, byType.raised, byType.threeBet, byType.fourBet, byType.fourBet] };
    }
  }

  // ---------------- tree ----------------
  const nodes = [];
  let solvedUsed = 0;
  const potOf = (cb) => { let s = 0; for (let p = 0; p < n; p++) s += dead[p] + cb[p]; return s; };
  const clone = (st) => ({ acted: st.acted.slice(), fullRaise: st.fullRaise, cb: Float64Array.from(st.cb), inH: Uint8Array.from(st.inH), need: Uint8Array.from(st.need), vol: st.vol.slice(), flat: st.flat.slice(), lvl: st.lvl, bet: st.bet, agg: st.agg });
  function nextActor(st, last) {
    for (let k = 1; k <= n; k++) {
      const x = (last + k + n) % n;
      if (!st.inH[x] || !st.need[x] || st.cb[x] >= L[x] - 1e-9) continue;
      if (st.cb[x] < st.bet - 1e-9 || st.inH.some((v, p) => v && p !== x && st.cb[p] < L[p] - 1e-9)) return x;
    }
    return -1;
  }
  const kOf = (spr) => (spr <= RZ.kRef ? spr / RZ.kRef : 1 + RZ.kDeep * Math.log(spr / RZ.kRef));
  function build(st, last, line) {
    for (;;) {
      let inCount = 0; for (let p = 0; p < n; p++) inCount += st.inH[p];
      if (inCount === 1) {
        const w = st.inH.indexOf(1), nd = { type: 1, w, cb: Float64Array.from(st.cb), line };
        nd.pot = potOf(nd.cb); nd.id = nodes.length; nodes.push(nd); return nd.id;
      }
      const x = nextActor(st, last);
      if (x < 0) return mkShow(st, line);
      const isVol = st.vol.includes(x);
      // uninvolved players fold to 3-bets and to full pots; cold-callers fold to squeezes
      if (st.lvl >= 1 && ((!isVol && (st.lvl >= (COLD ? 3 : 2) || st.vol.length >= MAXIN)) || (st.lvl >= 2 && st.flat.includes(x) && !flatCall))) {
        const ns = clone(st); ns.inH[x] = 0; ns.need[x] = 0; ns.vol = ns.vol.filter(y => y !== x); ns.flat = ns.flat.filter(y => y !== x);
        if (!isVol) { st = ns; last = x; continue; }
        // a cold-caller folding to a squeeze: keep a pass-through node so its result is booked
        const nd = { type: 3, x, cb: Float64Array.from(st.cb), vol: st.vol.slice(), line };
        nd.pot = potOf(nd.cb); nd.id = nodes.length; nodes.push(nd);
        nd.child = build(ns, x, line.concat([{ x, kind: FOLD, label: 'Fold', auto: true }]));
        return nd.id;
      }
      return mkDecision(st, x, line);
    }
  }
  function mkShow(st, line) {
    const P = []; for (let p = 0; p < n; p++) if (st.inH[p]) P.push(p);
    const cb = Float64Array.from(st.cb);
    const paid = Array.from({length: n}, (_, p) => p).sort((a, b) => cb[b] - cb[a]);
    if (cb[paid[0]] > cb[paid[1]]) cb[paid[0]] = cb[paid[1]];
    const behind = Array.from(cb, (v, p) => Math.max(0, L[p] - v));
    const left = P.map(p => behind[p]).sort((a,b) => b-a)[1];
    const allIn = left <= 1e-9;
    const pot = potOf(cb), spr = left / pot;
    const pots = EM.potLayers(cb, st.inH, dead.reduce((a,b) => a+b, 0));
    const nd = { type: 2, players: P, cb, behind, pots, pot, allIn, spr, kb: Math.round(kOf(spr) / 0.05), agg: st.agg, line };
    if (M19) {
      nd.key = line.filter(e => e.kind !== FOLD).map(e => e.x + ':' + e.label).join('|');   // the folds follow from the rest
      const sv = cfg.solved && cfg.solved[nd.key];
      if (sv) {
        if (P.length !== 2 || allIn) throw new Error('Solved values are for heads-up pots without an all-in: ' + nd.key);
        nd.sol = {};
        for (const p of P) { const c = sv[p]; if (!c || c.length !== NC || Array.prototype.some.call(c, v => !Number.isFinite(v))) throw new Error('Solved values need 169 finite numbers for each of the two players: ' + nd.key); nd.sol[p] = Float64Array.from(c); }
        solvedUsed++;
      }
    } else if (CASH) nd.key = line.filter(e => e.kind !== FOLD).map(e => e.x + ':' + e.label).join('|');
    // 5.20: rake at a pot that sees a flop: all-in min(cap, rate P); otherwise min(cap, rate P g, rate (P + players * left));
    // three- and four-way layers are scaled by (P - R) / P (the heads-up value takes R in showVals)
    if (RK) {
      let R = RK.rate * pot;
      if (!allIn) { R = R * (PT ? RK.byLevel[Math.min(st.lvl, 4)] : RK.g); const most = RK.rate * (pot + P.length * left); if (most < R) R = most; }
      if (RK.capped && R > RK.cap) R = RK.cap;
      nd.rake = R;
      if (P.length > 2) { const f = (pot - R) / pot; nd.grossPots = pots; nd.pots = pots.map(l => ({ amount: l.amount * f, eligible: l.eligible })); }
    }
    nd.id = nodes.length; nodes.push(nd); return nd.id;
  }
  function mkDecision(st, x, line) {
    const nd = { type: 0, x, acts: [], cb: Float64Array.from(st.cb), vol: st.vol.slice(), lvl: st.lvl, bet: st.bet, line };
    nd.pot = potOf(nd.cb); nd.id = nodes.length; nodes.push(nd);
    const isVol = st.vol.includes(x), left = L[x];
    nd.toCall = Math.max(0, Math.min(st.bet, left) - st.cb[x]);
    let A = [{ kind: FOLD, to: st.cb[x], label: 'Fold' }];
    if (st.lvl === 0 && (SL ? x === 0 && st.vol.length >= 1 : x === bbSeat && st.vol.length === 1)) {
      // the small blind limped: check, isolate or jam
      A = [{ kind: CALL, to: st.bet, label: 'Check' }];
      let jamOk = effS[x] <= openJamMax;
      const iso = SL ? 2 * sz.iso : sz.iso;   // 5.27: with a straddle the isolation is doubled, as the opens are
      if (iso <= RAISECAP * left && iso > st.bet) A.push({ kind: RAISE, to: iso, label: 'Raise ' + f1(iso) }); else jamOk = true;
      if (jamOk) A.push({ kind: JAM, to: left, label: 'All-in ' + f1(left) });
    } else if (st.lvl === 0) {
      const O = x === sbSeat && n > 2 ? sz.sbOpen : sz.open;
      let jamOk = effS[x] <= openJamMax;
      if (x === sbSeat && sbLimp && st.bet > st.cb[x]) A.push({ kind: CALL, to: st.bet, label: 'Limp' });
      else if (SL && (x === sbSeat || x === bbSeat) && st.bet > st.cb[x]) A.push({ kind: CALL, to: st.bet, label: 'Limp' });   // 5.27: blinds limp a straddled pot
      if (O <= RAISECAP * left && O > st.bet) A.push({ kind: RAISE, to: O, label: 'Raise ' + f1(O) }); else jamOk = true;
      if (jamOk) A.push({ kind: JAM, to: left, label: 'All-in ' + f1(left) });
    } else {
      // calls: anyone already in, a single cold-caller, or the big blind closing a three-way pot
      // 5.20: with a straddle the straddler closes a three-way pot instead of the big blind; maxIn 4 as in pf-5.19-v1
      if (isVol || st.vol.length === 1 || (x === (STRAD ? 0 : bbSeat) && st.lvl === 1 && st.vol.length < MAXIN) || ((M19 || CASH) && MAXIN === 4 && st.vol.length < MAXIN)) A.push({ kind: CALL, to: Math.min(st.bet, left), label: st.bet >= left - 1e-9 ? 'Call all-in' : 'Call ' + f1(nd.toCall) });
      if (st.bet < left - 1e-9 && !(st.lvl >= 2 && st.flat.includes(x) && !flatRaise)) {
        let R = null, jamOk = false, name = '';
        if (st.lvl === 1) { const callers = st.vol.filter(y => y !== x && y !== st.agg).length; R = st.bet * ((isBlind(x) ? sz.m3oop : sz.m3ip) + callers); jamOk = effS[x] <= threeJamMax; name = callers ? 'Squeeze' : '3-bet'; }
        else if (st.lvl === 2) { R = st.bet * sz.m4; jamOk = left <= 10 * st.bet; name = '4-bet'; }
        else if (CASH && st.lvl === 3) { R = st.bet * sz.m5; jamOk = true; name = '5-bet'; }   // 5.20: the all-in stays
        else jamOk = true;
        if (R != null) { if (R <= RAISECAP * left) A.push({ kind: RAISE, to: R, label: name + ' ' + f1(R) }); else jamOk = true; }
        if (jamOk) A.push({ kind: JAM, to: left, label: 'All-in ' + f1(left) });
      }
    }
    const canRaise = EM.raiseIsOpen(st.acted[x], st.bet, st.fullRaise) &&
      st.inH.some((v,p) => p !== x && v && L[p] > st.bet + 1e-9);
    A = A.filter(a => a.kind < RAISE || (canRaise && a.to > st.bet + 1e-9));
    for (const a of A) if (a.kind === RAISE) {
      a.to = Math.min(left, Math.max(a.to, st.bet + st.fullRaise));
      if (a.to >= left - 1e-9) { a.kind = JAM; a.label = 'All-in ' + f1(left); }
      else a.label = a.label.split(' ')[0] + ' ' + f1(a.to);
    }
    A = A.filter((a, i) => !A.slice(0,i).some(b => b.kind === a.kind && Math.abs(b.to - a.to) < 1e-9));
    nd.acts = A;
    for (const a of A) {
      const ns = clone(st); ns.need[x] = 0;
      if (a.kind === FOLD) { ns.inH[x] = 0; ns.vol = ns.vol.filter(y => y !== x); ns.flat = ns.flat.filter(y => y !== x); }
      else {
        ns.cb[x] = a.to; if (!isVol) ns.vol.push(x);
        if (a.kind === CALL && st.lvl === 1 && !isVol) ns.flat.push(x); else if (a.kind !== CALL) ns.flat = ns.flat.filter(y => y !== x);
        ns.acted[x] = a.to;
        if (a.to > st.bet + 1e-9) { ns.fullRaise = Math.max(st.fullRaise, a.to - st.bet); ns.bet = a.to; ns.lvl = st.lvl + 1; ns.agg = x; for (let y = 0; y < n; y++) if (y !== x && ns.inH[y]) ns.need[y] = 1; }
      }
      a.child = build(ns, x, line.concat([{ x, kind: a.kind, label: a.label }]));
    }
    return nd.id;
  }
  if (ST.some((v,p) => v <= dead[p] + blind[p] + 1e-9)) throw new Error('For the preflop model every seat must have chips behind after posting.');
  const st0 = { acted: new Float64Array(n).fill(-1), fullRaise: 1, cb: Float64Array.from(blind), inH: new Uint8Array(n).fill(1), need: new Uint8Array(n).fill(1), vol: [], flat: [], lvl: 0, bet: Math.max(...blind), agg: -1 };
  if (STRAD) st0.fullRaise = 2;   // 5.20: price 2, minimum raise to 4; seat 1 acts first and the straddler last
  build(st0, STRAD ? 0 : -1, []);
  if (M19 && cfg.solved && solvedUsed !== Object.keys(cfg.solved).length) throw new Error('Solved values name a pot this tree does not have (' + solvedUsed + ' of ' + Object.keys(cfg.solved).length + ' found)');
  const decs = nodes.filter(d => d.type === 0);
  for (const d of decs) {
    const m = d.acts.length * NC;
    d.R = new Float64Array(m); d.SS = new Float64Array(m); d.cur = new Float64Array(m).fill(1 / d.acts.length); d.avg = Float64Array.from(d.cur);
  }

  // Every weak ranking of three seats, including ties for first, ties for second and a board chop.
  const orders = [[2,1,0],[2,0,1],[1,2,0],[0,2,1],[1,0,2],[0,1,2],
    [1,1,0],[1,0,1],[0,1,1],[0,0,1],[0,1,0],[1,0,0],[0,0,0]];
  const pairs = [[0,1],[0,2],[1,2]];
  const relations = orders.map(row => pairs.map(([i,j]) => 1 + Math.sign(row[i] - row[j])));
  let icmScale = 1;
  if (ICM) {
    const start = [...ST, ...ICM.others], chips = start.reduce((a, b) => a + b, 0);
    icmScale = ICM.payouts.reduce((a,b) => a+b, 0) / chips;
    if (!(icmScale > 0)) throw new Error('Enter a positive prize pool');
    const cache = new Map();
    const icmOf = fin => {
      const key = fin.join(',');
      if (!cache.has(key)) cache.set(key, Float64Array.from(EM.icmWithBusts([...fin, ...ICM.others], start, ICM.payouts).slice(0,n)));
      return cache.get(key);
    };
    for (const nd of nodes) {
      if (nd.type === 1) {
        const f = Float64Array.from({length:n}, (_, p) => L[p] - nd.cb[p]);
        f[nd.w] += nd.pot; nd.U = icmOf(f);
      } else if (nd.type === 2) {
        const scores = new Float64Array(n);
        const outcome = order => {
          nd.players.forEach((p,i) => { scores[p] = order[i]; });
          return icmOf(EM.awardPots(nd.pots, scores, nd.behind));
        };
        if (nd.players.length === 2) {
          nd.UW = { [nd.players[0]]: outcome([1,0]), [nd.players[1]]: outcome([0,1]) };
          nd.UT = outcome([0,0]);
        } else nd.orderU = orders.map(outcome);
      }
    }
  }

  // ---------------- payoff matrices ----------------
  const MT = TB.MT, W = TB.W, T = TB.T, pi = TB.pi;
  const MEQT = new Float64Array(NC * NC);
  for (let k = 0; k < NC * NC; k++) MEQT[k] = TB.MWT[k] + 0.5 * TB.MTT[k];
  const bonus = Float64Array.from({ length: NC }, (_, k) => playBonus(k, RZ.bonus || BONUS_DEFAULT));
  const LG = new Float64Array(NC * NC);
  for (let h = 0; h < NC; h++) for (let y = 0; y < NC; y++) {
    const eq = Math.min(0.999, Math.max(0.001, W[h * NC + y] + 0.5 * T[h * NC + y]));
    LG[h * NC + y] = Math.log(eq / (1 - eq));
  }
  const shareCache = new Map();
  // 5.29: the first of the players P to act after the flop
  const first3Of = (P) => P.reduce((f, p) => (postOrder(p) < postOrder(f) ? p : f), P[0]);
  function shareMat(kb, ip, ag, lev = false, fx = 0) {
    // transposed: A[y*NC+h] = P(y|h) * share of the player holding h against y
    // ip: holder of h acts last postflop; ag: +1 holder was the last raiser, -1 the opponent was
    // lev: heads-up chip pots only. Postflop betting lets a hand win more than the pot (or lose
    // part of its stack), so the share spans [-m, 1+m] with m growing with stack-to-pot ratio.
    // The two players' shares still add up to the pot. ICM and three-way pots need a win
    // probability, so they use the plain [0, 1] share.
    const m = lev ? RZ.mK * kb * 0.05 : 0;
    // 5.29: fx = -1 (the holder of h acts first in a three-way pot), +1 (the opponent does) or 0; only with pf-5.29-3w-v1
    const f3 = fx * F3, key = ((kb * 2 + (ip ? 1 : 0)) * 3 + (ag + 1)) * 2 + (m > 0 ? 1 : 0) + (f3 !== 0 ? (fx + 2) * 1e7 : 0);
    let A = shareCache.get(key);
    if (A) return A;
    const k = kb * 0.05, a = 1 + RZ.aK * k, shift = (ip ? 1 : -1) * RZ.delta * 2.9 * k + ag * RZ.agg * k + f3, gam = RZ.gK * k;
    A = new Float64Array(NC * NC);
    for (let h = 0; h < NC; h++) for (let y = 0; y < NC; y++) {
      const lg = a * LG[h * NC + y] + shift + gam * (bonus[h] - bonus[y]);
      A[y * NC + h] = MT[y * NC + h] * ((1 + 2 * m) / (1 + Math.exp(-lg)) - m);
    }
    shareCache.set(key, A);
    return A;
  }
  const ONES = new Float64Array(NC).fill(1);
  function mv(AT, x, o) {
    o = o || new Float64Array(NC);
    o.fill(0);
    for (let y = 0; y < NC; y++) { const xv = x[y]; if (!(xv > 1e-14)) continue; const b = y * NC; for (let h = 0; h < NC; h++) o[h] += AT[b + h] * xv; }
    return o;
  }
  // per-node scratch so the recursion allocates nothing (each node is visited once per pass)
  function bufs(nd) {
    if (nd.B) return nd.B;
    const nA = nd.type === 0 ? nd.acts.length : 0, B = { out: new Array(n).fill(null), V: [], ex: new Float64Array(n) };
    for (let p = 0; p < n; p++) B.V.push(new Float64Array(NC));
    if (nd.type === 0) { B.nr = []; B.R2 = []; for (let a = 0; a < nA; a++) { B.nr.push(new Float64Array(NC)); B.R2.push(new Float64Array(NC)); } B.env2 = new Float64Array(NC); B.cf = new Float64Array(NC); B.Vx = new Float64Array(NC); B.va = new Float64Array(NC); B.VA = new Array(nA); }
    if (nd.type === 2) { B.t = new Float64Array(NC); B.sh = new Map(); }
    if (nd.type === 3) B.env2 = new Float64Array(NC);
    nd.B = B; return B;
  }

  // ---------------- CFR ----------------
  let t = 0, pd = 1, sd = 1, gain = 0;
  function showVals(nd, reach, Rv, env) {
    const B = bufs(nd), out = B.out, P = nd.players, pot = nd.pot;
    out.fill(null);
    const F = F3 !== 0 && P.length === 3 ? first3Of(P) : -1, fxOf = (a, b) => (a === F ? -1 : b === F ? 1 : 0);
    const matFor = (a, b, lev) => (nd.allIn || nd.behind[a] < 1e-9 || nd.behind[b] < 1e-9 ? MEQT : shareMat(nd.kb, postOrder(a) > postOrder(b), nd.agg === a ? 1 : nd.agg === b ? -1 : 0, lev, F >= 0 ? fxOf(a, b) : 0));
    if (P.length === 2) {
      for (let s = 0; s < 2; s++) {
        const a = P[s], b = P[1 - s], tv = mv(matFor(a, b, true), reach[b] || ONES, B.t), Rb = Rv[b] || ONES, base = ST[a] - dead[a] - nd.cb[a];
        const v = B.V[a];
        if (nd.rake == null) for (let h = 0; h < NC; h++) v[h] = env[h] * (base * Rb[h] + pot * tv[h]);
        else {
          // 5.20: rake is paid in proportion to the chance of winning (the [0, 1] share); the two values add up to P - R
          const R = nd.rake, t01 = mv(matFor(a, b, false), reach[b] || ONES, B.t01 || (B.t01 = new Float64Array(NC)));
          for (let h = 0; h < NC; h++) v[h] = env[h] * (base * Rb[h] + pot * tv[h] - R * t01[h]);
        }
        // 5.19: the pot share of the solves at the reference ranges replaces the estimate's there; c = solved - estimate
        if (nd.sol) { const c = nd.sol[a]; for (let h = 0; h < NC; h++) v[h] += env[h] * pot * c[h] * Rb[h]; }
        out[a] = v;
      }
      return out;
    }
    const sh = new Map(), sbar = new Map();
    for (const a of P) for (const b of P) if (a !== b) {
      const tv = mv(matFor(a, b), reach[b] || ONES, B.t), Rb = Rv[b] || ONES;
      let s = B.sh.get(a * 8 + b); if (!s) { s = new Float64Array(NC); B.sh.set(a * 8 + b, s); }
      for (let h = 0; h < NC; h++) s[h] = Rb[h] > 1e-12 ? tv[h] / Rb[h] : 0.5;
      sh.set(a * 8 + b, s);
    }
    for (const a of P) for (const b of P) if (a !== b) {
      const ra = reach[a] || ONES, s = sh.get(a * 8 + b); let num = 0, den = 0;
      for (let h = 0; h < NC; h++) { const w = pi[h] * ra[h]; num += w * s[h]; den += w; }
      sbar.set(a * 8 + b, den > 0 ? num / den : 0.5);
    }
    if (P.length === 4) return showVals4(nd, Rv, env, sh, sbar);
    for (const a of P) {
      const [b, c] = P.filter(y => y !== a);
      const sab = sh.get(a * 8 + b), sac = sh.get(a * 8 + c), gbc = sbar.get(b * 8 + c), gcb = sbar.get(c * 8 + b);
      const Rb = Rv[b] || ONES, Rc = Rv[c] || ONES, base = ST[a] - dead[a] - nd.cb[a], v = B.V[a];
      let main = 0, againstB = 0, againstC = 0, guaranteed = 0;
      for (const layer of nd.pots) if (layer.eligible.includes(a)) {
        if (layer.eligible.length === 3) main += layer.amount;
        else if (layer.eligible.length === 1) guaranteed += layer.amount;
        else if (layer.eligible.includes(b)) againstB += layer.amount;
        else againstC += layer.amount;
      }
      for (let h = 0; h < NC; h++) {
        const f = sab[h] * sac[h], s3 = f / Math.max(1e-12, f + (1 - sab[h]) * gbc + (1 - sac[h]) * gcb);
        const won = guaranteed + main * s3 + againstB * sab[h] + againstC * sac[h];
        v[h] = env[h] * Rb[h] * Rc[h] * (base + won);
      }
      out[a] = v;
    }
    return out;
  }
  // 5.19, four players: the three-way rule taken one step further. A hand wins a pot layer among the players E
  // with weight prod_b s_ab against, for every other b, (1 - s_ab) times b's mean share among the rest of E.
  // An estimate, like the three-way one; no four-way pot is solved.
  function showVals4(nd, Rv, env, sh, sbar) {
    const B = bufs(nd), out = B.out, P = nd.players;
    const g3 = (b, c, d) => { const f = sbar.get(b * 8 + c) * sbar.get(b * 8 + d); return f / Math.max(1e-12, f + (1 - sbar.get(b * 8 + c)) * sbar.get(c * 8 + d) + (1 - sbar.get(b * 8 + d)) * sbar.get(d * 8 + c)); };
    const mean = (b, rest) => rest.length === 0 ? 1 : rest.length === 1 ? sbar.get(b * 8 + rest[0]) : g3(b, rest[0], rest[1]);
    for (const a of P) {
      const base = ST[a] - dead[a] - nd.cb[a], v = B.V[a];
      const layers = nd.pots.filter(l => l.eligible.includes(a)).map(l => { const E = l.eligible.filter(y => y !== a); return { amount: l.amount, E, g: E.map(b => mean(b, E.filter(y => y !== b))) }; });
      const others = P.filter(y => y !== a);
      for (let h = 0; h < NC; h++) {
        let won = 0;
        for (const l of layers) {
          if (!l.E.length) { won += l.amount; continue; }
          let f = 1, den = 0;
          for (let i = 0; i < l.E.length; i++) { const s = sh.get(a * 8 + l.E[i])[h]; f *= s; den += (1 - s) * l.g[i]; }
          won += l.amount * f / Math.max(1e-12, f + den);
        }
        let cf = env[h]; for (const b of others) cf *= (Rv[b] || ONES)[h];
        v[h] = cf * (base + won);
      }
      out[a] = v;
    }
    return out;
  }
  // Preflop three-way finishing probabilities are approximated from consistent
  // pairwise outcomes. Every actual award uses eligible side pots, including ties.
  function showValsICM(nd, reach, Rv, env) {
    const B = bufs(nd), out = B.out, P = nd.players, ex = B.ex;
    out.fill(null);
    const exactPair = (a,b) => nd.allIn || nd.behind[a] < 1e-9 || nd.behind[b] < 1e-9;
    const share = (a,b) => shareMat(nd.kb, postOrder(a) > postOrder(b), nd.agg === a ? 1 : nd.agg === b ? -1 : 0);
    if (P.length === 2) {
      let pWin0 = 0, pTie = 0;
      for (let s = 0; s < 2; s++) {
        const a = P[s], b = P[1-s], op = reach[b] || ONES, rb = Rv[b] || ONES;
        const wins = mv(nd.allIn ? TB.MWT : share(a,b), op, B.t);
        const ties = nd.allIn ? mv(TB.MTT, op, B.tie || (B.tie = new Float64Array(NC))) : null;
        const uw = nd.UW[a][a], ul = nd.UW[b][a], ut = nd.UT[a], ra = reach[a] || ONES, v = B.V[a];
        let wm = 0, tm = 0, mass = 0;
        for (let h = 0; h < NC; h++) {
          const tie = ties ? ties[h] : 0;
          v[h] = env[h] * (ul * rb[h] + (uw-ul)*wins[h] + (ut-ul)*tie);
          if (s === 0) {
            const r = pi[h] * ra[h] * env[h];
            wm += r * wins[h]; tm += r * tie; mass += r * rb[h];
          }
        }
        if (s === 0) { pWin0 = mass > 0 ? wm / mass : 0.5; pTie = mass > 0 ? tm / mass : 0; }
        out[a] = v;
      }
      for (let p=0; p<n; p++) ex[p] = pWin0*nd.UW[P[0]][p] + pTie*nd.UT[p] + (1-pWin0-pTie)*nd.UW[P[1]][p];
    } else {
      const probs = B.pairProb || (B.pairProb = new Map());
      for (const a of P) for (const b of P) if (a !== b) {
        const key = a * 8 + b;
        let q = probs.get(key);
        if (!q) { q = { w:new Float64Array(NC), t:new Float64Array(NC) }; probs.set(key,q); }
        const actual = exactPair(a,b), rb = Rv[b] || ONES, op = reach[b] || ONES, ra = reach[a] || ONES;
        mv(actual ? TB.MWT : share(a,b),op,q.w);
        if (actual) mv(TB.MTT,op,q.t); else q.t.fill(0);
        let wm=0,tm=0,den=0;
        for (let h=0; h<NC; h++) {
          const mass = pi[h]*ra[h]*env[h];
          wm += mass*q.w[h]; tm += mass*q.t[h]; den += mass*rb[h];
          q.w[h] = rb[h] > 0 ? Math.min(1,q.w[h]/rb[h]) : 0.5;
          q.t[h] = rb[h] > 0 ? Math.min(1-q.w[h],q.t[h]/rb[h]) : 0;
        }
        q.meanWin = den>0 ? wm/den : 0.5; q.meanTie = den>0 ? tm/den : 0;
      }
      const probability = new Float64Array(9), orderMass = new Float64Array(orders.length), totalMass = new Float64Array(orders.length);
      let total = 0;
      P.forEach((a, ia) => {
        const [b,c] = P.filter(v => v !== a), rb = Rv[b] || ONES, rc = Rv[c] || ONES, ra = reach[a] || ONES;
        for (let h=0; h<NC; h++) {
          for (let k=0; k<3; k++) {
            const [i,j]=pairs[k], reverse=j===ia;
            const q=probs.get(reverse ? P[j]*8+P[i] : P[i]*8+P[j]);
            const own=i===ia || reverse;
            const win=own?q.w[h]:q.meanWin, tie=own?q.t[h]:q.meanTie, lose=Math.max(0,1-win-tie);
            probability[3*k]=reverse?win:lose; probability[3*k+1]=tie; probability[3*k+2]=reverse?lose:win;
          }
          let den=0;
          for (let t=0;t<orders.length;t++) {
            const rel=relations[t];
            orderMass[t]=probability[rel[0]]*probability[3+rel[1]]*probability[6+rel[2]];
            den+=orderMass[t];
          }
          if (den<1e-12) { orderMass.fill(0); orderMass.fill(1,0,6); den=6; }
          const cf=env[h]*rb[h]*rc[h], joint=pi[h]*ra[h]*cf;
          let value=0;
          for (let t=0;t<orders.length;t++) {
            const f=orderMass[t]/den; value+=f*nd.orderU[t][a]; totalMass[t]+=joint*f;
          }
          B.V[a][h]=cf*value; total+=joint;
        }
        out[a]=B.V[a];
      });
      ex.fill(0);
      for (let t=0;t<orders.length;t++) for (let p=0;p<n;p++) ex[p]+=(total>0?totalMass[t]/total:1/orders.length)*nd.orderU[t][p];
    }
    out.ex=ex; return out;
  }
  // reach[p]: own reach (null = 1), Rv[p]: P(y|h)-weighted reach of p (null = 1), env: same for folded players.
  // Returns value vectors for the voluntary players still in the hand.
  function walk(id, reach, Rv, env, mode) {
    const nd = nodes[id];
    if (nd.type === 1) {
      const B = bufs(nd), out = B.out, v = B.V[nd.w], val = ICM ? nd.U[nd.w] : ST[nd.w] - dead[nd.w] - nd.cb[nd.w] + nd.pot;
      out.fill(null);
      for (let h = 0; h < NC; h++) v[h] = val * env[h];
      out[nd.w] = v;
      if (ICM) out.ex = nd.U;
      return out;
    }
    if (nd.type === 2) return ICM ? showValsICM(nd, reach, Rv, env) : showVals(nd, reach, Rv, env);
    if (nd.type === 3) {
      const y = nd.x, Ry = Rv[y], B = bufs(nd);
      let env2 = env;
      if (Ry) { env2 = B.env2; for (let h = 0; h < NC; h++) env2[h] = env[h] * Ry[h]; }
      // with ICM a folded player's prize equity still depends on how the hand ends: the child's expected value
      const out = walk(nd.child, reach, Rv, env2, mode), v = B.V[y], val = ICM ? out.ex[y] : ST[y] - dead[y] - nd.cb[y];
      for (let h = 0; h < NC; h++) v[h] = val * env[h];
      for (const z of nd.vol) if (z !== y && Rv[z]) { const r = Rv[z]; for (let h = 0; h < NC; h++) v[h] *= r[h]; }
      out[y] = v; return out;
    }
    const x = nd.x, nA = nd.acts.length, sig = mode === TRAIN ? nd.cur : nd.avg, rx = reach[x] || ONES;
    const B = bufs(nd), cf = B.cf;
    cf.set(env);
    for (const y of nd.vol) if (y !== x && Rv[y]) { const r = Rv[y]; for (let h = 0; h < NC; h++) cf[h] *= r[h]; }
    const out = B.out, Vx = B.Vx, VA = B.VA;
    out.fill(null); Vx.fill(0);
    let pm = 0;
    if (ICM) { B.ex.fill(0); for (let h = 0; h < NC; h++) pm += pi[h] * rx[h]; }
    for (const y of nd.vol) if (y !== x) { out[y] = B.V[y]; out[y].fill(0); }
    for (let a = 0; a < nA; a++) {
      const act = nd.acts[a], nr = B.nr[a], o = a * NC;
      for (let h = 0; h < NC; h++) nr[h] = rx[h] * sig[o + h];
      const R2 = mv(MT, nr, B.R2[a]);
      let child, va;
      if (act.kind === FOLD) {
        const env2 = B.env2; for (let h = 0; h < NC; h++) env2[h] = env[h] * R2[h];
        child = walk(act.child, reach, Rv, env2, mode);
        va = B.va; const val = ICM ? child.ex[x] : ST[x] - dead[x] - nd.cb[x];
        for (let h = 0; h < NC; h++) va[h] = val * cf[h];
      } else {
        const reach2 = reach.slice(), Rv2 = Rv.slice(); reach2[x] = nr; Rv2[x] = R2;
        child = walk(act.child, reach2, Rv2, env, mode);
        va = child[x];
      }
      VA[a] = va;
      if (ICM) { let pa = 0; for (let h = 0; h < NC; h++) pa += pi[h] * rx[h] * sig[o + h]; pa = pm > 0 ? pa / pm : 1 / nA; const ce = child.ex; for (let p = 0; p < n; p++) B.ex[p] += pa * ce[p]; }
      for (let h = 0; h < NC; h++) Vx[h] += sig[o + h] * va[h];
      for (const y of nd.vol) if (y !== x) { const cy = child[y], oy = out[y]; for (let h = 0; h < NC; h++) oy[h] += cy[h]; }
    }
    out[x] = Vx;
    if (ICM) out.ex = B.ex;
    if (mode === TRAIN) {
      const R = nd.R, SS = nd.SS, cur = nd.cur;
      for (let a = 0; a < nA; a++) {
        const va = VA[a], o = a * NC;
        for (let h = 0; h < NC; h++) {
          const i = o + h, r = R[i];
          R[i] = (r > 0 ? r * pd : r * 0.5) + (va[h] - Vx[h]);
          SS[i] = SS[i] * sd + rx[h] * cur[i];
        }
      }
    } else if (mode === REC) { nd.VA = VA.map(v => Float64Array.from(v)); nd.Vx = Float64Array.from(Vx); nd.norm = Float64Array.from(cf); nd.own = Float64Array.from(rx); }
    else {
      for (let h = 0; h < NC; h++) { let best = -Infinity; for (let a = 0; a < nA; a++) if (VA[a][h] > best) best = VA[a][h]; gain += pi[h] * rx[h] * (best - Vx[h]); }
    }
    return out;
  }
  const rootArgs = () => [0, new Array(n).fill(null), new Array(n).fill(null), Float64Array.from(ONES)];
  function regretMatch() {
    for (const d of decs) {
      const nA = d.acts.length, R = d.R, cur = d.cur;
      for (let h = 0; h < NC; h++) {
        let s = 0; for (let a = 0; a < nA; a++) { const r = R[a * NC + h]; if (r > 0) s += r; }
        for (let a = 0; a < nA; a++) { const r = R[a * NC + h]; cur[a * NC + h] = s > 0 ? (r > 0 ? r / s : 0) : 1 / nA; }
      }
    }
  }
  function refreshAvg() {
    for (const d of decs) {
      const nA = d.acts.length;
      for (let h = 0; h < NC; h++) {
        let s = 0; for (let a = 0; a < nA; a++) s += d.SS[a * NC + h];
        for (let a = 0; a < nA; a++) d.avg[a * NC + h] = s > 0 ? d.SS[a * NC + h] / s : d.cur[a * NC + h];
      }
    }
  }
  function iterate(k) {
    for (let it = 0; it < k; it++) {
      t++;
      const ta = Math.pow(t, 1.5); pd = ta / (ta + 1); sd = Math.pow((t - 1) / t, GAMMA);
      regretMatch();
      const [id, r, rv, env] = rootArgs();
      walk(id, r, rv, env, TRAIN);
    }
    refreshAvg();
  }
  // sum over every decision of the gain from best-responding there (bb per hand dealt)
  function exploitability() {
    refreshAvg(); gain = 0;
    const [id, r, rv, env] = rootArgs();
    walk(id, r, rv, env, EXPL);
    return gain / icmScale;
  }
  function solve(opts = {}) {
    const maxIter = opts.maxIter || 4000, tol = opts.tol || 0.002;
    let ex = Infinity;
    while (t < maxIter) {
      iterate(25);
      ex = exploitability();
      if (opts.onProgress) opts.onProgress(t, ex);
      if (ex < tol) break;
    }
    return ex;
  }
  // record values with the average strategy so views can show EVs
  function evaluate() {
    refreshAvg();
    const [id, r, rv, env] = rootArgs();
    walk(id, r, rv, env, REC);
  }

  // ---------------- storage: 6-bit frequencies for hands that can reach each decision ----------------
  function codec(str) {
    let s = '', k = 0;
    (function dfs(id, reach) {
      const nd = nodes[id];
      if (nd.type === 3) { dfs(nd.child, reach); return; }
      if (nd.type !== 0) return;
      const x = nd.x, rx = reach[x] || ONES, nA = nd.acts.length, q = new Float64Array(nA * NC);
      for (let h = 0; h < NC; h++) {
        if (!(rx[h] > 0)) { q[h] = 1; continue; }
        let rest = 63;
        for (let a = 1; a < nA; a++) {
          let v;
          if (str == null) { v = Math.min(rest, Math.round(nd.avg[a * NC + h] * 63)); s += ALPH[v]; }
          else { v = ALPH.indexOf(str[k++]); if (v < 0 || v > rest) throw new Error('Bad preflop library data'); }
          q[a * NC + h] = v / 63; rest -= v;
        }
        q[h] = rest / 63;
      }
      if (str != null) { nd.SS.set(q); nd.avg.set(q); nd.cur.set(q); }
      for (let a = 0; a < nA; a++) {
        const r2 = reach.slice(), nr = new Float64Array(NC);
        for (let h = 0; h < NC; h++) nr[h] = rx[h] * q[a * NC + h];
        r2[x] = nr;
        dfs(nd.acts[a].child, r2);
      }
    })(0, new Array(n).fill(null));
    if (str != null && k !== str.length) throw new Error('Preflop library data does not match this tree');
    return s;
  }
  function pack() { refreshAvg(); return codec(null); }
  function load(str) { codec(str); }

  // ---------------- views ----------------
  function view(id) {
    while (nodes[id].type === 3) id = nodes[id].child;
    const nd = nodes[id];
    const base = { id, line: nd.line, pot: nd.pot };
    if (nd.type === 1) return Object.assign(base, { type: 'fold', winner: nd.w });
    if (nd.type === 2) return Object.assign(base, { type: 'show', key: nd.key, solved: !!nd.sol, players: nd.players, allIn: nd.allIn, spr: nd.spr, left: nd.spr * nd.pot, cb: Array.from(nd.cb), behind: nd.behind, pots: nd.pots, agg: nd.agg }, nd.rake != null ? { rake: nd.rake } : {});
    if (!nd.VA) evaluate();
    const x = nd.x, nA = nd.acts.length, stack = ST[x] - dead[x] - nd.cb[x];
    const freq = [], ev = [];
    for (let a = 0; a < nA; a++) {
      freq.push(nd.avg.subarray(a * NC, (a + 1) * NC));
      const e = new Float64Array(NC);
      // chip model: chips won compared with folding (your stack now); ICM: payout units compared with the first option
      for (let h = 0; h < NC; h++) { const nm = nd.norm[h]; e[h] = nm > 1e-12 ? nd.VA[a][h] / nm - (ICM ? nd.VA[0][h] / nm : stack) : NaN; }
      ev.push(e);
    }
    let mass = 0; const pf = new Float64Array(nA);
    for (let h = 0; h < NC; h++) { const w = pi[h] * nd.own[h]; mass += w; for (let a = 0; a < nA; a++) pf[a] += w * nd.avg[a * NC + h]; }
    return Object.assign(base, {
      type: 'dec', x, position: pos[x], toCall: nd.toCall, lvl: nd.lvl,
      actions: nd.acts.map((a, i) => { const c = resolve(a.child); return { kind: a.kind, to: a.to, label: a.label, child: c, childType: ['dec', 'fold', 'show'][nodes[c].type], pct: mass > 0 ? pf[i] / mass * 100 : 0 }; }),
      freq, ev, reach: nd.own, rangePct: mass * 100
    });
  }
  function resolve(id) { while (nodes[id].type === 3) id = nodes[id].child; return id; }
  // follow a list of action labels from the root (auto-folds are skipped)
  function follow(labels) {
    let id = 0;
    for (const lab of labels) { id = resolve(id); const nd = nodes[id]; if (nd.type !== 0) return -1; const a = nd.acts.find(x => x.label === lab); if (!a) return -1; id = a.child; }
    return resolve(id);
  }
  // each player's reach (169 classes, null = untouched) after a list of action labels from the root
  function reachAt(labels) {
    const reach = new Array(n).fill(null);
    let id = 0;
    for (const lab of labels) {
      id = resolve(id); const nd = nodes[id];
      if (nd.type !== 0) return null;
      const ai = nd.acts.findIndex(x => x.label === lab);
      if (ai < 0) return null;
      const r = reach[nd.x] ? reach[nd.x] : (reach[nd.x] = new Float64Array(NC).fill(1));
      for (let h = 0; h < NC; h++) r[h] *= nd.avg[ai * NC + h];
      id = nd.acts[ai].child;
    }
    return { id: resolve(id), reach };
  }
  // 5.19: the estimate's pot share of every hand class of both players at a heads-up pot that sees a flop, against
  // the opponent's reach (169 weights, null = every hand): what showVals uses before any solved value is added.
  function estShare(id, reach, plain) {
    const nd = nodes[resolve(id)];
    if (nd.type !== 2 || nd.players.length !== 2 || nd.allIn) throw new Error('estShare is for heads-up pots that see a flop without an all-in');
    const P = nd.players, res = {};
    for (let s = 0; s < 2; s++) {
      const a = P[s], b = P[1 - s], op = reach[b] || ONES;
      const tv = mv(shareMat(nd.kb, postOrder(a) > postOrder(b), nd.agg === a ? 1 : nd.agg === b ? -1 : 0, plain !== true), op), rb = mv(MT, op), o = new Float64Array(NC);   // 5.20: plain, the [0, 1] share
      for (let h = 0; h < NC; h++) o[h] = rb[h] > 1e-12 ? tv[h] / rb[h] : NaN;
      res[a] = o;
    }
    return res;
  }
  // 5.26 (read-only): the estimate's chance of winning the main pot for every hand class of every player at a three-way
  // pot that sees a flop: the pairwise [0, 1] shares combined by the three-way rule of showVals, against the reach of the
  // others (169 weights each, null = every hand). Used by tools/pf526.js to check three-way values against a solve.
  function estShare3(id, reach) {
    const nd = nodes[resolve(id)];
    if (nd.type !== 2 || nd.players.length !== 3 || nd.allIn) throw new Error('estShare3 is for three-way pots that see a flop without an all-in');
    const P = nd.players, sh = new Map(), sbar = new Map(), res = {};
    const F = F3 !== 0 ? first3Of(P) : -1, fxOf = (a, b) => (a === F ? -1 : b === F ? 1 : 0);   // 5.29: pf-5.29-3w-v1
    const matFor = (a, b) => (nd.behind[a] < 1e-9 || nd.behind[b] < 1e-9 ? MEQT : shareMat(nd.kb, postOrder(a) > postOrder(b), nd.agg === a ? 1 : nd.agg === b ? -1 : 0, false, F >= 0 ? fxOf(a, b) : 0));
    for (const a of P) for (const b of P) if (a !== b) {
      const op = reach[b] || ONES, tv = mv(matFor(a, b), op), Rb = mv(MT, op), s = new Float64Array(NC);
      for (let h = 0; h < NC; h++) s[h] = Rb[h] > 1e-12 ? tv[h] / Rb[h] : 0.5;
      sh.set(a * 8 + b, s);
    }
    for (const a of P) for (const b of P) if (a !== b) {
      const ra = reach[a] || ONES, s = sh.get(a * 8 + b); let num = 0, den = 0;
      for (let h = 0; h < NC; h++) { const w = pi[h] * ra[h]; num += w * s[h]; den += w; }
      sbar.set(a * 8 + b, den > 0 ? num / den : 0.5);
    }
    for (const a of P) {
      const [b, c] = P.filter(y => y !== a), sab = sh.get(a * 8 + b), sac = sh.get(a * 8 + c), gbc = sbar.get(b * 8 + c), gcb = sbar.get(c * 8 + b), o = new Float64Array(NC);
      for (let h = 0; h < NC; h++) { const f = sab[h] * sac[h]; o[h] = f / Math.max(1e-12, f + (1 - sab[h]) * gbc + (1 - sac[h]) * gcb); }
      res[a] = o;
    }
    return res;
  }
  // 5.19: replace the solved values and go on with the same regrets (the rounds of tools/pf519.js)
  function setSolved(solved) {
    if (!M19) throw new Error('setSolved needs model "' + MODEL19 + '"');
    let used = 0;
    for (const nd of nodes) if (nd.type === 2) {
      const sv = solved && solved[nd.key]; nd.sol = null;
      if (!sv) continue;
      if (nd.players.length !== 2 || nd.allIn) throw new Error('Solved values are for heads-up pots without an all-in: ' + nd.key);
      nd.sol = {}; for (const p of nd.players) { if (!sv[p] || sv[p].length !== NC) throw new Error('Solved values need 169 numbers for each of the two players: ' + nd.key); nd.sol[p] = Float64Array.from(sv[p]); }
      used++;
    }
    if (used !== Object.keys(solved || {}).length) throw new Error('Solved values name a pot this tree does not have');
    solvedUsed = used;
  }
  // 5.19: the whole training state (iteration count, regrets, strategy sums), so that a solve can go on in another process
  function dump() {
    let m = 0; for (const d of decs) m += d.R.length;
    const out = new Float64Array(2 + 2 * m); out[0] = t; out[1] = decs.length;
    let k = 2; for (const d of decs) { out.set(d.R, k); k += d.R.length; out.set(d.SS, k); k += d.SS.length; }
    return out;
  }
  function restore(buf) {
    let m = 0; for (const d of decs) m += d.R.length;
    if (buf.length !== 2 + 2 * m || buf[1] !== decs.length) throw new Error('This training state belongs to another preflop tree');
    t = buf[0]; let k = 2;
    for (const d of decs) { d.R.set(buf.subarray(k, k + d.R.length)); k += d.R.length; d.SS.set(buf.subarray(k, k + d.SS.length)); k += d.SS.length; }
    regretMatch(); refreshAvg();
  }
  function firstIn(seat) {
    let id = 0;
    for (;;) { const nd = nodes[id]; if (nd.type !== 0 || nd.lvl > 0 || nd.x >= seat) return id; id = nd.acts[0].child; }
  }
  const api = {
    n, positions: pos, stack: S, stacks: Array.from(ST), sizes: sz, dead, nodes, decisions: decs.length, unit: ICM ? '$' : 'bb', icm: !!ICM,
    iterate, solve, exploitability, evaluate, pack, load, view, firstIn, resolve, follow, reachAt, estShare, estShare3, setSolved, dump, restore,
    model: M19 ? MODEL19 : W3 ? MODEL29 : SL ? MODEL27SL : PT ? MODEL28PT : CASH ? MODEL20 : null, maxIn: MAXIN, cold: COLD, get solvedPots() { return solvedUsed; },
    get iterations() { return t; }
  };
  // 5.20: what a cash-model tree was built with
  if (W3) api.first3 = F3;   // 5.29
  if (CASH) Object.assign(api, { straddle: STRAD, rake: RK ? (RK.capped ? { rate: RK.rate, cap: RK.cap } : { rate: RK.rate }) : null, growth: RK ? (PT ? { ...RK.byType } : RK.g) : null });
  return api;
}

EM.DeepTree = DeepTree;
EM.DEEP_MODEL19 = MODEL19;
EM.DEEP_MODEL20 = MODEL20;
EM.DEEP_MODEL28PT = MODEL28PT;
EM.DEEP_MODEL29 = MODEL29;
EM.DEEP_PT28_GROWTH = PT_GROWTH;
// 5.28: a chart of one of the cash models the page shows (cash-5.20-v1 or cash-5.28-pt-v1)
EM.isCashChartModel = (model) => model === MODEL20 || model === MODEL28PT;
EM.DEEP_MODEL27SL = MODEL27SL;
EM.deepCashSizes = cashSizes;
EM.deepGrowthAt = growthAt;
EM.deepDefaultSizes = defaultSizes;
EM.deepPlayFeatures = playFeatures;
EM.DEEP_KIND = { FOLD, CALL, RAISE, JAM };
})(globalThis.EM || (globalThis.EM = {}));
