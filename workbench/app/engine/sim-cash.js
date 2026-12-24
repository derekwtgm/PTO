/* EightMax Test Workbench 0.37.0 Milestone 3: SIMULATOR CASH GAMES (six-max and eight-max).
 *
 * The bundled simulator's betting rules live in engine.js (Table: legal actions, raises, street changes, all-ins). A cash game uses them
 * unchanged: CashTable EXTENDS Table and replaces only the two places where a cash game differs from a tournament -
 *   - the START of a hand: seats are explicit (empty, seated, sitting out); only seated players with chips are dealt in; the moving button,
 *     the individual ante (optional), the blinds and the optional single live UTG STRADDLE are posted;
 *   - the SETTLEMENT: uncalled wagers are returned first, the rake (optional) is taken from the contested pots, and every pot is paid to
 *     its winners (split pots, odd chips).
 * Everything here is SIMULATED: chips, buy-ins, rebuys, rake and profit are numbers in a test, never money.
 *
 * RULES (also in docs/USER-GUIDE-0.37.0-Milestone-3.md; checked independently by hand-ledger.js through sim-audit.js)
 *   Seats      A seat is empty, seated or sitting out. Players join (sit down with a buy-in), leave (cash out their stack), sit out and come
 *              back, rebuy and top up ONLY BETWEEN HANDS. A seated player with chips is dealt in; a seated player with no chips (busted) is
 *              not dealt in until a rebuy - a cash player is never eliminated. New players are dealt in at once (no posting of a missed
 *              blind; the button simply moves to the next seat dealt in: "moving button").
 *   Forced     Every dealt-in player posts the ante (optional); then SB and BB exactly as in the tournament (heads-up the button posts the
 *   bets       SB). A short stack posts what it has.
 *   Straddle   Optional, type 'utg-live': the first dealt-in player after the big blind posts the straddle amount (2 to 10 BB) as a live
 *              blind, but only when at least FOUR players are dealt in (so the straddler is never the button or a blind) and only when the
 *              player has MORE than the straddle left after the ante (a player who would be all-in by posting does not straddle that hand).
 *              A configured straddle is posted in every hand in which it is allowed. Then: the amount to call preflop is the straddle; the
 *              minimum raise is to twice the straddle (the straddle counts as the last full raise); preflop action starts with the player
 *              after the straddler and ends with the straddler, who has the OPTION to check or raise when nobody raised; postflop order is
 *              unchanged. Any other straddle (button, Mississippi, sleeper, double, re-straddle, dead) is refused by game-format.js.
 *   Uncalled   The part of the largest contribution that nobody matched is returned to its owner before any rake is computed - if that
 *              owner is still in the hand. Chips of a player who FOLDED are never returned: when a folded player put in more than every
 *              remaining player (a small blind folding above a big blind all-in for less), the excess is dead money added to the pot below
 *              it (in a fold-out the survivor takes it) and is raked like the rest of that pot.
 *   Rake       rake = floor(rakeable x percent / 100), at most the cap, charged ONCE per hand. rakeable = every contested chip (the pot
 *              minus the returned uncalled amount). The cap is capsByPlayers[players dealt in] when given, else cap (0 = no cap).
 *              No flop, no drop (default on): a hand that ends before the flop is dealt is not raked (an all-in preflop that is run out
 *              deals the flop and is raked). ALLOCATION between pots (main pot first, then side pots in order): each pot carries
 *              floor(rake x pot / rakeable); the chips left over go one each to the pots with the largest remainder (ties: the earlier pot).
 *              So the rake taken from the pots always sums to the hand's rake and never exceeds the cap.
 *   Payout     Each pot, less its rake, goes to the best hand among the players eligible for it; a split gives the odd chips one at a time to
 *              the winners in seat order starting left of the button. (Pots: contribution levels merged while the eligible players are the
 *              same - the usual main pot and side pots.)
 *   Accounting Per seat: buy-ins, rebuys, top-ups and cash-outs are recorded by CashSession. At every point
 *              chips on the table + rake collected + cashed out = bought in (buy-ins + rebuys + top-ups); profit = stack + cashed out - bought in.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./game-format.js'), require('./sim-audit.js'), require('./sim-tournament.js'));
  else root.WorkbenchSimCash = factory(root.EightMax, root.WorkbenchGameFormat, root.WorkbenchSimAudit, root.WorkbenchSimTournament);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (EM, GF, AU, ST) {
  'use strict';

  const CASH_FORMATS = Object.freeze(['cash-6max', 'cash-8max']);
  const isInt = Number.isSafeInteger;
  const req = (x, m) => { if (!x) throw new Error(m); };
  class CashError extends Error { constructor(code, message) { super(message); this.name = 'CashError'; this.code = code; } }

  // ---------------------------------------------------------------- rake
  /** Normalised rake rule from a game-format rake block (null = no rake). */
  function rakeRule(rk) {
    if (!rk || rk.enabled !== true) return null;
    return { bp: Math.round(rk.percent * 100), cap: rk.cap || 0, capsByPlayers: rk.capsByPlayers ? { ...rk.capsByPlayers } : null, noFlopNoDrop: rk.noFlopNoDrop !== false };
  }
  /** The cap for a hand with `players` dealt in (0 = no cap). */
  function rakeCap(rule, players) { if (rule.capsByPlayers && rule.capsByPlayers[players] !== undefined) return rule.capsByPlayers[players]; return rule.cap; }
  /**
   * The rake of a hand. pots: contested pot amounts in order (main pot first). Returns { total, perPot[], rakeable, cap, capped, reason }.
   * reason: 'no-rake' | 'no-flop-no-drop' | 'raked'.
   */
  function computeRake(rule, pots, players, flopDealt) {
    const rakeable = pots.reduce((a, b) => a + b, 0), zero = (reason) => ({ total: 0, perPot: pots.map(() => 0), rakeable, cap: rule ? rakeCap(rule, players) : 0, capped: false, reason });
    if (!rule || rule.bp === 0) return zero('no-rake');
    if (rule.noFlopNoDrop && !flopDealt) return zero('no-flop-no-drop');
    const cap = rakeCap(rule, players), raw = Math.floor(rakeable * rule.bp / 10000), total = cap > 0 ? Math.min(raw, cap) : raw;
    const perPot = pots.map((a) => (rakeable ? Math.floor(total * a / rakeable) : 0));
    let left = total - perPot.reduce((a, b) => a + b, 0);
    const order = pots.map((a, k) => ({ k, rem: rakeable ? (total * a) % rakeable : 0 })).sort((x, y) => y.rem - x.rem || x.k - y.k);
    for (let j = 0; left > 0; j++, left--) perPot[order[j % order.length].k]++;
    return { total, perPot, rakeable, cap, capped: cap > 0 && raw > cap, reason: 'raked' };
  }

  // ---------------------------------------------------------------- the table
  function shuffledDeck(rng) { const d = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; }
  const SEAT = Object.freeze({ EMPTY: 'empty', SEATED: 'seated', SITTING_OUT: 'sitting-out' });

  class CashTable extends EM.Table {
    /** o: { blinds: {sb, bb, ante}, straddle: game-format straddle block, rake: game-format rake block } */
    constructor(id, seed, seats, o = {}) {
      super(id, seed, seats, { persistentStacks: true, blinds: o.blinds });
      this.cash = true; this.tournamentComplete = false;
      this.straddleAmount = o.straddle && o.straddle.enabled ? o.straddle.amount : 0;
      req(this.straddleAmount === 0 || (isInt(this.straddleAmount) && this.straddleAmount >= 2 * this.blinds.bb), 'Straddle must be at least two big blinds');
      this.rakeRule = rakeRule(o.rake);
      this.seatState = Array.from({ length: seats }, () => SEAT.EMPTY);
      this.players.forEach((p, i) => { p.stack = 0; p.folded = true; p.name = 'Seat ' + (i + 1); });
      this.bankroll = 0; this.rakeTotal = 0; this.lastRake = null; this.straddleSeat = -1; this.participants = []; this.waiting = false;
    }
    _between() { req(this.status !== 'playing', 'Seats change only between hands'); }
    _seat(i) { req(isInt(i) && i >= 0 && i < this.seats, 'Seat out of range'); return this.players[i]; }
    /** A player sits down on an empty seat with `chips`. */
    sitDown(i, chips, name) { this._between(); const p = this._seat(i); req(this.seatState[i] === SEAT.EMPTY, 'Seat ' + i + ' is not empty'); req(isInt(chips) && chips > 0, 'A buy-in is a positive whole number of chips'); p.stack = chips; p.name = name || 'Seat ' + (i + 1); this.seatState[i] = SEAT.SEATED; this.bankroll += chips; this.revision++; if (this.audit) this.audit.adjust(i, chips); }
    /** Chips added to a seated or sitting-out player (rebuy or top-up). */
    addChips(i, chips) { this._between(); const p = this._seat(i); req(this.seatState[i] !== SEAT.EMPTY, 'Seat ' + i + ' is empty'); req(isInt(chips) && chips > 0, 'Chips added must be a positive whole number'); p.stack += chips; this.bankroll += chips; this.revision++; if (this.audit) this.audit.adjust(i, chips); }
    /** The player leaves; returns the chips cashed out. */
    leave(i) { this._between(); const p = this._seat(i); req(this.seatState[i] !== SEAT.EMPTY, 'Seat ' + i + ' is empty'); const c = p.stack; p.stack = 0; p.cards = []; p.folded = true; this.seatState[i] = SEAT.EMPTY; this.bankroll -= c; this.revision++; if (this.audit && c) this.audit.adjust(i, -c); return c; }
    sitOut(i) { this._between(); this._seat(i); req(this.seatState[i] === SEAT.SEATED, 'Seat ' + i + ' is not seated'); this.seatState[i] = SEAT.SITTING_OUT; this.revision++; }
    sitIn(i) { this._between(); this._seat(i); req(this.seatState[i] === SEAT.SITTING_OUT, 'Seat ' + i + ' is not sitting out'); this.seatState[i] = SEAT.SEATED; this.revision++; }
    /** Seats that would be dealt in to the next hand. */
    eligible() { return this.players.map((p, i) => (this.seatState[i] === SEAT.SEATED && p.stack > 0 ? i : -1)).filter((i) => i >= 0); }
    setNextStacks() { throw new Error('A cash table seats players with sitDown / addChips'); }

    startHand() {
      req(!this.paused, 'Table is paused'); req(this.status === 'ready' || this.status === 'complete', 'Hand still active');
      const dealt = this.eligible();
      if (dealt.length < 2) { this.waiting = true; this.actor = -1; return false; }   // insufficient players: the session waits or ends; nobody is eliminated
      this.waiting = false; const inHand = new Set(dealt);
      this.players.forEach((p, i) => { p.bet = 0; p.total = 0; p.folded = !inHand.has(i); p.cards = []; p.actedAt = null; });
      this.participants = dealt.slice();
      this.dealer = this.nextSeat(this.dealer, (_, i) => inHand.has(i));
      this.hand++; this.revision++; this.board = []; this.deck = shuffledDeck(this.rng); this.status = 'playing'; this.street = 'preflop';
      this.currentBet = this.blinds.bb; this.lastRaise = this.blinds.bb; this.awards = []; this.lastRake = null; this.straddleSeat = -1;
      dealt.forEach((i) => { this.players[i].cards = [this.deck.pop(), this.deck.pop()]; this.pay(i, this.blinds.ante, false); });
      const sb = dealt.length === 2 ? this.dealer : this.nextSeat(this.dealer, (_, i) => inHand.has(i)), bb = this.nextSeat(sb, (_, i) => inHand.has(i));
      this.sb = sb; this.bb = bb; this.pay(sb, this.blinds.sb, true); this.pay(bb, this.blinds.bb, true);
      let last = bb;
      if (this.straddleAmount && dealt.length >= 4) {
        const utg = this.nextSeat(bb, (_, i) => inHand.has(i));
        if (this.players[utg].stack > this.straddleAmount) { this.pay(utg, this.straddleAmount, true); this.straddleSeat = utg; this.currentBet = this.straddleAmount; this.lastRaise = this.straddleAmount; last = utg; }
      }
      this.pending = new Set(dealt.filter((i) => this.players[i].stack > 0));
      this.note('New hand; ' + dealt.length + ' players' + (this.straddleSeat >= 0 ? '; straddle ' + (this.straddleAmount / this.blinds.bb) + ' BB by seat ' + (this.straddleSeat + 1) : ''));
      this.advance(last); this.validate(); return true;
    }

    /** Settlement of the hand in its current state (pots, refund, rake, awards). Pure: does not change the table. */
    settlement() {
      const n = this.seats, P = this.players, totals = P.map((p) => p.total), pot = totals.reduce((a, b) => a + b, 0);
      const live = P.map((p, i) => (!p.folded ? i : -1)).filter((i) => i >= 0), awards = new Array(n).fill(0), flopDealt = this.board.length >= 3;
      const players = this.participants.length;
      if (live.length === 1) {   // fold-out: the winner's unmatched excess is returned; everything else is the (rakeable) pot
        const w = live[0], others = Math.max(0, ...totals.filter((_, i) => i !== w)), refund = Math.max(0, totals[w] - others), contested = pot - refund;
        const rake = computeRake(this.rakeRule, contested > 0 ? [contested] : [], players, flopDealt);
        awards[w] = pot - rake.total;
        return { awards, rake, refunds: refund ? [{ seat: w, amount: refund }] : [], pots: contested > 0 ? [{ amount: contested, eligible: [w], rake: rake.perPot[0] || 0, winners: [w] }] : [], foldOut: true };
      }
      // contribution levels -> pots (merged while the eligible players are the same); the top level with one contributor is uncalled
      const levels = [...new Set(totals.filter((t) => t > 0))].sort((a, b) => a - b), pots = [], refunds = []; let prev = 0;
      for (const lv of levels) {
        const contrib = []; for (let i = 0; i < n; i++) if (totals[i] >= lv) contrib.push(i);
        const amount = (lv - prev) * contrib.length; prev = lv;
        if (contrib.length === 1 && !P[contrib[0]].folded) { refunds.push({ seat: contrib[0], amount }); continue; }
        const eligible = contrib.filter((i) => !P[i].folded), top = pots[pots.length - 1];
        if (!eligible.length) { req(top, 'Pot has no eligible player'); top.amount += amount; continue; }   // dead money of folded players: to the pot below
        if (top && top.eligible.length === eligible.length && top.eligible.every((x, k) => x === eligible[k])) top.amount += amount; else pots.push({ amount, eligible });
      }
      const rake = computeRake(this.rakeRule, pots.map((x) => x.amount), players, flopDealt);
      refunds.forEach((r) => { awards[r.seat] += r.amount; });
      const order = (i) => (i - this.dealer - 1 + n) % n;
      pots.forEach((pt, k) => {
        pt.rake = rake.perPot[k]; const net = pt.amount - pt.rake;
        let winners = pt.eligible;
        if (winners.length > 1) { const ranks = winners.map((i) => EM.evaluate(P[i].cards.concat(this.board))), best = Math.max(...ranks); winners = winners.filter((_, j) => ranks[j] === best); }
        winners = winners.slice().sort((a, b) => order(a) - order(b)); pt.winners = winners;
        const share = Math.floor(net / winners.length), odd = net % winners.length;
        winners.forEach((w, j) => { awards[w] += share + (j < odd ? 1 : 0); });
      });
      return { awards, rake, refunds, pots, foldOut: false };
    }
    showdown() { this.finish(); }
    finish() {
      const pot = this.pot(), s = this.settlement();
      req(s.awards.reduce((a, b) => a + b, 0) + s.rake.total === pot, 'Payout mismatch');
      this.awards = s.awards; this.lastRake = { total: s.rake.total, perPot: s.rake.perPot.slice(), rakeable: s.rake.rakeable, cap: s.rake.cap, capped: s.rake.capped, reason: s.rake.reason, pots: s.pots.map((p) => ({ amount: p.amount, rake: p.rake, eligible: p.eligible.slice(), winners: (p.winners || []).slice() })), refunds: s.refunds.slice(), foldOut: s.foldOut, flopDealt: this.board.length >= 3 };
      this.players.forEach((p, i) => { p.stack += s.awards[i]; p.total = 0; p.bet = 0; });
      this.rakeTotal += s.rake.total; this.bankroll -= s.rake.total;
      this.status = 'complete'; this.actor = -1; this.pending.clear(); this.completed++; this.revision++;
      this.note('Hand complete' + (s.rake.total ? '; rake ' + s.rake.total : '') + ': ' + this.awards.map((a, i) => (a ? this.players[i].name + ' +' + a : '')).filter(Boolean).join(', '));
    }
    validate() {
      super.validate();
      this.players.forEach((p, i) => { if (this.status === 'playing' && !this.participants.includes(i)) req(p.total === 0 && p.cards.length === 0, 'Seat ' + i + ' is not dealt in but takes part'); });
      return true;
    }
    snapshot() { const s = super.snapshot(); s.seatState = this.seatState.slice(); s.straddleSeat = this.straddleSeat; s.rakeTotal = this.rakeTotal; s.lastRake = this.lastRake ? this.lastRake.total : null; return s; }
  }

  /** Effective stacks at the start of a hand: for each dealt-in seat, min(its stack, the largest other dealt-in stack); and the table's. */
  function effectiveStacks(stacks, dealt) {
    const per = stacks.map((s, i) => { if (!dealt.includes(i)) return null; const other = Math.max(0, ...dealt.filter((j) => j !== i).map((j) => stacks[j])); return Math.min(s, other); });
    const sorted = dealt.map((i) => stacks[i]).sort((a, b) => b - a);
    return { perSeat: per, table: sorted.length >= 2 ? sorted[1] : 0 };
  }

  // ---------------------------------------------------------------- setup
  /** Simulator parameters from a VALID cash-game configuration (game-format.js). Throws CashError with a code. */
  function cashSetup(cfg) {
    const v = GF.validate(cfg);
    if (!v.ok) throw new CashError(v.errors[0].code, v.errors.map((e) => e.message).join('; '));
    if (cfg.classification !== 'cash' || !CASH_FORMATS.includes(cfg.formatId)) throw new CashError('unsupported-format', 'Not a cash-game format: ' + cfg.formatId);
    cfg.seats.forEach((s, i) => { if (s.occupied && (s.stack < cfg.cash.minBuyIn || s.stack > cfg.cash.maxBuyIn)) throw new CashError('invalid-buy-in', 'Seat ' + (i + 1) + ': a starting stack of ' + s.stack + ' chips is outside the buy-in range ' + cfg.cash.minBuyIn + '..' + cfg.cash.maxBuyIn + ' (every player buys in within the range)'); });
    const c = cfg.cash, ante = cfg.ante && cfg.ante.type === 'per-player' ? cfg.ante.amount : 0;
    const rebuys = c.rebuys && c.rebuys.enabled ? { enabled: true, mode: c.rebuys.mode || 'automatic', amount: c.rebuys.amount === undefined ? 'max' : c.rebuys.amount } : { enabled: false };
    const topUp = c.topUp && c.topUp.enabled ? { enabled: true, below: c.topUp.below, to: c.topUp.to } : { enabled: false };
    return { formatId: cfg.formatId, label: GF.FORMATS[cfg.formatId].label, cash: true, seats: cfg.maxSeats,
      stacks: cfg.seats.map((s) => (s.occupied ? s.stack : 0)), sittingOut: cfg.seats.map((s, i) => (s.occupied && s.sittingOut ? i : -1)).filter((i) => i >= 0),
      emptySeats: cfg.seats.map((s, i) => (s.occupied ? -1 : i)).filter((i) => i >= 0), blinds: { sb: cfg.blinds.small, bb: cfg.blinds.big, ante }, dealerSeat: cfg.dealerSeat,
      straddle: cfg.straddle && cfg.straddle.enabled ? { enabled: true, type: cfg.straddle.type || 'utg-live', amount: cfg.straddle.amount } : { enabled: false, amount: 0 },
      rake: cfg.rake && cfg.rake.enabled ? { enabled: true, percent: cfg.rake.percent, cap: cfg.rake.cap || 0, capsByPlayers: cfg.rake.capsByPlayers || null, noFlopNoDrop: cfg.rake.noFlopNoDrop !== false } : { enabled: false, percent: 0, cap: 0 },
      buyIn: { min: c.minBuyIn, max: c.maxBuyIn }, rebuys, topUp };
  }

  /**
   * A cash configuration from simple simulator values (chips; 100 chips = 1 BB with the default blinds):
   *   format (cash-6max | cash-8max), stack (every seat) or stacks (one per seat; 0 = empty seat), sittingOut [seats], sb, bb, ante,
   *   minBuyIn, maxBuyIn (default: 20 BB .. max(100 BB, largest stack)), straddle (chips, 0 = none), rakePercent, rakeCap, rakeCapsByPlayers,
   *   noFlopNoDrop (default true), rebuy ('off' | 'manual' | 'automatic'), rebuyAmount ('max' | 'min' | chips), topUpBelow, topUpTo, dealerSeat.
   * Returns { cfg, setup }; throws CashError (code from game-format.js) when the configuration cannot be played.
   */
  function cashFromOptions(o = {}) {
    const formatId = o.format || 'cash-8max';
    if (!CASH_FORMATS.includes(formatId)) throw new CashError('unsupported-format', 'Unknown cash format "' + formatId + '" (cash formats: ' + CASH_FORMATS.join(', ') + ')');
    const cfg = GF.defaults(formatId), n = cfg.maxSeats;
    if (o.sb !== undefined) cfg.blinds.small = o.sb; if (o.bb !== undefined) cfg.blinds.big = o.bb;
    if (o.bb !== undefined && isInt(o.bb) && o.bb > 0) cfg.denomination.chipsPerBigBlind = o.bb;
    const bb = cfg.blinds.big;
    if (o.stacks) {
      if (!Array.isArray(o.stacks) || o.stacks.length !== n) throw new CashError('incorrect-seat-count', 'A ' + GF.FORMATS[formatId].label.toLowerCase() + ' needs ' + n + ' stacks (one per seat, 0 = empty seat); got ' + (Array.isArray(o.stacks) ? o.stacks.length : 'none'));
      cfg.seats = o.stacks.map((s, i) => ({ seatId: i, occupied: s > 0, stack: s > 0 ? s : 0, sittingOut: false }));
    } else { const st = o.stack === undefined ? 100 * bb : o.stack; cfg.seats.forEach((s) => { s.stack = st; }); }
    (o.sittingOut || []).forEach((i) => { if (cfg.seats[i] && cfg.seats[i].occupied) cfg.seats[i].sittingOut = true; });
    const largest = Math.max(0, ...cfg.seats.map((s) => s.stack));
    cfg.cash.minBuyIn = o.minBuyIn !== undefined ? o.minBuyIn : Math.min(20 * bb, Math.max(bb, Math.min(...cfg.seats.filter((s) => s.occupied).map((s) => s.stack))));
    cfg.cash.maxBuyIn = o.maxBuyIn !== undefined ? o.maxBuyIn : Math.max(100 * bb, largest);
    if (o.ante !== undefined) cfg.ante = o.ante > 0 ? { type: 'per-player', amount: o.ante } : { type: 'none', amount: 0 };
    if (o.straddle) cfg.straddle = { enabled: true, type: o.straddleType || 'utg-live', amount: o.straddle };
    if (o.rakePercent) cfg.rake = { enabled: true, percent: o.rakePercent, cap: o.rakeCap || 0, noFlopNoDrop: o.noFlopNoDrop !== false, ...(o.rakeCapsByPlayers ? { capsByPlayers: o.rakeCapsByPlayers } : {}) };
    const rb = o.rebuy || 'off';
    if (!['off', 'manual', 'automatic'].includes(rb)) throw new CashError('invalid-cash', 'Rebuy must be off, manual or automatic');
    cfg.cash.rebuys = rb === 'off' ? { enabled: false } : { enabled: true, mode: rb, amount: o.rebuyAmount === undefined ? 'max' : o.rebuyAmount };
    if (o.topUpTo) cfg.cash.topUp = { enabled: true, below: o.topUpBelow === undefined ? o.topUpTo : o.topUpBelow, to: o.topUpTo };
    if (o.dealerSeat !== undefined) cfg.dealerSeat = o.dealerSeat; else { const f = cfg.seats.findIndex((x) => x.occupied && !x.sittingOut && x.stack > 0); cfg.dealerSeat = f < 0 ? 0 : f; }
    return { cfg, setup: cashSetup(cfg) };
  }

  /** A cash table for a setup, players seated; the first hand's button on setup.dealerSeat. opt: { audit, label, TableClass (tests: a deliberately faulty subclass) } */
  function newCashTable(id, seed, setup, opt = {}) {
    const T = opt.TableClass || CashTable, t = new T(id, seed, setup.seats, { blinds: setup.blinds, straddle: setup.straddle, rake: setup.rake });
    t.dealer = (setup.dealerSeat - 1 + setup.seats) % setup.seats;
    if (opt.audit) AU.attach(t, { label: opt.label, cash: true, straddle: setup.straddle, rake: setup.rake, maxProblems: opt.maxProblems });
    setup.stacks.forEach((s, i) => { if (s > 0) t.sitDown(i, s); });
    setup.sittingOut.forEach((i) => { if (t.seatState[i] === SEAT.SEATED) t.sitOut(i); });
    return t;
  }

  // ---------------------------------------------------------------- the session
  /**
   * A cash-game SESSION on one table: seats, buy-ins, rebuys, top-ups, players joining / leaving / sitting out, and the accounts.
   * Between hands it applies, in this order: (1) operator requests queued with request(); (2) busted players: an AUTOMATIC rebuy when
   * rebuys are automatic; with MANUAL rebuys the player sits out and waits for a rebuy (request) or leaves; with rebuys off the player
   * leaves the seat (nobody is ever eliminated: the seat is free again for a new buy-in); (3) automatic top-ups; (4) scripted
   * session events when `events` is on (deterministic, seeded: joins, leaves, sitting out / back, manual rebuys of waiting players).
   * The session continues until stop() / maxHands, or until fewer than two players can be dealt in and nothing can change that.
   */
  class CashSession {
    /** o: { setup (cashSetup / cashFromOptions), id, seed, audit (default true), events (default false), eventRates, label } */
    constructor(o) {
      this.setup = o.setup; req(this.setup && this.setup.cash, 'A cash setup is required');
      this.t = newCashTable(o.id || 1, o.seed || 1, this.setup, { audit: o.audit !== false, label: o.label || (this.setup.formatId + ' seed ' + (o.seed || 1)), TableClass: o.TableClass });
      this.rng = new EM.RNG((((o.seed || 1) >>> 0) * 2246822519 + 7) >>> 0 || 1);
      this.protectedSeats = new Set(o.protectedSeats || []);   // seats scripted events never move (e.g. the seats played through the window)
      this.events = !!o.events; this.rates = { leave: 0.012, join: 0.12, sitOut: 0.015, sitIn: 0.35, manualRebuy: 0.5, ...(o.eventRates || {}) };
      this.accounts = this.setup.stacks.map((s) => ({ buyIn: s, buyIns: s > 0 ? 1 : 0, rebuy: 0, rebuys: 0, topUp: 0, topUps: 0, cashOut: 0, leaves: 0, joinedHand: s > 0 ? 0 : null }));
      this.queue = []; this.journal = []; this.stopped = false; this.endReason = null; this.handsPlayed = 0;
      this.counts = { joins: 0, leaves: 0, sitOuts: 0, sitIns: 0, rebuysAuto: 0, rebuysManual: 0, topUps: 0, bustedWaiting: 0, bustedLeft: 0 };
    }
    get table() { return this.t; }
    _log(kind, seat, chips) { const e = { hand: this.t.hand, kind, seat, chips: chips || 0 }; this.journal.push(e); if (this.journal.length > 5000) this.journal.shift(); return e; }
    _rebuyAmount(stack) { const r = this.setup.rebuys, b = this.setup.buyIn, target = r.amount === 'max' ? b.max : r.amount === 'min' ? b.min : r.amount; return Math.max(0, Math.min(b.max - stack, target)); }
    /** Operator request between hands: {kind: 'rebuy'|'top-up'|'leave'|'join'|'sit-out'|'sit-in', seat, chips}. Applied before the next hand. */
    request(r) { this.queue.push({ ...r }); }
    /** Validated seat operations (used by requests, automatic rules and scripted events). Each returns true when applied. */
    join(seat, chips) { const b = this.setup.buyIn; if (this.t.seatState[seat] !== SEAT.EMPTY || !(isInt(chips) && chips >= b.min && chips <= b.max)) return false; this.t.sitDown(seat, chips); const a = this.accounts[seat]; a.buyIn += chips; a.buyIns++; a.joinedHand = this.t.hand; this.counts.joins++; this._log('join', seat, chips); return true; }
    leave(seat) { if (this.t.seatState[seat] === SEAT.EMPTY) return false; const c = this.t.leave(seat), a = this.accounts[seat]; a.cashOut += c; a.leaves++; this.counts.leaves++; this._log('leave', seat, c); return true; }
    rebuy(seat, chips, auto) {
      const b = this.setup.buyIn, p = this.t.players[seat]; if (!this.setup.rebuys.enabled || this.t.seatState[seat] === SEAT.EMPTY) return false;
      // a rebuy brings a player to at least the minimum buy-in and never above the maximum
      if (!(isInt(chips) && chips > 0 && p.stack + chips <= b.max && p.stack + chips >= b.min)) return false;
      this.t.addChips(seat, chips); const a = this.accounts[seat]; a.rebuy += chips; a.rebuys++; if (auto) this.counts.rebuysAuto++; else this.counts.rebuysManual++; this._log(auto ? 'rebuy-auto' : 'rebuy-manual', seat, chips);
      if (this.t.seatState[seat] === SEAT.SITTING_OUT && this._bustedOut && this._bustedOut.has(seat)) { this.t.sitIn(seat); this._bustedOut.delete(seat); }
      return true;
    }
    topUp(seat) {
      const tu = this.setup.topUp, p = this.t.players[seat]; if (!tu.enabled || this.t.seatState[seat] !== SEAT.SEATED || p.stack === 0 || p.stack >= tu.below) return false;
      const add = tu.to - p.stack; if (add <= 0) return false; this.t.addChips(seat, add); const a = this.accounts[seat]; a.topUp += add; a.topUps++; this.counts.topUps++; this._log('top-up', seat, add); return true;
    }
    sitOut(seat) { if (this.t.seatState[seat] !== SEAT.SEATED) return false; this.t.sitOut(seat); this.counts.sitOuts++; this._log('sit-out', seat); return true; }
    sitIn(seat) { if (this.t.seatState[seat] !== SEAT.SITTING_OUT || this.t.players[seat].stack === 0) return false; this.t.sitIn(seat); if (this._bustedOut) this._bustedOut.delete(seat); this.counts.sitIns++; this._log('sit-in', seat); return true; }

    /** Everything that happens between two hands (see the class comment). Returns the applied events. */
    betweenHands() {
      const t = this.t, n = t.seats, before = this.journal.length; this._bustedOut = this._bustedOut || new Set();
      for (const r of this.queue.splice(0)) {
        const ok = r.kind === 'rebuy' ? this.rebuy(r.seat, r.chips === undefined ? this._rebuyAmount(t.players[r.seat].stack) : r.chips, false) : r.kind === 'top-up' ? this.topUp(r.seat) : r.kind === 'leave' ? this.leave(r.seat)
          : r.kind === 'join' ? this.join(r.seat, r.chips) : r.kind === 'sit-out' ? this.sitOut(r.seat) : r.kind === 'sit-in' ? this.sitIn(r.seat) : false;
        if (!ok) this._log('request-refused', r.seat, r.chips);
      }
      for (let i = 0; i < n; i++) {   // busted players: never eliminated
        if (t.seatState[i] === SEAT.EMPTY || t.players[i].stack > 0) continue;
        if (this.setup.rebuys.enabled && this.setup.rebuys.mode === 'automatic') { this.rebuy(i, this._rebuyAmount(0), true); continue; }
        if (!this.setup.rebuys.enabled) { this.leave(i); this.counts.bustedLeft++; continue; }   // no rebuys: the busted player leaves the seat (cash-out 0)
        if (t.seatState[i] === SEAT.SEATED) { t.sitOut(i); this._bustedOut.add(i); this.counts.bustedWaiting++; this._log('busted-waiting', i); }
      }
      for (let i = 0; i < n; i++) this.topUp(i);
      if (this.events) {
        const R = this.rates, x = () => this.rng.next();
        for (let i = 0; i < n; i++) {
          const st = t.seatState[i]; if (this.protectedSeats.has(i)) continue;
          if (st === SEAT.EMPTY) { if (x() < R.join) { const b = this.setup.buyIn, bb = this.setup.blinds.bb, k = Math.floor((b.max - b.min) / bb); this.join(i, b.min + bb * Math.floor(x() * (k + 1))); } continue; }
          if (this._bustedOut.has(i)) { if (x() < R.manualRebuy && this.setup.rebuys.enabled) this.rebuy(i, this._rebuyAmount(0), false); else if (x() < 0.3) this.leave(i); continue; }
          if (x() < R.leave) { this.leave(i); continue; }
          if (st === SEAT.SEATED && x() < R.sitOut) this.sitOut(i); else if (st === SEAT.SITTING_OUT && x() < R.sitIn) this.sitIn(i);
        }
      }
      this.reconcile();
      return this.journal.slice(before);
    }

    /** chips on the table + rake + cashed out = bought in; throws on any difference (the session's accounting check). */
    reconcile() {
      const r = this.report(); req(r.reconciled, 'Session accounting does not reconcile: ' + JSON.stringify(r.totals)); return r;
    }
    report() {
      const t = this.t, seats = this.accounts.map((a, i) => {
        const stack = t.players[i].stack + t.players[i].total, inn = a.buyIn + a.rebuy + a.topUp;
        return { seat: i, state: t.seatState[i], stack, boughtIn: inn, buyIn: a.buyIn, buyIns: a.buyIns, rebuy: a.rebuy, rebuys: a.rebuys, topUp: a.topUp, topUps: a.topUps, cashOut: a.cashOut, profit: stack + a.cashOut - inn };
      });
      const sum = (k) => seats.reduce((x, s) => x + s[k], 0), totals = { onTable: sum('stack'), rake: t.rakeTotal, cashOut: sum('cashOut'), boughtIn: sum('boughtIn'), profit: sum('profit') };
      return { hands: t.hand, seats, totals, reconciled: totals.onTable + totals.rake + totals.cashOut === totals.boughtIn && totals.profit === -totals.rake, rakeTotal: t.rakeTotal, counts: { ...this.counts }, endReason: this.endReason };
    }
    /** Start the next hand (after the between-hands step). false = no hand could start (insufficient players). */
    nextHand() {
      if (this.stopped) return false;
      this.betweenHands();
      const ok = this.t.startHand();
      if (ok) this.handsPlayed++;
      return ok;
    }
    stop(reason) { this.stopped = true; this.endReason = reason || 'stopped'; }
  }

  /**
   * Play a cash session headless. o: { setup, seed, policy ('mixed' | 'passive' | 'aggressive'), hands (default 1000), events, eventRates,
   * maxActions, id, refill (default true: when fewer than two players can be dealt in and seats are free, a scripted player joins so long
   * sessions keep running; false: the session ends with 'insufficient-players') }. Returns { hands, actions, report, audit }.
   */
  function runSession(o) {
    const s = new CashSession({ setup: o.setup, id: o.id, seed: o.seed, events: o.events, eventRates: o.eventRates, label: o.label, TableClass: o.TableClass });
    const t = s.t, pol = new ST.ScriptedPolicy(o.seed || 1, o.policy || 'mixed'), want = o.hands || 1000, maxActions = o.maxActions || want * 400;
    let actions = 0, now = 1, idle = 0;
    while (s.handsPlayed < want && actions < maxActions) {
      if (t.status === 'playing') { const d = pol.decide(t); t.execute(t.request(d.type, d.amount, now), now); actions++; now++; continue; }
      if (!s.nextHand()) {
        if (o.refill === false || ++idle > 3) { s.stop('insufficient-players'); break; }
        const empty = t.seatState.map((x, i) => (x === SEAT.EMPTY ? i : -1)).filter((i) => i >= 0);
        for (const i of empty.slice(0, 2)) s.request({ kind: 'join', seat: i, chips: s.setup.buyIn.max });
        for (let i = 0; i < t.seats; i++) if (t.seatState[i] === SEAT.SITTING_OUT && t.players[i].stack > 0) s.request({ kind: 'sit-in', seat: i });
        continue;
      }
      idle = 0;
    }
    if (!s.endReason) s.stop(s.handsPlayed >= want ? 'hands-reached' : 'action-limit');
    return { formatId: s.setup.formatId, hands: s.handsPlayed, actions, report: s.reconcile(), audit: t.audit ? t.audit.summary() : null, session: s };
  }

  /**
   * The cash configuration the ACCEPTANCE tools play (Linux fake host and Windows real windows alike): 100 BB stacks, blinds 50 / 100,
   * a 2 BB live straddle, 5 % rake capped at 3 BB with no flop no drop, automatic rebuys, top-ups to 100 BB below 50 BB, and players
   * joining, leaving and sitting out between hands.
   */
  const ACCEPTANCE_PRESET = Object.freeze({ stack: 10000, straddle: 200, rakePercent: 5, rakeCap: 300, noFlopNoDrop: true, rebuy: 'automatic', topUpBelow: 5000, topUpTo: 10000 });
  /** The same preset as tools/test-table-035.cjs arguments (with --cash-events). */
  function presetArgs(p = ACCEPTANCE_PRESET) { return ['--stack-chips', String(p.stack), '--ante-chips', '0', '--straddle-chips', String(p.straddle), '--rake-percent', String(p.rakePercent), '--rake-cap', String(p.rakeCap), '--no-flop-no-drop', p.noFlopNoDrop ? 'on' : 'off', '--rebuy', p.rebuy, '--top-up-below', String(p.topUpBelow), '--top-up-to', String(p.topUpTo), '--cash-events']; }
  /** What the WORKBENCH must be told about a cash table to track it (hand-state.js / simulator-controls.js): stakes, straddle, rake. */
  function workbenchRules(setup) {
    return { stakes: { sb: setup.blinds.sb, bb: setup.blinds.bb, ante: setup.blinds.ante }, cash: { straddle: setup.straddle && setup.straddle.enabled ? { amount: setup.straddle.amount } : null,
      rake: setup.rake && setup.rake.enabled ? { percent: setup.rake.percent, cap: setup.rake.cap || 0, capsByPlayers: setup.rake.capsByPlayers || null, noFlopNoDrop: setup.rake.noFlopNoDrop !== false } : null } };
  }

  return { CASH_FORMATS, SEAT, ACCEPTANCE_PRESET, presetArgs, workbenchRules, CashError, CashTable, CashSession, rakeRule, rakeCap, computeRake, effectiveStacks, cashSetup, cashFromOptions, newCashTable, runSession };
});
