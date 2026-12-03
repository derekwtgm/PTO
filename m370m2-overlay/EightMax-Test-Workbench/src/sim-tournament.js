/* EightMax Test Workbench 0.37.0 Milestone 2: SIMULATOR TOURNAMENT SETUP and SCRIPTED PLAY (six-max and eight-max).
 *
 * The bundled simulator (engine.js Table) plays tables of 2 to 8 seats. This module connects it to the Milestone 1 game-format
 * configuration (game-format.js), so a simulator table is set up from a validated format instead of an eight-seat assumption:
 *   - simulatorSetup(cfg)  -> { formatId, seats, stacks (0 = empty seat), blinds {sb, bb, ante}, dealerSeat, emptySeats } or a refusal.
 *     Only tournament formats are played by the simulator in Milestone 2 (cash games: 'feature-not-implemented').
 *   - setupFromOptions({format, stack, sb, bb, ante, stacks}) builds and validates such a configuration from the simulator's
 *     command-line / dialog values (chips; 100 chips = 1 BB).
 *   - newTable(id, seed, setup, opt) -> an engine Table for that setup (dealer button placed on setup.dealerSeat for the first hand).
 *   - ScriptedPolicy: deterministic, seeded, SCRIPTED decisions for offline tests and the simulator's autoplay seats. It is a test
 *     policy that exercises every action (fold, check, call, bet / raise of several sizes, all-in) so side pots, split pots and
 *     eliminations occur often. It is not a strategy: no solver, no EV, no claim of good play.
 *   - runTournament(...) plays a complete tournament headless with the independent audit (sim-audit.js) attached.
 * Nothing here starts a process, reads files or touches any solver.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./game-format.js'), require('./sim-audit.js'));
  else root.WorkbenchSimTournament = factory(root.EightMax, root.WorkbenchGameFormat, root.WorkbenchSimAudit);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (EM, GF, AU) {
  'use strict';

  const SIMULATOR_FORMATS = Object.freeze(['tournament-6max', 'tournament-8max']);
  class SetupError extends Error { constructor(code, message) { super(message); this.name = 'SetupError'; this.code = code; } }

  /** Simulator parameters from a game-format configuration (validated). Throws SetupError with a code. */
  function simulatorSetup(cfg) {
    const v = GF.validate(cfg);
    if (!v.ok) throw new SetupError(v.errors[0].code, v.errors.map((e) => e.message).join('; '));
    if (cfg.classification !== 'tournament') throw new SetupError('feature-not-implemented', 'The simulator plays tournament formats in Milestone 2; ' + cfg.formatId + ' is configuration only');
    if (!SIMULATOR_FORMATS.includes(cfg.formatId)) throw new SetupError('unsupported-format', 'The simulator does not play ' + cfg.formatId);
    const stacks = cfg.seats.map((s) => (s.occupied && !s.sittingOut ? s.stack : 0));
    if (cfg.seats.some((s) => s.occupied && s.sittingOut)) throw new SetupError('feature-not-implemented', 'Sitting-out players are not played by the simulator in Milestone 2');
    if (stacks.filter((x) => x > 0).length < 2) throw new SetupError('invalid-player-count', 'A tournament needs at least two players with chips');
    if (stacks.some((x) => x > 100000)) throw new SetupError('invalid-stack', 'The simulator accepts stacks up to 100,000 chips');
    const ante = cfg.ante && cfg.ante.type === 'per-player' ? cfg.ante.amount : 0;
    let dealerSeat = cfg.dealerSeat; if (!(stacks[dealerSeat] > 0)) { const n = stacks.length; for (let k = 1; k <= n; k++) if (stacks[(dealerSeat + k) % n] > 0) { dealerSeat = (dealerSeat + k) % n; break; } }
    return { formatId: cfg.formatId, label: GF.FORMATS[cfg.formatId].label, seats: cfg.maxSeats, stacks, blinds: { sb: cfg.blinds.small, bb: cfg.blinds.big, ante }, dealerSeat,
      emptySeats: cfg.seats.map((s, i) => (s.occupied ? -1 : i)).filter((i) => i >= 0), startingPot: v.derived && v.derived.startingPot };
  }

  /**
   * Configuration from simple simulator values (chips): format (default tournament-8max), stack (every seat) or stacks (one per seat,
   * 0 = empty seat), sb, bb, ante (individual, 0 = none), dealerSeat. Validated by game-format.js.
   */
  function setupFromOptions(o = {}) {
    const formatId = o.format || 'tournament-8max';
    if (!GF.FORMATS[formatId]) throw new SetupError('unsupported-format', 'Unknown table format "' + formatId + '" (the simulator plays ' + SIMULATOR_FORMATS.join(', ') + ')');
    const cfg = GF.defaults(formatId), n = cfg.maxSeats;
    if (o.stacks) {
      if (!Array.isArray(o.stacks) || o.stacks.length !== n) throw new SetupError('incorrect-seat-count', 'A ' + GF.FORMATS[formatId].label.toLowerCase() + ' needs ' + n + ' stacks (one per seat, 0 = empty seat); got ' + (Array.isArray(o.stacks) ? o.stacks.length : 'none'));
      cfg.seats = o.stacks.map((s, i) => ({ seatId: i, occupied: s > 0, stack: s > 0 ? s : 0, sittingOut: false }));
    } else if (o.stack !== undefined) cfg.seats.forEach((s) => { s.stack = o.stack; });
    if (o.sb !== undefined) cfg.blinds.small = o.sb; if (o.bb !== undefined) cfg.blinds.big = o.bb;
    // the simulator counts in chips: 1 BB = the big blind in chips (game-format.js requires chipsPerBigBlind = big blind)
    if (o.bb !== undefined && Number.isSafeInteger(o.bb) && o.bb > 0) cfg.denomination.chipsPerBigBlind = o.bb;
    if (o.ante !== undefined) cfg.ante = o.ante > 0 ? { type: 'per-player', amount: o.ante } : { type: 'none', amount: 0 };
    if (o.dealerSeat !== undefined) cfg.dealerSeat = o.dealerSeat; else { const first = cfg.seats.findIndex((x) => x.occupied); cfg.dealerSeat = first < 0 ? 0 : first; }
    if (cfg.tournament) { const first = cfg.seats.find((s) => s.occupied); cfg.tournament.startingStack = first ? first.stack : cfg.tournament.startingStack; cfg.tournament.blindLevels = [{ level: 1, small: cfg.blinds.small, big: cfg.blinds.big, ante: cfg.ante.type === 'per-player' ? cfg.ante.amount : 0 }]; }
    return { cfg, setup: simulatorSetup(cfg) };
  }

  /** An engine table for a setup. opt: { persistentStacks (default true: a tournament), audit (attach sim-audit), label } */
  function newTable(id, seed, setup, opt = {}) {
    const t = new EM.Table(id, seed, setup.seats, { persistentStacks: opt.persistentStacks !== false, blinds: setup.blinds });
    t.setNextStacks(setup.stacks);
    // the first hand's button: Table.startHand moves the button to the next funded seat after t.dealer
    t.dealer = (setup.dealerSeat - 1 + setup.seats) % setup.seats;
    if (opt.audit) AU.attach(t, { label: opt.label, emptySeats: setup.emptySeats });
    return t;
  }

  /** Deterministic scripted test policy (see the header). style: 'mixed' (default), 'passive', 'aggressive'. */
  class ScriptedPolicy {
    constructor(seed = 1, style = 'mixed') { this.rng = new EM.RNG(((seed >>> 0) * 2654435761) >>> 0 || 1); this.style = style; }
    decide(t) {
      const l = t.legal(); if (!l) throw new Error('No decision available');
      const x = this.rng.next(), y = this.rng.next(), p = t.players[t.actor], pot = t.pot(), agg = this.style === 'aggressive' ? 1.6 : this.style === 'passive' ? 0.3 : 1;
      const raiseTo = (to) => ({ type: 'raise', amount: Math.max(Math.min(l.minRaiseTo, l.maxRaiseTo), Math.min(l.maxRaiseTo, Math.round(to))) });
      const shortStack = p.stack + p.bet <= t.blinds.bb * 12;
      if (l.canRaise && x < 0.06 * agg + (shortStack ? 0.18 * agg : 0)) return raiseTo(l.maxRaiseTo);   // all-in
      if (l.canRaise && x < 0.20 * agg) return raiseTo(y < 0.4 ? l.minRaiseTo : y < 0.8 ? t.currentBet + Math.max(t.blinds.bb, pot * 0.66) : t.currentBet + pot);
      if (l.canCheck) return { type: 'check', amount: 0 };
      const price = l.callAmount / (pot + l.callAmount);
      if (x < 0.30 + price * 0.5 - (shortStack ? 0.1 : 0)) return { type: 'fold', amount: 0 };
      return { type: 'call', amount: 0 };
    }
  }

  /**
   * Play one tournament to its end, headless. o: { setup (from simulatorSetup / setupFromOptions), seed, policy ('mixed' ...),
   * maxHands (default 5000), maxActions (default 200000), id }. Returns { complete, hands, actions, winner, finalStacks,
   * eliminationOrder [{seat, hand}], audit (sim-audit summary) }. The audit is attached, so every hand is checked independently.
   */
  function runTournament(o) {
    const s = o.setup, t = newTable(o.id || 1, o.seed || 1, s, { audit: true, label: s.formatId + ' seed ' + (o.seed || 1) });
    const pol = new ScriptedPolicy(o.seed || 1, o.policy || 'mixed'), maxHands = o.maxHands || 5000, maxActions = o.maxActions || 200000;
    let actions = 0, now = 1; const order = [], out = new Set(s.emptySeats);
    while (t.hand < maxHands && actions < maxActions) {
      if (t.status !== 'playing') {
        if (t.status === 'complete') t.players.forEach((p, i) => { if (p.stack === 0 && !out.has(i)) { out.add(i); order.push({ seat: i, hand: t.hand }); } });
        if (t.startHand() === false) break; continue;
      }
      const d = pol.decide(t); t.execute(t.request(d.type, d.amount, now), now); actions++; now++;
    }
    const finalStacks = t.players.map((p) => p.stack), funded = finalStacks.map((x, i) => (x > 0 ? i : -1)).filter((i) => i >= 0);
    return { formatId: s.formatId, seats: s.seats, complete: !!t.tournamentComplete, hands: t.hand, actions, winner: funded.length === 1 ? funded[0] : null, finalStacks, eliminationOrder: order, audit: t.audit.summary() };
  }

  return { SIMULATOR_FORMATS, SetupError, simulatorSetup, setupFromOptions, newTable, ScriptedPolicy, runTournament };
});
