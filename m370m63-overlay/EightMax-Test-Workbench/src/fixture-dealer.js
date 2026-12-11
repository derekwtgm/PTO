/* EightMax Test Workbench 0.35.0: the DEALER of the controlled Windows test table (desktop/bin/EightMaxTestTable.exe).
 *
 * Runs in its own process (tools/test-table-035.cjs). It owns the game - an EightMax engine table - renders each frame with the
 * controlled-renderer pixels (src/sim-display.js) plus the status strip, tells the window which buttons are enabled, and
 * applies the actions the window reports. It also keeps the ORACLE: every mouse press/release, key, button press, accepted and
 * refused action, with the engine state after each. The oracle is read by the acceptance tools only AFTER actions, to grade
 * recognition and input; the Workbench's decision path never reads it.
 * The view rotates to the seat that must act (each seat's cards are visible only in its own view), so every state change on the
 * table is caused by one input from the Workbench - exactly what action confirmation expects.
 * 0.36.2 M3: optional ACTION CLOCK (actionTimeoutMs, default 0 = off, as before): like a real client's time bank, a player who does not
 * act in time is checked (or folded when facing a bet) by the table itself. Recorded in the oracle as 'timeout-action' and counted apart
 * from the Workbench's actions; used to test recovery from an untracked hand, which on a table without a clock would never end.
 * 0.36.2 M3.2: the oracle also records every frame the WINDOW reports as shown ('shown', with the window's own frame revision) and the
 * window's own clock (wt, Environment.TickCount) on presses, releases, keys and actions, so an input that was not confirmed can be traced
 * end to end (did the window get the press? on which frame? did its button fire? did the dealer accept it? when was the next frame shown?).
 * Test control dropNextAction(n): the next n button actions the window reports are recorded ('dropped-by-test') but NOT applied - a
 * simulator that ignores a click, which is how the T5 acceptance reproduces the operator's unconfirmed Call deterministically.
 * 0.37.0 M5: a TOURNAMENT setup is played as a TournamentSession (src/sim-tournament.js) on the REAL clock (o.now): blind levels by time or by
 * hands, breaks (no hand is dealt during a break; the table shows BREAK and the time left), the tournament panel (level, blinds, ante,
 * time left, elapsed time, players left, average stack, places and prizes), pause / resume (the clock stops; no hand starts and no action
 * is applied while paused), save (versioned text, between hands; a save asked for during a hand is taken when it ends) and restart (the
 * same tournament from its first hand). o.resumeState = saved text: the table continues that tournament. The oracle records 'level-change',
 * 'break', 'paused', 'resumed', 'saved', 'restarted' and 'tournament-complete' with the session report. The fixed default structure plays
 * exactly as before.
 * 0.37.0 M6.3: the dealer keeps the newest 5,000 actions it accepted and the newest 2,000 actions its clock took (a memory bound older than
 * Milestone 5) and now COUNTS what it lets go (summary: acceptedDropped, timeoutsDropped). o.keepDropped = true (the test fixtures only)
 * keeps what it lets go as well, so summary(true) returns a window's WHOLE record, oldest first (acceptedKept, timeoutsKept say how many came
 * from the kept part). A table that plays for more than about 80 minutes accepts more than 5,000 actions: without the whole record the
 * harness's cross-check (tools/cross-check-0370m6.cjs) would set the Workbench's earliest confirmed actions against nothing. Development run
 * 47893586525 (m63-c6-1x120): 5,000 of the window's actions reached the check. o.acceptedKeep (testing only) lowers the bound, so a short
 * run lets records go as a long one does. Without these options nothing changes.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./sim-display.js'), require('./image-codec.js'), require('./status-strip.js'), require('./sim-tournament.js'), require('./sim-audit.js'), require('./sim-cash.js'), require('./frame-stamp.js'));
  else root.WorkbenchFixtureDealer = factory(root.EightMax, root.WorkbenchSimDisplay, root.WorkbenchImageCodec, root.WorkbenchStatusStrip, root.WorkbenchSimTournament, root.WorkbenchSimAudit, root.WorkbenchSimCash, root.WorkbenchFrameStamp);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (EM, SIM, IC, SS, ST, AU, SC, FS) {
  'use strict';
  const CONTROLS = Object.freeze({ fold: { x: 0.6, y: 0.93, w: 0.1, h: 0.05 }, check: { x: 0.72, y: 0.93, w: 0.1, h: 0.05 }, call: { x: 0.84, y: 0.93, w: 0.07, h: 0.05 }, raise: { x: 0.92, y: 0.93, w: 0.07, h: 0.05 }, allin: { x: 0.6, y: 0.87, w: 0.1, h: 0.05 } });
  const WAGER_FIELD = Object.freeze({ x: 0.42, y: 0.93, w: 0.15, h: 0.05 });
  const CONVENTIONS = Object.freeze(['raise-to', 'raise-by']);

  class TableDealer {
    /** o: table (1..10), seed, convention, handGapMs, maxHands, now(), send(msg) -> to the window, record(event) -> oracle sink */
    constructor(o) {
      // 0.37.0 M2: o.setup (sim-tournament.js simulatorSetup / setupFromOptions: a validated six-max or eight-max tournament) sets the seat
      // count, stacks (0 = empty seat), blinds, ante and first button. Without it the table is the unchanged eight-seat tournament.
      this.setup = o.setup || null; this.seats = this.setup ? this.setup.seats : 8; this.formatId = this.setup ? this.setup.formatId : 'tournament-8max';
      // 0.37.0 M3: a CASH setup (sim-cash.js cashSetup / cashFromOptions) runs a CashSession: seats, buy-ins, rebuys, top-ups, players joining /
      // leaving / sitting out between hands (o.cashEvents), straddle and rake; the session's own audit (cash mode) checks every hand.
      this.cash = !!(this.setup && this.setup.cash);
      if (this.cash) { this.session = new SC.CashSession({ setup: this.setup, id: o.table, seed: o.seed || o.table * 7919, audit: o.audit !== false, events: !!o.cashEvents, label: 'table ' + o.table, protectedSeats: !o.autoplay && Array.isArray(o.heroSeats) ? o.heroSeats : [] }); this.cashWaits = 0; }
      // 0.37.0 M5: tournament setups are TournamentSessions (see the header); o.tournamentSession === false keeps the plain M2 table
      this.ts = null;
      if (!this.cash && this.setup && this.setup.structure && o.tournamentSession !== false) {
        this.ts = o.resumeState ? ST.TournamentSession.load(o.resumeState, { clock: 'real', now: o.now || Date.now }) : new ST.TournamentSession({ setup: this.setup, id: o.table, seed: o.seed || o.table * 7919, clock: 'real', now: o.now || Date.now, label: 'table ' + o.table });
        this.ts.label = 'table ' + o.table; this.resumedFromHand = o.resumeState ? this.ts.t.hand : null;
      }
      this.id = o.table; this.t = this.cash ? this.session.t : this.ts ? this.ts.t : this.setup ? ST.newTable(o.table, o.seed || o.table * 7919, this.setup, { persistentStacks: o.tournament !== false }) : new EM.Table(o.table, o.seed || o.table * 7919, 8, {persistentStacks:o.tournament!==false,blinds:o.blinds}); this.convention = o.convention || 'raise-to'; if (!CONVENTIONS.includes(this.convention)) throw new Error('Unknown wager convention');
      this.gap = o.handGapMs === undefined ? 600 : o.handGapMs; this.turnDelay = o.turnDelayMs || 0; this.holdUntil = 0; this.holdTimer = null; this.actionTimeout = o.actionTimeoutMs || 0; this.actionTimeoutUntilHand = o.actionTimeoutUntilHand === undefined ? Infinity : o.actionTimeoutUntilHand; this.actTimer = null; this.maxHands = o.maxHands || Infinity; this.now = o.now || Date.now; this.send = o.send; this.record = o.record || (() => {});
      this.rev = 0; this.view = 0; this.w = 0; this.h = 0; this.timer = null; this.closed = false; this.hands = 0;
      this.counts = { mouseDown: 0, mouseUp: 0, downOutsideControls: 0, downOnDisabled: 0, doubleClicks: 0, rightClicks: 0, keys: 0, actions: 0, accepted: 0, staleClicks: 0, illegal: 0, wagerRejected: 0, byType: {}, timeoutActions: 0, releasesWithoutAction: 0 };
      this.accepted = []; if(o.stacks&&!this.ts)this.t.setNextStacks(o.stacks);
      // 0.37.0 M6.3: what the dealer lets go of its bounded lists is counted, and kept only when its owner asks (see the header)
      this.keepLimit = { accepted: Number.isInteger(o.acceptedKeep) && o.acceptedKeep > 0 ? o.acceptedKeep : 5000, timeouts: 2000 };
      this.dropped = { accepted: 0, timeouts: 0 }; this.kept = o.keepDropped ? { accepted: [], timeouts: [] } : null;
      // 0.37.0 M2: the independent audit (sim-audit.js) watches every hand (observer only: the game is unchanged); problems go to the oracle
      this.audit = this.cash || this.ts ? (this.t.audit || null) : o.audit === false ? null : AU.attach(this.t, { label: 'table ' + o.table, emptySeats: this.setup ? this.setup.emptySeats : [] }); this.auditSeen = 0; this.counts.auditProblems = 0;
      this.positionLabels = o.positionLabels !== false;   // 0.37.0 M2: BTN / SB / BB ... beside the seats (for the person watching; never read)
      // 0.37.0 M2: autoplay = every seat is played by the dealer's SCRIPTED test policy (sim-tournament.js ScriptedPolicy) after botThinkMs;
      // the window shows the table and no action controls. Used to watch and to validate complete tournaments without any input.
      this.autoplay = !!o.autoplay; this.autoPolicy = this.autoplay ? new ST.ScriptedPolicy(o.seed || o.table * 7919, o.autoplayStyle || 'mixed') : null;
      this.counts.droppedByTest = 0; this.dropNext = 0; this.lastShown = null;   // 0.36.2 M3.2
      // 0.36.2 M4.0 test fixture: heroSeats = the seats played through the window; every other seat is played by the dealer itself after
      // botThinkMs (a deterministic scripted policy, seeded per table) - the realistic one-player-per-table workload for capacity tests.
      // Without heroSeats every seat is played through the window (the Milestone 3 stress workload, unchanged).
      this.heroSeats = Array.isArray(o.heroSeats) && o.heroSeats.length ? o.heroSeats.map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x < this.seats) : null;
      this.botThinkMs = Number.isFinite(o.botThinkMs) && o.botThinkMs >= 50 ? o.botThinkMs : 800; this.botTimer = null; this.botRng = new EM.RNG(((o.seed || o.table * 7919) * 2654435761) >>> 0 || 1); this.counts.botActions = 0;
      // 0.37.0 M6.3: the FRAME STAMP (frame-stamp.js) at the top of every frame - the revision again, and the action journal: the window
      // actions accepted and refused so far and the last accepted one. A refused window action now shows a new frame (the journal moved),
      // except a press dropped by the test control (dropNextAction), which still shows nothing. o.frameStamp === false: no stamp (as 6.2).
      this.stamp = o.frameStamp !== false; this.counts.windowRefused = 0;
    }
    /** 0.37.0 M6.3: the journal the frame stamp shows (last ACCEPTED window action; counts of accepted and refused window actions). */
    journal() { const a = this.accepted[this.accepted.length - 1]; return { count: this.counts.accepted, refused: this.counts.windowRefused, hand: a ? a.hand : 0, seat: a ? a.seat : 0, control: a ? a.control : 'none', amount: a ? a.amount : 0 }; }
    /** 0.37.0 M6.3: a refused window action is counted in the journal and shown (new revision) - the window then sees the refusal. */
    refused(ev) { this.counts.windowRefused++; if (!this.stamp) return; this.rev++; ev.journalRev = this.rev; this.push(); }
    get playing() { return this.t.status === 'playing'; }
    get holding() { return this.turnDelay > 0 && this.now() < this.holdUntil; }
    /** 0.36.2 M4.0: is this seat played through the window? (every seat without heroSeats) */
    isHero(seat) { return !this.autoplay && (!this.heroSeats || this.heroSeats.includes(seat)); }
    get paused() { return !!(this.ts && this.ts.paused); }
    legal() {
      const l = this.playing && !this.paused && !this.holding && this.isHero(this.t.actor) ? this.t.legal() : null; if (!l) return { fold: false, check: false, call: false, raise: false, allin: false };
      return { fold: l.toCall > 0, check: l.canCheck, call: l.toCall > 0, raise: l.canRaise, allin: l.canRaise || l.toCall > 0 };
    }
    /** The image the window shows (RGBA), at the window's current client size. 0.37.0 M6.3: o.reuse - draw into this table's own image
     *  buffers (push(): the frame is encoded and sent at once, so nothing keeps it); without it every call returns a new image, as before. */
    frame(o = {}) {
      // While the other players "think" (turn delay) the table shows no action controls and the view stays put.
      if (this.heroSeats) { const dealtHero = this.heroSeats.find((i) => this.t.players[i] && this.t.players[i].cards && this.t.players[i].cards.length === 2); this.view = dealtHero !== undefined ? dealtHero : this.heroSeats[0]; }   // 0.36.2 M4.0
      else if (this.playing && this.t.actor >= 0 && !this.holding) this.view = this.t.actor;
      // 0.36.2 M3: the window always shows the table from a seat DEALT IN to the current hand. A hand in which nobody has to act (every
      // remaining player all-in from the blinds and antes) kept the previous view - possibly a seat eliminated in the hand before, which
      // holds no cards, so no frame of that hand could be read and the end of the tournament was never seen (found when the Linux
      // self-check dealt the Windows run's hands at 800 px). The next dealt-in seat clockwise is shown instead.
      const dealt = (i) => !!(this.t.players[i] && this.t.players[i].cards && this.t.players[i].cards.length === 2), n = this.t.players.length;
      if (this.t.hand > 0 && !dealt(this.view)) for (let k = 1; k < n; k++) { const i = (this.view + k) % n; if (dealt(i)) { this.view = i; break; } }
      // 0.36.2 M4.0: with heroSeats the window shows action controls only to a seat played THROUGH THE WINDOW. When every hero seat is
      // out of the hand (eliminated), the rule above shows a seat the dealer plays itself; its turn must not look actionable (its buttons
      // are disabled - legal() - so a click there pressed a disabled control: Windows CI run 45432528536, one hero per table, 8 s clock)
      const img = SIM.renderTable(this.t, this.w, { into: o.reuse ? this._renderBuf : null, v2: true, heroSeat: this.view, hideControls: this.holding || this.t.actor !== this.view || !this.isHero(this.view), positions: this.positionLabels && this.audit ? this.positionsShown() : undefined, cashInfo: this.cash ? SIM.cashPanelText(this.session) : this.ts ? SIM.tournamentPanelText(this.ts.info(), this.ts.report()) : undefined });
      if (o.reuse) this._renderBuf = img;
      if (img.height !== this.h) { /* the window keeps 1.6:1; a 1 px rounding difference is padded/cropped */ const pb = o.reuse && this._padBuf && this._padBuf.width === this.w && this._padBuf.height === this.h ? this._padBuf : null; const out = pb || { width: this.w, height: this.h, data: new Uint8ClampedArray(this.w * this.h * 4) }; if (o.reuse) this._padBuf = out; for (let y = 0; y < this.h; y++) { const sy = Math.min(img.height - 1, y); out.data.set(img.data.subarray(sy * this.w * 4, (sy + 1) * this.w * 4), y * this.w * 4); } SS.draw(out, { table: this.id, viewSeat: this.view, playing: this.playing, revision: this.rev }); if (this.stamp) FS.draw(out, { revision: this.rev, journal: this.journal() }); return out; }
      SS.draw(img, { table: this.id, viewSeat: this.view, playing: this.playing, revision: this.rev }); if (this.stamp) FS.draw(img, { revision: this.rev, journal: this.journal() }); return img;
    }
    /** Position labels for the display; 0.37.0 M3 cash: a seat not dealt in reads OUT (seated, sitting out or out of chips) or EMPTY. */
    positionsShown() { const p = this.audit.positions(); if (!this.cash || !p) return p; return p.map((x, i) => x || (this.t.seatState[i] === 'empty' ? 'EMPTY' : 'OUT')); }
    /** 0.37.0 M2: new audit problems are written to the oracle (and counted) as soon as they appear. */
    auditCheck() {
      if (!this.audit || this.audit.problemCount === this.auditSeen) return;
      const fresh = this.audit.problems.slice(Math.min(this.auditSeen, this.audit.problems.length)); this.counts.auditProblems = this.audit.problemCount; this.auditSeen = this.audit.problemCount;
      for (const p of fresh) this.record({ kind: 'audit-problem', ...p });
    }
    push(extra = {}) {
      this.auditCheck();
      if (this.closed || !this.w) return; const img = this.frame({ reuse: true }), png = IC.encodePng(img, this._pngScratch || (this._pngScratch = {}));   // 0.37.0 M6.3: buffers reused per table
      this.send({ type: 'frame', rev: this.rev, w: img.width, h: img.height, png: Buffer.from(png).toString('base64'), legal: this.legal(), title: ' · hand ' + this.t.hand, ...extra });
    }
    snapshot() { const t = this.t; return { dealer:t.dealer, sb:t.sb, bb:t.bb, tournamentComplete:t.tournamentComplete, eliminated:t.players.map((p,i)=>p.stack===0&&t.status==='complete'?i:null).filter(i=>i!==null), awards:t.awards, bankroll:t.bankroll, hand: t.hand, status: t.status, street: t.street, actor: t.actor, revision: t.revision, currentBet: t.currentBet, pot: t.pot(), stacks: t.players.map((p) => p.stack), bets: t.players.map((p) => p.bet), folded: t.players.map((p) => p.folded), seats: this.seats, format: this.formatId, positions: this.audit ? this.audit.positions() : null, ...(this.ts ? { tournament: this.tourState() } : {}), ...(this.cash ? { cash: this.cashState() } : {}) }; }
    /** 0.37.0 M3: the cash-game part of the oracle state (seats, straddle, rake, session accounting). */
    cashState() { const t = this.t, r = this.session.report(); return { seatState: t.seatState.slice(), participants: t.participants.slice(), straddleSeat: t.straddleSeat, rakeTotal: t.rakeTotal, lastRake: t.lastRake ? { total: t.lastRake.total, perPot: t.lastRake.perPot, reason: t.lastRake.reason } : null, totals: r.totals, reconciled: r.reconciled, counts: r.counts, profit: r.seats.map((x) => x.profit) }; }
    /** 0.37.0 M5: the tournament part of the oracle state (level, clock, players, places). */
    tourState() { const i = this.ts.info(); return { level: i.level, sb: i.sb, bb: i.bb, ante: i.ante, anteType: i.anteType, progression: i.progression, elapsedMs: Math.round(i.elapsedMs), levelRemainingMs: i.levelRemainingMs === null ? null : Math.round(i.levelRemainingMs), levelHandsLeft: i.levelHandsLeft, onBreak: i.onBreak, breakRemainingMs: Math.round(i.breakRemainingMs), paused: i.paused, complete: i.complete, playersLeft: i.playersLeft, averageStack: Math.round(i.averageStack), places: this.ts.finishers.map((f) => ({ seat: f.seat, place: f.place, tied: f.tiedWith && f.tiedWith.length ? f.tiedWith : null })) }; }
    /** 0.37.0 M5: the next hand of a tournament session (levels and breaks between hands). */
    startTour() {
      if (this.t.status === 'playing') return false;
      const before = this.ts.levelIndex; let r; try { r = this.ts.nextHand(); } catch (e) { this.record({ kind: 'session-error', error: e.message }); return false; }
      this.auditCheck();
      if (r === 'complete') { if (!this.completeRecorded) { this.completeRecorded = true; this.record({ kind: 'tournament-complete', state: this.snapshot(), report: this.ts.report(), audit: this.audit ? this.audit.summary() : null }); } return false; }
      if (r === 'paused') return false;
      if (r === 'break') {
        const left = this.ts.breakRemainingMs; if (this.breakNoted !== this.ts.breakUntil) { this.breakNoted = this.ts.breakUntil; this.rev++; this.record({ kind: 'break', afterLevel: this.ts.breakAfterLevel, remainingMs: Math.round(left), state: this.snapshot() }); }
        clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.closed) return; this.rev++; this.start(); this.push(); }, Math.max(50, Math.min(1000, left))); return false;
      }
      if (this.ts.levelIndex !== before) this.record({ kind: 'level-change', from: before + 1, to: this.ts.levelIndex + 1, hand: this.t.hand, stakes: { ...this.t.blinds, anteType: this.t.anteType } });
      this.hands++; this.rev++; this.record({ kind: 'hand-start', rev: this.rev, state: this.snapshot() }); this.scheduleNextHand(); this.armClock(); this.armBot();
      return true;
    }
    /** 0.37.0 M5 tournament controls (stdin of tools/test-table-035.cjs). Each returns { ok, ... } and is recorded in the oracle. */
    pauseTournament() { if (!this.ts) return { ok: false, error: 'not a tournament session' }; const ok = this.ts.pause(); if (ok) { clearTimeout(this.botTimer); clearTimeout(this.actTimer); clearTimeout(this.timer); this.botTimer = this.actTimer = this.timer = null; this.rev++; this.record({ kind: 'paused', hand: this.t.hand, state: this.snapshot() }); this.push(); } return { ok, paused: this.ts.paused }; }
    resumeTournament() {
      if (!this.ts) return { ok: false, error: 'not a tournament session' }; const ok = this.ts.resume();
      if (ok) { this.rev++; this.record({ kind: 'resumed', hand: this.t.hand, state: this.snapshot() }); if (this.t.status === 'playing') { this.armClock(); this.armBot(); } else { clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.closed) return; this.start(); this.push(); }, this.gap); } this.push(); }
      return { ok, paused: this.ts.paused };
    }
    /** Saved tournament text now (between hands), or { deferred: true } when a hand is being played (taken at the end of the hand). */
    saveTournament(cb) {
      if (!this.ts) return { ok: false, error: 'not a tournament session' };
      if (this.t.status === 'playing') { this.pendingSave = cb || null; this.record({ kind: 'save-deferred', hand: this.t.hand }); return { ok: true, deferred: true, hand: this.t.hand }; }
      const text = this.ts.save(); this.record({ kind: 'saved', hand: this.t.hand, bytes: text.length, state: this.snapshot() }); if (cb) cb(text); return { ok: true, deferred: false, hand: this.t.hand, text };
    }
    restartTournament() {
      if (!this.ts) return { ok: false, error: 'not a tournament session' };
      clearTimeout(this.timer); clearTimeout(this.botTimer); clearTimeout(this.actTimer); clearTimeout(this.holdTimer); this.timer = this.botTimer = this.actTimer = this.holdTimer = null;
      const fromHand = this.t.hand; this.ts = this.ts.restart(); this.ts.label = 'table ' + this.id; this.t = this.ts.t; this.audit = this.t.audit; this.auditSeen = 0; this.completeRecorded = false; this.breakNoted = null; this.pendingSave = null;
      if (this.autoplay) this.autoPolicy = new ST.ScriptedPolicy(this.ts.seed, this.autoPolicy.style);
      this.rev++; this.record({ kind: 'restarted', fromHand, state: this.snapshot() }); if (this.w) { this.start(); this.push(); } return { ok: true, fromHand };
    }
    start() { if (this.cash) return this.startCash(); if (this.ts) return this.startTour(); if (this.t.status !== 'playing') { if(this.t.startHand()===false){this.auditCheck();this.record({kind:'tournament-complete',state:this.snapshot(),audit:this.audit?this.audit.summary():null});return false;} this.auditCheck(); this.hands++; this.rev++; this.record({ kind: 'hand-start', rev: this.rev, state: this.snapshot() }); this.scheduleNextHand(); this.armClock(); this.armBot(); } }
    /** 0.37.0 M3: the next cash hand (between-hands seat changes first). With fewer than two players able to play, the table waits: free
     *  seats get a new player at the maximum buy-in and funded players sitting out come back; after three waits the session ends. */
    startCash() {
      if (this.t.status === 'playing' || this.session.stopped) return false;
      let ok = false; const J = this.session.journal, last = J[J.length - 1]; try { ok = this.session.nextHand(); } catch (e) { this.record({ kind: 'session-error', error: e.message }); this.session.stop('error'); return false; }
      const evs = J.slice(last ? J.lastIndexOf(last) + 1 : 0); if (evs.length) this.record({ kind: 'cash-events', events: evs });   // joins, leaves, rebuys, top-ups, sitting out / in
      this.auditCheck();
      if (!ok) {
        if (++this.cashWaits > 3) { this.session.stop('insufficient-players'); this.record({ kind: 'session-complete', reason: 'insufficient-players', state: this.snapshot(), report: this.session.report(), audit: this.audit ? this.audit.summary() : null }); return false; }
        const t = this.t; t.seatState.forEach((x, i) => { if (x === 'empty' && this.session.queue.length < 2) this.session.request({ kind: 'join', seat: i, chips: this.setup.buyIn.max }); else if (x === 'sitting-out' && t.players[i].stack > 0) this.session.request({ kind: 'sit-in', seat: i }); });
        this.record({ kind: 'session-waiting', wait: this.cashWaits, state: this.snapshot() }); clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.closed) return; this.start(); this.push(); }, this.gap); return false;
      }
      this.cashWaits = 0; this.hands++; this.rev++; this.record({ kind: 'hand-start', rev: this.rev, state: this.snapshot(), between: this.session.journal.filter((e) => e.hand === this.t.hand - 1).slice(-20) }); this.scheduleNextHand(); this.armClock(); this.armBot(); return true;
    }
    /** 0.36.2 M4.0: a seat the dealer plays acts after botThinkMs (only if nothing changed in between). */
    armBot() {
      clearTimeout(this.botTimer); this.botTimer = null; const t = this.t; if ((!this.heroSeats && !this.autoplay) || this.closed || t.status !== 'playing' || !(t.actor >= 0) || this.isHero(t.actor)) return;
      const hand = t.hand, revision = t.revision, actor = t.actor; this.botTimer = setTimeout(() => this.botAct(hand, revision, actor), this.botThinkMs);
    }
    botAct(hand, revision, actor) {
      const t = this.t; this.botTimer = null; if (this.paused) return; if (this.closed || t.status !== 'playing' || t.hand !== hand || t.revision !== revision || t.actor !== actor) return;
      const lg = t.legal(); if (!lg) return; let type = 'fold', amount = 0;
      if (this.autoplay) { const d = this.autoPolicy.decide(t); type = d.type; amount = d.amount; }   // 0.37.0 M2 autoplay: the scripted test policy
      else { const x = this.botRng.next();   // 0.36.2 M4.0 hero-seat bots: unchanged
      if (lg.canCheck) { type = x < 0.85 || !lg.canRaise ? 'check' : 'raise'; } else { type = x < 0.6 ? 'call' : x < 0.95 || !lg.canRaise ? 'fold' : 'raise'; }
      if (type === 'raise') amount = Math.min(lg.maxRaiseTo, lg.minRaiseTo); }
      try { t.execute(t.request(type, amount, this.now()), this.now()); } catch (e) { this.record({ kind: 'bot-action', hand, seat: actor, type, result: 'engine-refused', reason: e.message }); return; }
      this.counts.botActions++; this.rev++; this.record({ kind: 'bot-action', hand, seat: actor, type, amount: type === 'call' ? lg.callAmount : amount, result: 'applied', rev: this.rev, after: this.snapshot() });
      this.push(); this.scheduleNextHand(); this.armClock(); this.armBot();
    }
    /** 0.36.2 M3 action clock: (re)start the timer of the player to act; it only fires if nobody acted in between. */
    armClock() {
      clearTimeout(this.actTimer); this.actTimer = null; if (!this.actionTimeout || this.closed || this.t.status !== 'playing' || this.t.actor < 0 || this.t.hand > this.actionTimeoutUntilHand) return;
      const hand = this.t.hand, revision = this.t.revision, actor = this.t.actor;
      this.actTimer = setTimeout(() => this.clockExpired(hand, revision, actor), this.actionTimeout + (this.holding ? this.turnDelay : 0));
    }
    clockExpired(hand, revision, actor) {
      const t = this.t; this.actTimer = null;
      if (this.paused || this.closed || t.status !== 'playing' || t.hand !== hand || t.revision !== revision || t.actor !== actor) return;
      const lg = t.legal(); if (!lg) return; const type = lg.canCheck ? 'check' : 'fold', street = t.street;
      try { t.execute(t.request(type, 0, this.now()), this.now()); } catch (e) { this.record({ kind: 'timeout-action', hand, seat: actor, type, result: 'engine-refused', reason: e.message }); return; }
      this.counts.timeoutActions++; (this.timeouts || (this.timeouts = [])).push({ hand, seat: actor, street, type, rev: this.rev + 1 }); if (this.timeouts.length > this.keepLimit.timeouts) this.letGo('timeouts', this.timeouts.shift()); this.rev++; this.record({ kind: 'timeout-action', hand, seat: actor, type, result: 'applied', rev: this.rev, after: this.snapshot() });   // 0.36.2 M4.0: timeouts also listed (street-aware cross-check)
      this.push(); this.scheduleNextHand(); this.armClock(); this.armBot();
    }
    /** Messages from the window. */
    onWindow(m) {
      // 0.37.0 M6.1: the window's trace events (activation, mouse activation, capture lost, the button's own press / release, non-client
      // presses, a stalled window thread) are recorded with the window's QPC time and nothing else: they are never a press, a release or
      // an action, and they do not end the wait for the action that follows a release (the lost-click count is unchanged by them)
      if (m.type === 'trace') { this.counts.traces = (this.counts.traces || 0) + 1; this.record({ kind: 'trace', what: m.what, control: m.control, info: m.info, fg: m.fg, us: m.us, wt: m.t === undefined ? null : m.t }); return; }
      // 0.36.2 M4.0: a release on an ENABLED button is followed at once by that button's 'action' when the button clicked (the window sends
      // 'mouse-up' before dispatching the release and 'action' from the click it raises, on the same thread). Anything else next means the
      // press and release reached the window but no click happened (a lost click) - counted and recorded, never treated as an action.
      if (this.pendingUp) { const p = this.pendingUp; this.pendingUp = null; if (!(m.type === 'action' && m.control === p.control)) { this.counts.releasesWithoutAction++; this.record({ kind: 'release-without-action', control: p.control, x: p.x, y: p.y, rev: p.rev, wt: p.wt, next: m.type, dealerRev: this.rev }); } }
      switch (m.type) {
        case 'ready': this.w = m.client.w; this.h = m.client.h; this.record({ kind: 'ready', hwnd: m.hwnd, client: m.client, dpi: m.dpi }); this.start(); this.push(); return;
        case 'resize': if (m.w !== this.w || m.h !== this.h) { this.w = m.w; this.h = m.h; this.rev++; this.record({ kind: 'resize', w: m.w, h: m.h, rev: this.rev }); this.push(); } return;
        case 'moved': this.record({ kind: 'moved', x: m.x, y: m.y }); return;
        case 'minimized': this.record({ kind: 'minimized' }); return;
        case 'shown': this.lastShown = { rev: m.rev, wt: m.t === undefined ? null : m.t }; this.record({ kind: 'shown', rev: m.rev, wt: m.t === undefined ? null : m.t, dealerRev: this.rev }); return;   // 0.36.2 M3.2
        case 'closed': case 'closed-by-user': this.closed = true; clearTimeout(this.timer); clearTimeout(this.holdTimer); clearTimeout(this.actTimer); clearTimeout(this.botTimer); this.record({ kind: m.type }); return;
        case 'key': this.counts.keys++; this.record({ kind: 'key', vk: m.vk, control: m.control, wt: m.t === undefined ? null : m.t }); return;
        case 'mouse-down': case 'mouse-up': case 'double-click': case 'right-down': {
          const down = m.type === 'mouse-down'; if (down) this.counts.mouseDown++; else if (m.type === 'mouse-up') this.counts.mouseUp++; else if (m.type === 'double-click') this.counts.doubleClicks++; else this.counts.rightClicks++;
          const onControl = m.control in CONTROLS || m.control === 'wager'; if (down && !onControl) this.counts.downOutsideControls++; if (down && onControl && m.enabled === false) this.counts.downOnDisabled++;
          if (m.type === 'mouse-up' && m.control in CONTROLS && m.enabled !== false && this.lastPress === 'mouse-down') this.pendingUp = { control: m.control, x: m.x, y: m.y, rev: m.rev, wt: m.t === undefined ? null : m.t };   // 0.36.2 M4.0
          this.lastPress = m.type === 'mouse-up' ? null : m.type;   // only the FIRST release after a press can raise a click (an emergency stop's release-all repeats the release: Windows CI run 45432528536)
          this.record({ kind: m.type, x: m.x, y: m.y, control: m.control, enabled: m.enabled, rev: m.rev, wt: m.t === undefined ? null : m.t, ...(m.us !== undefined ? { us: m.us } : {}), dealerRev: this.rev }); return;
        }
        case 'action': return this.onAction(m);
      }
    }
    onAction(m) {
      this.counts.actions++; const t = this.t, ev = { kind: 'action', control: m.control, wager: m.wager, rev: m.rev, wt: m.t === undefined ? null : m.t, ...(m.us !== undefined ? { us: m.us } : {}), dealerRev: this.rev, state: this.snapshot() };
      // 0.36.2 M3.2 test control: received, recorded, NOT applied (the table shows no change, exactly like a simulator that ignored the click)
      if (this.dropNext > 0) { this.dropNext--; this.counts.droppedByTest++; ev.result = 'dropped-by-test'; this.record(ev); return; }
      if (m.rev !== this.rev) { this.counts.staleClicks++; ev.result = 'stale-click'; this.record(ev); this.refused(ev); return; }   // pressed on an old frame: a duplicate or late click, ignored
      if (this.paused) { this.counts.illegal++; ev.result = 'paused'; this.record(ev); this.refused(ev); return; }   // 0.37.0 M5: nothing is applied while paused
      const l = this.legal(); if (!this.playing || !l[m.control]) { this.counts.illegal++; ev.result = 'not-available'; this.record(ev); this.refused(ev); return; }
      const lg = t.legal(); let type = m.control, amount = 0;
      if (m.control === 'raise') {
        const text = String(m.wager || '').trim();
        if (!/^\d{1,9}$/.test(text)) { this.counts.wagerRejected++; ev.result = 'wager-rejected'; ev.reason = 'not a whole number of chips'; this.counts.windowRefused++; if (this.stamp) this.rev++; this.record(ev); this.push({ status: 'Invalid wager' }); return; }
        const n = Number(text); amount = this.convention === 'raise-by' ? t.currentBet + n : n;
        if (!(amount > t.currentBet && amount <= lg.maxRaiseTo && (amount >= lg.minRaiseTo || amount === lg.maxRaiseTo))) { this.counts.wagerRejected++; ev.result = 'wager-rejected'; ev.reason = 'outside ' + lg.minRaiseTo + '..' + lg.maxRaiseTo; ev.amount = amount; this.counts.windowRefused++; if (this.stamp) this.rev++; this.record(ev); this.push({ status: 'Wager outside limits' }); return; }
      } else if (m.control === 'allin') { if (lg.canRaise) { type = 'raise'; amount = lg.maxRaiseTo; } else { type = 'call'; } }
      const actor = t.actor, street = t.street;   // 0.36.2 M4.0: the street the action was taken on (recorded with it)
      try { t.execute(t.request(type, amount, this.now()), this.now()); } catch (e) { this.counts.illegal++; ev.result = 'engine-refused'; ev.reason = e.message; this.record(ev); this.refused(ev); return; }
      this.counts.accepted++; this.counts.byType[m.control] = (this.counts.byType[m.control] || 0) + 1; this.rev++;
      const rec = { hand: t.hand, seat: actor, street, control: m.control, type, amount: type === 'call' ? lg.callAmount : amount, rev: this.rev }; this.accepted.push(rec); if (this.accepted.length > this.keepLimit.accepted) this.letGo('accepted', this.accepted.shift());
      ev.result = 'accepted'; ev.applied = rec; ev.after = this.snapshot(); this.record(ev);
      if (this.turnDelay > 0 && t.status === 'playing') { this.holdUntil = this.now() + this.turnDelay; clearTimeout(this.holdTimer); this.holdTimer = setTimeout(() => { if (this.closed) return; this.rev++; this.push(); }, this.turnDelay + 5); }
      this.push({ clearWager: m.control === 'raise' });
      this.scheduleNextHand(); this.armClock(); this.armBot();
    }
    scheduleNextHand() {
      if(this.t.status!=='complete'||this.t.tournamentComplete)return;
      if(this.lastCompleteRecorded===this.t.hand&&this.ts)return; this.lastCompleteRecorded=this.t.hand;
      this.record({kind:'hand-complete',hand:this.t.hand,state:this.snapshot()});
      if(this.ts){this.auditCheck(); if(this.pendingSave){const cb=this.pendingSave;this.pendingSave=null;const text=this.ts.save();this.record({kind:'saved',hand:this.t.hand,bytes:text.length,deferred:true,state:this.snapshot()});cb(text);}
        if(this.paused)return;}
      if(this.cash&&this.hands>=this.maxHands&&!this.session.stopped){this.session.stop('hands-reached');this.record({kind:'session-complete',reason:'hands-reached',state:this.snapshot(),report:this.session.report(),audit:this.audit?this.audit.summary():null});}
      if(this.hands<this.maxHands){clearTimeout(this.timer);this.timer=setTimeout(()=>{if(this.closed)return;this.start();this.push();},this.gap);}
    }
    summary(full) { return { ...(this.ts ? { tournamentReport: this.ts.report(), tournamentInfo: this.ts.info(), resumedFromHand: this.resumedFromHand } : {}), table: this.id, hands: this.hands, rev: this.rev, convention: this.convention, tournament:this.t.persistentStacks, actionTimeoutMs: this.actionTimeout, state:this.snapshot(), counts: JSON.parse(JSON.stringify(this.counts)), accepted: full ? this.wholeList('accepted', this.accepted) : this.accepted.slice(-200), timeouts: full ? this.wholeList('timeouts', this.timeouts || []) : (this.timeouts || []).slice(-200), acceptedDropped: this.dropped.accepted, timeoutsDropped: this.dropped.timeouts, ...(this.kept ? { acceptedKept: this.kept.accepted.length, timeoutsKept: this.kept.timeouts.length } : {}), lastShown: this.lastShown, dropPending: this.dropNext, format: this.formatId, seats: this.seats, autoplay: this.autoplay, setup: this.setup, audit: this.audit ? this.audit.summary() : null, ...(this.cash ? { session: { report: this.session.report(), endReason: this.session.endReason, journal: this.session.journal.slice(full ? 0 : -200) } } : {}) }; }
    /** 0.37.0 M6.3: one record the dealer lets go of a bounded list ('accepted' or 'timeouts'): counted, and kept when the owner asked. */
    letGo(list, rec) { this.dropped[list]++; if (this.kept) this.kept[list].push(rec); }
    /** 0.37.0 M6.3: a list as summary(true) returns it: the kept records (oldest first), then the dealer's own. */
    wholeList(list, own) { const k = this.kept ? this.kept[list] : null; return k && k.length ? k.concat(own) : own.slice(); }
    /** 0.36.2 M3.2 test control: the next n button actions are recorded but not applied. */
    dropNextAction(n = 1) { this.dropNext = Math.max(0, Math.min(10, Number(n) || 0)); this.record({ kind: 'test-control', control: 'drop-next-action', count: this.dropNext }); return { ok: true, pending: this.dropNext }; }
    /** 0.36.2 M3: stop every timer of this dealer (test harnesses call it when they finish, so no timer outlives the run). */
    dispose() { this.closed = true; clearTimeout(this.timer); clearTimeout(this.holdTimer); clearTimeout(this.actTimer); clearTimeout(this.botTimer); this.timer = this.holdTimer = this.actTimer = this.botTimer = null; }
    /** 0.37.0 M6.3 (PC run L, 10 December 2026: the simulator fixture's working set rose by about 3 MB with every new table window and fell only
     *  at the next full garbage collection, 3.9 MB/min over the second half of a 10-minute one-table tournament run): a dealer that REPLACES a
     *  closed one (tools/test-table-035.cjs reopen) takes over the closed dealer's frame buffers - render, padding and PNG scratch, about 3.2 MB at
     *  800 px - instead of allocating new ones. Only a CLOSED dealer gives them up, and it keeps no reference to them, so two dealers never share a
     *  buffer; a buffer this dealer already has is kept. Every buffer is still checked against the frame size before it is drawn into
     *  (src/sim-display.js makeImage, src/image-codec.js encodePng), so a buffer of another size is replaced, not drawn into. Returns the bytes taken over. */
    adoptFrameBuffers(prev) {
      if (!prev || prev === this || !prev.closed) return 0;
      let bytes = 0;
      for (const k of ['_renderBuf', '_padBuf', '_pngScratch']) {
        const b = prev[k]; prev[k] = null; const data = b ? (k === '_pngScratch' ? b.raw : b.data) : null;
        if (!data || this[k]) continue;
        this[k] = b; bytes += data.byteLength;
      }
      return bytes;
    }
  }
  return { CONTROLS, WAGER_FIELD, CONVENTIONS, TableDealer };
});
