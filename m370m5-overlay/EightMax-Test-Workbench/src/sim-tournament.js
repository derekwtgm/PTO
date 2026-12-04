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
 *
 * 0.37.0 Milestone 5 - ADVANCED TOURNAMENTS (rules: src/tournament-structure.js header and docs/TOURNAMENT-RULES-0.37.0-M5.md):
 *   - TournamentTable EXTENDS engine.js Table (unchanged) and replaces only the start of a hand and the showdown settlement:
 *       * the stakes can change BETWEEN hands (setStakes; refused during a hand);
 *       * ante types: none, individual (as before, byte for byte the same deal), big-blind (the big blind posts the blind first, then the
 *         ante from what is left; the ante is dead money in the main pot);
 *       * settlement repairs a carried defect of the shared engine settlement (engine.js distribute): a contribution level paid only by
 *         FOLDED players (a small blind that folds above two players all-in for less) threw 'Pot has no eligible player' and stopped the
 *         table. Such chips are dead money and go to the pot below them (the rule hand-ledger.js has had since 0.37.0 M3). Everything
 *         else is settled exactly as before (per contribution level, odd chips from the left of the button).
 *     Every tournament table built by newTable is a TournamentTable; with the default structure it deals and settles exactly like the
 *     Milestone 2 table (same random numbers, same forced bets), except that the case above no longer stops the table.
 *   - TournamentSession: one table's tournament: the blind structure (fixed, by time or by hands), breaks, the tournament clock (pause and
 *     resume stop and restart it), eliminations and finishing places (simultaneous eliminations: larger starting stack first, equal
 *     stacks tie), payouts of a SIMULATED prize pool, the information the display shows, and versioned save / load (CRC-32 checked;
 *     corrupted or incompatible states are refused with a code). The clock is either real (milliseconds from now()) or simulated
 *     (advanced by the caller, deterministic: used by every headless test).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./game-format.js'), require('./sim-audit.js'), require('./tournament-structure.js'));
  else root.WorkbenchSimTournament = factory(root.EightMax, root.WorkbenchGameFormat, root.WorkbenchSimAudit, root.WorkbenchTournamentStructure);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (EM, GF, AU, TS) {
  'use strict';

  const SIMULATOR_FORMATS = Object.freeze(['tournament-6max', 'tournament-8max']);
  class SetupError extends Error { constructor(code, message) { super(message); this.name = 'SetupError'; this.code = code; } }
  const isInt = Number.isSafeInteger;
  const req = (x, m) => { if (!x) throw new Error(m); };
  const ANTE_OF_CFG = Object.freeze({ 'per-player': 'individual', 'big-blind-ante': 'big-blind', none: 'none' });
  const CFG_OF_ANTE = Object.freeze({ individual: 'per-player', 'big-blind': 'big-blind-ante', none: 'none' });
  const PROGRESSION_OF_CFG = Object.freeze({ manual: 'fixed', time: 'time', hands: 'hands' });
  const CFG_OF_PROGRESSION = Object.freeze({ fixed: 'manual', time: 'time', hands: 'hands' });

  /** 0.37.0 M5: the tournament structure (tournament-structure.js form) described by a game-format configuration. */
  function structureFromConfig(cfg) {
    const t = cfg.tournament, anteType = ANTE_OF_CFG[cfg.ante && cfg.ante.type] || 'none';
    return { schema: 'eightmax-tournament-structure', schemaVersion: 1, name: t.structureName || 'Configured structure', speed: t.speed || (t.blindProgression === 'manual' ? 'fixed' : 'custom'), startingStack: t.startingStack, anteType,
      progression: PROGRESSION_OF_CFG[t.blindProgression] || t.blindProgression,
      levels: t.blindLevels.map((l) => ({ small: l.small, big: l.big, ante: anteType === 'none' ? 0 : l.ante, ...(isInt(l.seconds) ? { seconds: l.seconds } : {}), ...(isInt(l.hands) ? { hands: l.hands } : {}) })),
      breaks: (t.breaks || []).map((b) => ({ afterLevel: b.afterLevel, seconds: b.seconds })) };
  }
  /** 0.37.0 M5: the payout structure (tournament-structure.js form) of a configuration, or null when payouts are off. */
  function payoutsFromConfig(cfg) {
    const p = cfg.tournament && cfg.tournament.payouts; if (!p || !p.enabled) return null;
    return { schema: 'eightmax-payout-structure', schemaVersion: 1, id: p.id || 'custom', name: p.name || 'Configured payouts', prizePool: p.prizePool, places: p.places.slice() };
  }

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
    const ante = cfg.ante && (cfg.ante.type === 'per-player' || cfg.ante.type === 'big-blind-ante') ? cfg.ante.amount : 0;
    let dealerSeat = cfg.dealerSeat; if (!(stacks[dealerSeat] > 0)) { const n = stacks.length; for (let k = 1; k <= n; k++) if (stacks[(dealerSeat + k) % n] > 0) { dealerSeat = (dealerSeat + k) % n; break; } }
    const structure = structureFromConfig(cfg), payouts = payoutsFromConfig(cfg);
    try { TS.assertStructure(structure); if (payouts) TS.assertPayouts(payouts, stacks.filter((x) => x > 0).length); } catch (e) { throw new SetupError(e.code || 'invalid-tournament', e.message); }
    return { formatId: cfg.formatId, label: GF.FORMATS[cfg.formatId].label, seats: cfg.maxSeats, stacks, blinds: { sb: cfg.blinds.small, bb: cfg.blinds.big, ante }, dealerSeat,
      emptySeats: cfg.seats.map((s, i) => (s.occupied ? -1 : i)).filter((i) => i >= 0), startingPot: v.derived && v.derived.startingPot,
      anteType: structure.anteType, structure, payouts };
  }

  /**
   * Configuration from simple simulator values (chips): format (default tournament-8max), stack (every seat) or stacks (one per seat,
   * 0 = empty seat), sb, bb, ante (individual, 0 = none), dealerSeat. Validated by game-format.js.
   * 0.37.0 M5: structure (a tournament-structure.js structure; its first level and starting stack win over sb / bb / ante / stack unless
   * those are given) and payouts (a payout structure, or null). Without them: the fixed-blind tournament exactly as before.
   */
  function setupFromOptions(o = {}) {
    const formatId = o.format || 'tournament-8max';
    if (!GF.FORMATS[formatId]) throw new SetupError('unsupported-format', 'Unknown table format "' + formatId + '" (the simulator plays ' + SIMULATOR_FORMATS.join(', ') + ')');
    const cfg = GF.defaults(formatId), n = cfg.maxSeats, S = o.structure || null;
    if (S) { try { TS.assertStructure(S); } catch (e) { throw new SetupError(e.code || 'invalid-tournament', e.message); } }
    if (o.stacks) {
      if (!Array.isArray(o.stacks) || o.stacks.length !== n) throw new SetupError('incorrect-seat-count', 'A ' + GF.FORMATS[formatId].label.toLowerCase() + ' needs ' + n + ' stacks (one per seat, 0 = empty seat); got ' + (Array.isArray(o.stacks) ? o.stacks.length : 'none'));
      cfg.seats = o.stacks.map((s, i) => ({ seatId: i, occupied: s > 0, stack: s > 0 ? s : 0, sittingOut: false }));
    } else if (o.stack !== undefined) cfg.seats.forEach((s) => { s.stack = o.stack; });
    else if (S) cfg.seats.forEach((s) => { s.stack = S.startingStack; });
    const first = S ? S.levels[0] : null;
    cfg.blinds.small = o.sb !== undefined ? o.sb : first ? first.small : cfg.blinds.small; cfg.blinds.big = o.bb !== undefined ? o.bb : first ? first.big : cfg.blinds.big;
    // the simulator counts in chips: 1 BB = the big blind in chips (game-format.js requires chipsPerBigBlind = big blind)
    if (Number.isSafeInteger(cfg.blinds.big) && cfg.blinds.big > 0) cfg.denomination.chipsPerBigBlind = cfg.blinds.big;
    const anteType = S ? S.anteType : 'individual', anteAmount = o.ante !== undefined ? o.ante : first ? (S.anteType === 'none' ? 0 : first.ante) : cfg.ante.amount;
    if (anteType === 'big-blind') cfg.ante = { type: 'big-blind-ante', amount: anteAmount };
    else if (anteType === 'none') cfg.ante = { type: 'none', amount: 0 };
    else cfg.ante = anteAmount > 0 ? { type: 'per-player', amount: anteAmount } : { type: 'none', amount: 0 };
    if (o.dealerSeat !== undefined) cfg.dealerSeat = o.dealerSeat; else { const f = cfg.seats.findIndex((x) => x.occupied); cfg.dealerSeat = f < 0 ? 0 : f; }
    if (cfg.tournament) {
      const firstSeat = cfg.seats.find((s) => s.occupied); cfg.tournament.startingStack = firstSeat ? firstSeat.stack : cfg.tournament.startingStack;
      if (S) {
        cfg.tournament.blindProgression = CFG_OF_PROGRESSION[S.progression]; cfg.tournament.speed = S.speed || 'custom'; cfg.tournament.structureName = S.name || 'Custom structure';
        cfg.tournament.blindLevels = S.levels.map((l, i) => ({ level: i + 1, small: i === 0 ? cfg.blinds.small : l.small, big: i === 0 ? cfg.blinds.big : l.big, ante: i === 0 ? cfg.ante.amount : (S.anteType === 'none' ? 0 : l.ante), ...(isInt(l.seconds) ? { seconds: l.seconds } : {}), ...(isInt(l.hands) ? { hands: l.hands } : {}) }));
        cfg.tournament.breaks = (S.breaks || []).map((b) => ({ ...b }));
      } else cfg.tournament.blindLevels = [{ level: 1, small: cfg.blinds.small, big: cfg.blinds.big, ante: cfg.ante.type === 'per-player' ? cfg.ante.amount : 0 }];
      if (o.payouts) cfg.tournament.payouts = { enabled: true, id: o.payouts.id || 'custom', name: o.payouts.name, prizePool: o.payouts.prizePool, places: o.payouts.places.slice() };
      if (o.payoffModel === 'icm') cfg.payoffModel = 'icm';
    }
    return { cfg, setup: simulatorSetup(cfg) };
  }

  // ------------------------------------------------------------------ the tournament table
  /** The same shuffle as engine.js (Fisher-Yates over the table's RNG), so the default structure deals exactly the same cards. */
  function shuffledDeck(rng) { const d = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; }

  class TournamentTable extends EM.Table {
    /** o: { blinds: {sb, bb, ante}, anteType: 'individual' (default) | 'big-blind' | 'none' } */
    constructor(id, seed, seats, o = {}) {
      super(id, seed, seats, { persistentStacks: o.persistentStacks !== false, blinds: o.blinds ? { sb: o.blinds.sb, bb: o.blinds.bb, ante: o.blinds.ante } : undefined });
      this.tournamentTable = true; this.anteType = o.anteType || 'individual';
      req(TS.ANTE_TYPES.includes(this.anteType), 'Unknown ante type ' + this.anteType);
      this.bbAnteSeat = -1; this.bbAntePaid = 0; this.onHandComplete = null; this.stakesChanges = 0; this.deadLevelRepairs = 0;
    }
    /** 0.37.0 M5: new stakes for the NEXT hand (blind level change). Refused while a hand is being played. */
    setStakes(s) {
      req(this.status !== 'playing', 'The stakes change only between hands');
      req([s.sb, s.bb, s.ante].every((x) => isInt(x) && x >= 0) && s.bb > 0 && s.sb > 0 && s.sb <= s.bb, 'Invalid stakes');
      if (s.anteType !== undefined) { req(TS.ANTE_TYPES.includes(s.anteType), 'Unknown ante type'); this.anteType = s.anteType; }
      if (this.blinds.sb === s.sb && this.blinds.bb === s.bb && this.blinds.ante === s.ante) return false;
      this.blinds = { sb: s.sb, bb: s.bb, ante: s.ante }; this.stakesChanges++; this.revision++; return true;
    }
    startHand() {
      req(!this.paused, 'Table is paused'); req(this.status === 'ready' || this.status === 'complete', 'Hand still active');
      if (this.persistentStacks && this.hand > 0 && this.players.filter((p) => p.stack > 0).length < 2) { this.tournamentComplete = true; this.actor = -1; this.status = 'complete'; return false; }
      this.players.forEach((p, i) => { if (!this.persistentStacks || this.hand === 0) p.stack = this.nextStacks ? this.nextStacks[i] : 2500; p.bet = 0; p.total = 0; p.folded = p.stack === 0; p.cards = []; p.actedAt = null; });
      if (this.nextStacks && (!this.persistentStacks || this.hand === 0)) this.bankroll = this.nextStacks.reduce((a, b) => a + b, 0);
      const active = this.players.map((p, i) => (p.stack > 0 ? i : -1)).filter((i) => i >= 0); req(active.length >= 2, 'Need at least two funded players');
      this.dealer = this.nextSeat(this.dealer, (p) => !p.folded); this.hand++; this.revision++; this.board = []; this.deck = shuffledDeck(this.rng); this.status = 'playing'; this.street = 'preflop';
      this.currentBet = this.blinds.bb; this.lastRaise = this.blinds.bb; this.awards = []; this.bbAnteSeat = -1; this.bbAntePaid = 0;
      const individual = this.anteType === 'individual' ? this.blinds.ante : 0;
      active.forEach((i) => { this.players[i].cards = [this.deck.pop(), this.deck.pop()]; this.pay(i, individual, false); });
      const sb = active.length === 2 ? this.dealer : this.nextSeat(this.dealer, (p) => !p.folded), bb = this.nextSeat(sb, (p) => !p.folded); this.sb = sb; this.bb = bb;
      this.pay(sb, this.blinds.sb, true); this.pay(bb, this.blinds.bb, true);
      // big-blind ante: the blind is posted first, then the ante from what is left (possibly nothing); dead money (see settle)
      if (this.anteType === 'big-blind' && this.blinds.ante > 0) { this.bbAnteSeat = bb; this.bbAntePaid = this.pay(bb, this.blinds.ante, false); }
      this.pending = new Set(active.filter((i) => this.players[i].stack > 0)); this.actor = this.nextSeat(bb, (_, i) => this.pending.has(i));
      this.note('New hand; blinds ' + this.blinds.sb + '/' + this.blinds.bb + (this.anteType === 'individual' && this.blinds.ante ? '; individual ante ' + this.blinds.ante : this.anteType === 'big-blind' && this.blinds.ante ? '; big-blind ante ' + this.bbAntePaid + ' by seat ' + (bb + 1) : '; no ante'));
      this.advance(bb); this.validate(); return true;
    }
    /** The pots of the hand in its current state (see the module header). Pure. */
    pots() {
      const P = this.players, dead = this.bbAnteSeat >= 0 ? this.bbAntePaid : 0, live = P.map((p, i) => p.total - (i === this.bbAnteSeat ? dead : 0));
      const levels = Array.from(new Set(live.filter((x) => x > 0))).sort((a, b) => a - b), pots = []; let prev = 0, carry = 0, deadLevels = 0;
      for (const lv of levels) {
        const contributors = live.map((x, i) => (x >= lv ? i : -1)).filter((i) => i >= 0), amount = (lv - prev) * contributors.length, eligible = contributors.filter((i) => !P[i].folded); prev = lv;
        if (!eligible.length) { deadLevels++; if (pots.length) pots[pots.length - 1].amount += amount; else carry += amount; continue; }
        pots.push({ amount, eligible, level: lv });
      }
      if (pots.length) pots[0].amount += dead + carry; else req(dead + carry === 0, 'Dead money with no eligible player');
      return { pots, dead, deadLevels };
    }
    settle() {
      const { pots, deadLevels } = this.pots(), n = this.players.length, aw = new Array(n).fill(0);
      if (deadLevels) this.deadLevelRepairs++;
      for (const pot of pots) {
        let winners = pot.eligible;
        if (winners.length > 1) { const ranks = winners.map((i) => EM.evaluate(this.players[i].cards.concat(this.board))), best = Math.max(...ranks); winners = winners.filter((_, j) => ranks[j] === best); }
        winners = winners.slice().sort((a, b) => ((a - this.dealer - 1 + n) % n) - ((b - this.dealer - 1 + n) % n));
        const share = Math.floor(pot.amount / winners.length); winners.forEach((i, j) => { aw[i] += share + (j < pot.amount % winners.length ? 1 : 0); });
      }
      return aw;
    }
    showdown() { this.awards = this.settle(); this.finish(); }
    finish() { super.finish(); if (this.onHandComplete) this.onHandComplete(this); }
    snapshot() { const s = super.snapshot(); s.blinds = { ...this.blinds }; s.anteType = this.anteType; if (this.bbAnteSeat >= 0) s.bbAnte = { seat: this.bbAnteSeat, paid: this.bbAntePaid }; return s; }
  }

  /** An engine table for a setup. opt: { persistentStacks (default true: a tournament), audit (attach sim-audit), label } */
  function newTable(id, seed, setup, opt = {}) {
    const t = new TournamentTable(id, seed, setup.seats, { persistentStacks: opt.persistentStacks !== false, blinds: setup.blinds, anteType: setup.anteType || 'individual' });
    t.setNextStacks(setup.stacks);
    // the first hand's button: Table.startHand moves the button to the next funded seat after t.dealer
    t.dealer = (setup.dealerSeat - 1 + setup.seats) % setup.seats;
    if (opt.audit) AU.attach(t, { label: opt.label, emptySeats: setup.emptySeats, anteType: setup.anteType || 'individual', ...(opt.tournament ? { tournament: opt.tournament } : {}) });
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

  // ------------------------------------------------------------------ CRC-32 (save files; no dependency, same in Node and the browser)
  const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(text) { let c = 0xffffffff; const b = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(text) : Buffer.from(text, 'utf8'); for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8); return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0'); }

  // ------------------------------------------------------------------ the tournament session
  const STATE_FORMAT = 'eightmax-tournament-state', STATE_VERSION = 1;
  class SessionError extends Error { constructor(code, message) { super(message); this.name = 'SessionError'; this.code = code; } }

  /**
   * One table's tournament. o: { setup (simulatorSetup / setupFromOptions; carries structure and payouts), id, seed, audit (default true),
   * clock: 'simulated' (default) | 'real', now (real clock, ms), label, policy: ScriptedPolicy | null (headless autoplay), restore (internal) }
   */
  class TournamentSession {
    constructor(o) {
      const s = o.setup; req(s && s.structure, 'A tournament session needs a setup with a structure');
      this.setup = s; this.structure = s.structure; this.payouts = s.payouts || null; this.id = o.id || 1; this.seed = o.seed || 1; this.label = o.label || s.formatId + ' seed ' + this.seed;
      this.clockMode = o.clock === 'real' ? 'real' : 'simulated'; this.now = o.now || (() => Date.now()); this.withAudit = o.audit !== false;
      this.prizeAmounts = this.payouts ? TS.prizeAmounts(this.payouts) : [];
      this.t = new TournamentTable(this.id, this.seed, s.seats, { blinds: TS.stakesOf(this.structure, 0), anteType: this.structure.anteType });
      this.t.setStakes(TS.stakesOf(this.structure, 0));
      this.t.setNextStacks(s.stacks); this.t.dealer = (s.dealerSeat - 1 + s.seats) % s.seats;
      this.t.onHandComplete = () => this._handComplete();
      this.levelIndex = 0; this.handsInLevel = 0; this.levelStart = 0; this.breakUntil = null; this.breakAfterLevel = null;
      this.simMs = 0; this.playMs = 0; this.runningSince = null; this.paused = false; this.started = false; this.complete = false;
      this.startPlayers = s.stacks.filter((x) => x > 0).length; this.finishers = []; this.handLog = []; this.handStartStacks = null; this.handStartClock = null; this.lastHandEndClock = 0; this.pausedMs = 0; this.pauses = 0; this.levelChanges = 0; this.breaksTaken = 0;
      this.policy = o.policy || null;
      if (this.withAudit) this.audit = AU.attach(this.t, { label: this.label, emptySeats: s.emptySeats, anteType: this.structure.anteType, tournament: { structure: this.structure, payouts: this.payouts, finishers: () => this.finishers, prizes: () => this.prizes() } });
    }
    // ---- the clock (tournament time: runs during play and breaks, stops while paused)
    clock() { if (this.clockMode === 'simulated') return this.simMs; return this.playMs + (this.runningSince !== null ? this.now() - this.runningSince : 0); }
    /** Simulated clock only: time passes (an action, the deal, waiting for a break to end). */
    advance(ms) { req(this.clockMode === 'simulated', 'advance() is for the simulated clock'); req(Number.isFinite(ms) && ms >= 0, 'Invalid time'); if (!this.paused) this.simMs += ms; }
    _run() { if (this.clockMode === 'real' && this.runningSince === null && !this.paused && !this.complete) this.runningSince = this.now(); }
    pause() { if (this.paused || this.complete) return false; if (this.clockMode === 'real' && this.runningSince !== null) { this.playMs += this.now() - this.runningSince; this.runningSince = null; } this.paused = true; this.pauses++; this.pauseStartedAt = this.clockMode === 'real' ? this.now() : null; this.t.pause(); return true; }
    resume() { if (!this.paused) return false; this.paused = false; if (this.pauseStartedAt !== null && this.pauseStartedAt !== undefined) this.pausedMs += this.now() - this.pauseStartedAt; this.pauseStartedAt = null; this.t.resume(); this._run(); return true; }
    /** The level in force now and how long it has left. */
    level() { return { index: this.levelIndex, number: this.levelIndex + 1, ...TS.stakesOf(this.structure, this.levelIndex) }; }
    /**
     * Start the next hand when possible. Returns 'started' | 'break' (no hand during a break; breakRemainingMs tells how long) |
     * 'paused' | 'playing' (a hand is still on) | 'complete'. Level changes happen here, between hands, never during one.
     */
    nextHand() {
      if (this.complete) return 'complete'; if (this.paused) return 'paused'; if (this.t.status === 'playing') return 'playing';
      this.started = true; this._run();
      // the tournament is over when one player holds every chip: no level change, no break, no new hand (the table reports the end)
      if (this.t.hand > 0 && this.t.players.filter((p) => p.stack > 0).length < 2) { this.t.startHand(); this._finish(); return 'complete'; }
      const S = this.structure, now = this.clock(), last = S.levels.length - 1;
      if (this.breakUntil !== null) { if (now < this.breakUntil) return 'break'; this._endBreak(this.breakUntil); }
      if (S.progression === 'time') {
        const seg = TS.segmentAt(S, now);
        if (seg.kind === 'break') { this.breakUntil = seg.end; this.breakAfterLevel = seg.afterLevel; this.breakStart = seg.start; this.breaksTaken++; this._setLevel(seg.afterLevel - 1, seg.start - TS.timeSchedule(S).find((g) => g.kind === 'level' && g.index === seg.afterLevel - 1).start); return 'break'; }
        if (seg.index !== this.levelIndex) this._setLevel(seg.index, seg.start);
      } else if (S.progression === 'hands' && this.levelIndex < last && this.handsInLevel >= S.levels[this.levelIndex].hands) {
        const b = TS.breakAfter(S, this.levelIndex);
        if (b && this.breakAfterLevel !== this.levelIndex + 1) { this.breakStart = this.lastHandEndClock; this.breakUntil = this.lastHandEndClock + b.seconds * 1000; this.breakAfterLevel = this.levelIndex + 1; this.breaksTaken++; if (now < this.breakUntil) return 'break'; this._endBreak(this.breakUntil); }
        this._setLevel(this.levelIndex + 1, now);
      }
      this.handStartStacks = this.t.hand === 0 ? this.setup.stacks.slice() : this.t.players.map((p) => p.stack);
      this.handStartClock = now; this.t.clockAtHandStart = now;
      const r = this.t.startHand();
      if (r === false) { this._finish(); return 'complete'; }
      this.handsInLevel++;
      this.handLog.push({ hand: this.t.hand, level: this.levelIndex + 1, sb: this.t.blinds.sb, bb: this.t.blinds.bb, ante: this.t.blinds.ante, anteType: this.t.anteType, clock: now, players: this.handStartStacks.filter((x) => x > 0).length }); if (this.handLog.length > 5000) this.handLog.shift();
      return 'started';
    }
    get breakRemainingMs() { return this.breakUntil === null ? 0 : Math.max(0, this.breakUntil - this.clock()); }
    _endBreak(at) { this.breakUntil = null; this.breakEndedAt = at; }
    _setLevel(k, startClock) { if (k !== this.levelIndex) this.levelChanges++; this.levelIndex = k; this.levelStart = startClock; this.handsInLevel = 0; this.t.setStakes(TS.stakesOf(this.structure, k)); }
    _handComplete() {
      const t = this.t, end = t.players.map((p) => p.stack), now = this.clock(); this.lastHandEndClock = now; t.clockAtHandEnd = now;
      const start = this.handStartStacks || end, gone = end.map((x, i) => (x === 0 && start[i] > 0 ? i : -1)).filter((i) => i >= 0);
      if (gone.length) {
        const remaining = start.filter((x) => x > 0).length, places = TS.placesForHand(remaining, gone.map((i) => ({ seat: i, startStack: start[i] })), t.dealer, t.players.length);
        for (const p of places) this.finishers.push({ seat: p.seat, place: p.place, tiedWith: p.tiedWith, hand: t.hand, startStack: start[p.seat], button: t.dealer, seats: t.players.length, level: this.levelIndex + 1, clock: now });
      }
      if (end.filter((x) => x > 0).length === 1) this._winner(end.findIndex((x) => x > 0));
    }
    _winner(seat) { if (this.finishers.some((f) => f.place === 1)) return; this.finishers.push({ seat, place: 1, tiedWith: [], hand: this.t.hand, startStack: null, button: this.t.dealer, seats: this.t.players.length, level: this.levelIndex + 1, clock: this.clock() }); }
    _finish() { this.complete = true; if (this.clockMode === 'real' && this.runningSince !== null) { this.playMs += this.now() - this.runningSince; this.runningSince = null; } const w = this.t.players.findIndex((p) => p.stack > 0); if (w >= 0) this._winner(w); }
    /** Prize of every finisher (simulated units); empty without payouts. */
    prizes() { if (!this.payouts) return new Map(); return TS.prizesForFinishers(this.payouts, this.finishers); }
    /** What the display and the reports show. */
    info() {
      const S = this.structure, t = this.t, now = this.clock(), stacks = t.players.map((p) => (t.status === 'playing' ? p.stack + p.total : p.stack)), left = stacks.filter((x) => x > 0).length, total = stacks.reduce((a, b) => a + b, 0), lvl = this.level();
      let remaining = null;
      if (S.progression === 'time') { const seg = TS.timeSchedule(S).find((g) => g.kind === 'level' && g.index === this.levelIndex); remaining = seg && seg.end !== Infinity ? Math.max(0, seg.end - now) : null; }
      const handsLeft = S.progression === 'hands' && this.levelIndex < S.levels.length - 1 ? Math.max(0, S.levels[this.levelIndex].hands - this.handsInLevel) : null;
      return { formatId: this.setup.formatId, structure: S.name, speed: S.speed, progression: S.progression, anteType: S.anteType, level: lvl.number, levels: S.levels.length, sb: lvl.sb, bb: lvl.bb, ante: lvl.ante,
        levelRemainingMs: remaining, levelHandsLeft: handsLeft, onBreak: this.breakUntil !== null && now < this.breakUntil, breakRemainingMs: this.breakRemainingMs, elapsedMs: now, paused: this.paused, complete: this.complete,
        handsPlayed: t.hand, playersLeft: left, startPlayers: this.startPlayers, averageStack: left ? total / left : 0, averageBigBlinds: left ? total / left / lvl.bb : 0,
        stacksInBigBlinds: stacks.map((x) => (x > 0 ? Math.round(x / lvl.bb * 10) / 10 : 0)), eliminated: this.finishers.filter((f) => f.place > 1).length,
        prizePool: this.payouts ? this.payouts.prizePool : null, paidPlaces: this.payouts ? this.payouts.places.length : 0 };
    }
    /** The result of a finished (or running) tournament: finishing places and prizes. */
    report() {
      const prizes = this.prizes(), byPlace = this.finishers.slice().sort((a, b) => a.place - b.place || a.seat - b.seat);
      const paid = [...prizes.values()].reduce((a, b) => a + b, 0);
      return { complete: this.complete, hands: this.t.hand, winner: (this.finishers.find((f) => f.place === 1) || {}).seat ?? null, finishers: byPlace.map((f) => ({ seat: f.seat, place: f.place, tied: f.tiedWith && f.tiedWith.length ? f.tiedWith.slice() : null, hand: f.hand, level: f.level, prize: this.payouts ? prizes.get(f.seat) || 0 : null })),
        prizePool: this.payouts ? this.payouts.prizePool : null, paidOut: this.payouts ? paid : null, prizeAmounts: this.prizeAmounts.slice(), levelReached: this.levelIndex + 1, levelChanges: this.levelChanges, breaks: this.breaksTaken, pauses: this.pauses, elapsedMs: this.clock(),
        audit: this.audit ? this.audit.summary() : null };
    }

    // ---- save / load / restart
    /** The tournament state as versioned JSON text (between hands only). */
    save() {
      if (this.t.status === 'playing') throw new SessionError('save-during-hand', 'A tournament is saved between hands (a hand is being played)');
      const t = this.t;
      const body = { formatId: this.setup.formatId, seats: this.setup.seats, label: this.label, id: this.id, seed: this.seed, setup: { stacks: this.setup.stacks.slice(), dealerSeat: this.setup.dealerSeat, emptySeats: this.setup.emptySeats.slice() },
        structure: this.structure, payouts: this.payouts, clockMode: this.clockMode,
        table: { hand: t.hand, dealer: t.dealer, stacks: t.players.map((p) => p.stack), names: t.players.map((p) => p.name), rng: t.rng.state, completed: t.completed, actions: t.actions, blinds: { ...t.blinds }, anteType: t.anteType, tournamentComplete: !!t.tournamentComplete, bankroll: t.bankroll },
        session: { levelIndex: this.levelIndex, handsInLevel: this.handsInLevel, levelStart: this.levelStart, breakUntil: this.breakUntil, breakAfterLevel: this.breakAfterLevel, breakStart: this.breakStart === undefined ? null : this.breakStart, clockMs: this.clock(), lastHandEndClock: this.lastHandEndClock,
          finishers: this.finishers.map((f) => ({ ...f, tiedWith: f.tiedWith.slice() })), startPlayers: this.startPlayers, complete: this.complete, levelChanges: this.levelChanges, breaksTaken: this.breaksTaken, pauses: this.pauses, handLog: this.handLog.slice(-200) },
        policy: this.policy ? { rng: this.policy.rng.state, style: this.policy.style } : null };
      const text = JSON.stringify(body);
      return JSON.stringify({ format: STATE_FORMAT, version: STATE_VERSION, crc32: crc32(text), body: text });
    }
    /** A new session from saved text. Refuses (SessionError) corrupted, incompatible or inconsistent states. o: { audit, now, clock } */
    static load(text, o = {}) {
      const bad = (code, m) => { throw new SessionError(code, m); };
      if (typeof text !== 'string' || text.length > 20000000) bad('corrupted-state', 'A saved tournament is a JSON text of at most 20 MB');
      let env; try { env = JSON.parse(text); } catch (e) { bad('corrupted-state', 'The saved tournament is not valid JSON (' + e.message + ')'); }
      if (!env || env.format !== STATE_FORMAT) bad('unsupported-format', 'Not a saved EightMax tournament');
      if (env.version !== STATE_VERSION) bad('incompatible-version', 'Saved tournament version ' + env.version + ' cannot be loaded (this Workbench reads version ' + STATE_VERSION + ')');
      if (typeof env.body !== 'string' || typeof env.crc32 !== 'string') bad('corrupted-state', 'The saved tournament has no body or checksum');
      if (crc32(env.body) !== env.crc32) bad('corrupted-state', 'The saved tournament is corrupted (CRC-32 ' + crc32(env.body) + ' does not match ' + env.crc32 + ')');
      let b; try { b = JSON.parse(env.body); } catch (e) { bad('corrupted-state', 'The saved tournament body is not valid JSON'); }
      if (!SIMULATOR_FORMATS.includes(b.formatId)) bad('incompatible-state', 'Unknown table format ' + b.formatId);
      const seats = GF.FORMATS[b.formatId].maxSeats; if (b.seats !== seats) bad('incompatible-state', 'Seat count ' + b.seats + ' does not match ' + b.formatId);
      const sv = TS.validateStructure(b.structure); if (!sv.ok) bad('incompatible-state', 'The saved structure is not valid: ' + sv.errors[0].message);
      if (b.payouts) { const pv = TS.validatePayouts(b.payouts); if (!pv.ok) bad('incompatible-state', 'The saved payouts are not valid: ' + pv.errors[0].message); }
      const T = b.table, Sx = b.session, n = seats, chips = (a) => Array.isArray(a) && a.length === n && a.every((x) => isInt(x) && x >= 0);
      if (!T || !Sx || !chips(T.stacks) || !b.setup || !chips(b.setup.stacks)) bad('corrupted-state', 'The saved table is incomplete');
      const total = b.setup.stacks.reduce((a, c) => a + c, 0);
      if (T.stacks.reduce((a, c) => a + c, 0) !== total || T.bankroll !== total) bad('corrupted-state', 'Chips are not conserved in the saved tournament (' + T.stacks.reduce((a, c) => a + c, 0) + ' vs ' + total + ')');
      if (!isInt(T.hand) || T.hand < 0 || !isInt(T.dealer) || T.dealer < -1 || T.dealer >= n || !isInt(T.rng) || T.rng <= 0) bad('corrupted-state', 'The saved table position is invalid');
      if (!isInt(Sx.levelIndex) || Sx.levelIndex < 0 || Sx.levelIndex >= b.structure.levels.length || !Number.isFinite(Sx.clockMs) || Sx.clockMs < 0 || !isInt(Sx.handsInLevel) || Sx.handsInLevel < 0) bad('corrupted-state', 'The saved tournament clock or level is invalid');
      const stakes = TS.stakesOf(b.structure, Sx.levelIndex); if (T.hand > 0 && (T.blinds.sb !== stakes.sb || T.blinds.bb !== stakes.bb || T.blinds.ante !== stakes.ante)) bad('corrupted-state', 'The saved stakes do not belong to the saved level');
      if (!Array.isArray(Sx.finishers)) bad('corrupted-state', 'The saved finishing places are missing');
      const out = new Set(Sx.finishers.filter((f) => f.place > 1).map((f) => f.seat));
      for (const s of out) if (T.stacks[s] !== 0) bad('corrupted-state', 'Seat ' + s + ' finished but still has chips');
      const funded = T.stacks.filter((x) => x > 0).length; if (!Sx.complete && funded + out.size !== Sx.startPlayers) bad('corrupted-state', 'Players with chips (' + funded + ') and finished players (' + out.size + ') do not add up to ' + Sx.startPlayers);
      // complete -> one player holds every chip and has 1st place; one player holding every chip (saved after the deciding hand, before the
      // session noticed the end) -> 1st place is recorded; nobody has 1st place while two or more players have chips
      const first = Sx.finishers.filter((f) => f.place === 1);
      if (Sx.complete && !(funded === 1 && first.length === 1)) bad('corrupted-state', 'The saved tournament is complete but the stacks or the winner do not show it');
      if (funded === 1 && T.hand > 0 && !(first.length === 1 && T.stacks[first[0].seat] > 0)) bad('corrupted-state', 'One player holds every chip but is not recorded as the winner');
      if (funded > 1 && first.length) bad('corrupted-state', 'A winner is recorded while ' + funded + ' players still have chips');
      const setup = { ...setupFromOptions({ format: b.formatId, stacks: b.setup.stacks, dealerSeat: b.setup.dealerSeat, structure: b.structure, payouts: b.payouts || undefined }).setup };
      const s = new TournamentSession({ setup, id: b.id, seed: b.seed, label: b.label, audit: o.audit !== false, clock: o.clock || b.clockMode, now: o.now, policy: b.policy ? new ScriptedPolicy(1, b.policy.style) : null });
      if (b.policy) s.policy.rng.state = b.policy.rng;
      const t = s.t; t.players.forEach((p, i) => { p.stack = T.stacks[i]; p.name = T.names[i] || p.name; p.folded = p.stack === 0; }); t.hand = T.hand; t.dealer = T.dealer; t.rng.state = T.rng; t.completed = T.completed; t.actions = T.actions || 0; t.bankroll = T.bankroll; t.status = T.hand > 0 ? 'complete' : 'ready'; t.tournamentComplete = !!T.tournamentComplete;
      if (T.hand > 0) t.setStakes({ ...stakes, anteType: b.structure.anteType });
      s.levelIndex = Sx.levelIndex; s.handsInLevel = Sx.handsInLevel; s.levelStart = Sx.levelStart; s.breakUntil = Sx.breakUntil; s.breakAfterLevel = Sx.breakAfterLevel; s.breakStart = Sx.breakStart === null ? undefined : Sx.breakStart;
      s.simMs = s.clockMode === 'simulated' ? Sx.clockMs : 0; s.playMs = s.clockMode === 'real' ? Sx.clockMs : 0; s.lastHandEndClock = Sx.lastHandEndClock; s.finishers = Sx.finishers.map((f) => ({ ...f, tiedWith: f.tiedWith.slice() })); s.complete = !!Sx.complete;
      s.levelChanges = Sx.levelChanges || 0; s.breaksTaken = Sx.breaksTaken || 0; s.pauses = Sx.pauses || 0; s.handLog = Array.isArray(Sx.handLog) ? Sx.handLog.slice() : []; s.started = T.hand > 0; s.restoredFromHand = T.hand;
      if (s.audit) s.audit.resumeFrom({ hand: T.hand, stacks: T.stacks.slice(), dealer: T.dealer, eliminated: [...out], handsInLevel: Sx.handsInLevel, levelIndex: Sx.levelIndex, lastHandEndClock: Sx.lastHandEndClock, breakAfterLevel: Sx.breakAfterLevel, finishers: s.finishers });
      return s;
    }
    /** A new session for the same tournament from its first hand (same setup, same seed). */
    restart(o = {}) { return new TournamentSession({ setup: this.setup, id: this.id, seed: this.seed, label: this.label, audit: this.withAudit, clock: this.clockMode, now: this.now, policy: this.policy ? new ScriptedPolicy(this.policySeed || this.seed, this.policy.style) : null, ...o }); }
  }

  /** Simulated time of the headless runs (deterministic): every action and every deal take these seconds of tournament clock. */
  const SIM_TIME = Object.freeze({ actionMs: 6000, dealMs: 12000 });

  /**
   * Play one tournament to its end, headless. o: { setup (from simulatorSetup / setupFromOptions), seed, policy ('mixed' ...),
   * maxHands (default 5000), maxActions (default 200000), id }. Returns { complete, hands, actions, winner, finalStacks,
   * eliminationOrder [{seat, hand}], audit (sim-audit summary) }. The audit is attached, so every hand is checked independently.
   * 0.37.0 M5: with setup.structure (always present from simulatorSetup) the tournament is a TournamentSession on a simulated clock
   * (SIM_TIME) and the result also carries the session report (levels, breaks, finishing places, prizes). o.saveAtHand = n saves the
   * session after hand n, LOADS it into a new session and plays on from there (the save / resume path, used by the tests).
   */
  function runTournament(o) {
    const s = o.setup, pol = new ScriptedPolicy(o.seed || 1, o.policy || 'mixed'), maxHands = o.maxHands || 5000, maxActions = o.maxActions || 200000;
    let ses = new TournamentSession({ setup: s, id: o.id || 1, seed: o.seed || 1, label: s.formatId + ' seed ' + (o.seed || 1), policy: pol });
    // before: audit summaries of the sessions before a save / load (merged below)
    let actions = 0, now = 1, saved = null, loads = 0; const before = []; const order = [], out = new Set(s.emptySeats), timing = { ...SIM_TIME, ...(o.time || {}) };
    while (ses.t.hand < maxHands && actions < maxActions) {
      const t = ses.t;
      if (t.status !== 'playing') {
        if (t.status === 'complete') t.players.forEach((p, i) => { if (p.stack === 0 && !out.has(i)) { out.add(i); order.push({ seat: i, hand: t.hand }); } });
        if (o.saveAtHand && t.hand === o.saveAtHand && !saved && t.status === 'complete') { before.push(ses.audit.summary()); saved = ses.save(); ses = TournamentSession.load(saved); loads++; continue; }
        const r = ses.nextHand();
        if (r === 'complete') break;
        if (r === 'break') { ses.advance(Math.max(1, ses.breakRemainingMs)); continue; }
        req(r === 'started', 'Unexpected session state ' + r); ses.advance(timing.dealMs); continue;
      }
      const d = ses.policy.decide(t); t.execute(t.request(d.type, d.amount, now), now); actions++; now++; ses.advance(timing.actionMs);
    }
    const t = ses.t, finalStacks = t.players.map((p) => p.stack), funded = finalStacks.map((x, i) => (x > 0 ? i : -1)).filter((i) => i >= 0), rep = ses.report();
    // the audit of a resumed tournament = the audit of the hands before the save + the audit of the hands after the load
    const audit = before.concat([ses.audit.summary()]).reduce((a, b) => ({ ...b, ok: a.ok && b.ok, problems: a.problems + b.problems, firstProblems: a.firstProblems.concat(b.firstProblems).slice(0, 20),
      stats: Object.fromEntries(Object.keys({ ...a.stats, ...b.stats }).map((k) => [k, typeof b.stats[k] !== 'number' && typeof a.stats[k] !== 'number' ? b.stats[k] : k.startsWith('max') ? Math.max(a.stats[k] || 0, b.stats[k] || 0) : (a.stats[k] || 0) + (b.stats[k] || 0)])) }));
    return { formatId: s.formatId, seats: s.seats, complete: !!t.tournamentComplete || ses.complete, hands: t.hand, actions, winner: funded.length === 1 ? funded[0] : null, finalStacks, eliminationOrder: order, audit, session: rep, saved: saved !== null, loads, deadLevelRepairs: t.deadLevelRepairs };
  }

  return { SIMULATOR_FORMATS, SetupError, SessionError, simulatorSetup, setupFromOptions, structureFromConfig, payoutsFromConfig, newTable, TournamentTable, TournamentSession, ScriptedPolicy, runTournament, crc32, SIM_TIME, STATE_FORMAT, STATE_VERSION };
});
