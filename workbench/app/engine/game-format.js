/* EightMax Test Workbench 0.37.0 Milestone 1: the game-format configuration model - the single authoritative source of game rules.
 *
 * A game-format configuration says WHAT game is played at a table: the format identifier, the table capacity (maximum seats), which seats
 * are occupied, the dealer seat, the blinds, the ante, the stacks, the betting structure, the chip denomination, the classification
 * (tournament or cash game) and the optional features (rake, straddle, tournament payouts). Everything else in the 0.37.0 architecture
 * (seat-model.js, position-map.js, game-state.js, engine-adapter.js) reads its rules from here instead of assuming eight seats.
 *
 * Milestone 1 scope (stated in the code so nothing can claim more):
 *   - Four registered formats: tournament-6max, tournament-8max, cash-6max, cash-8max. Any other identifier is rejected.
 *   - The EIGHT-MAX TOURNAMENT is the operational baseline: it is what the bundled simulator plays (engine.js, hand-ledger.js). The other
 *     three are CONFIGURATIONS that validate, save, load and drive the position / state model with offline fixtures; the simulator does
 *     not play them yet (FEATURE_STATUS below; 0.37.0 Milestone 2 adds six-max tournament play).
 *   - Optional features (rake, rake cap, straddle, tournament payouts / ICM payoff, rebuys) exist as configuration STRUCTURE only and must
 *     stay disabled: enabling any of them is rejected with code 'feature-not-implemented'.
 *   0.37.0 Milestone 3 (cash games): the cash formats are PLAYED by the simulator (src/sim-cash.js). For cash formats the rake, the
 *     straddle, rebuys and automatic top-ups can now be enabled and are validated here (see validateCash); individual antes are allowed in
 *     cash games. The new fields are additive and optional, so a Milestone 1 configuration file still loads unchanged (schema version 1).
 *     Tournament payouts, ICM, blind progression and the big-blind ante stay reserved (feature-not-implemented) as before.
 *   0.37.0 Milestone 5 (advanced tournaments) LIFTS those four reservations for TOURNAMENT formats:
 *     - ante.type 'big-blind-ante' (the big blind posts the ante for the table after the blind; 0 to the big blind; tournaments only -
 *       a cash format with it is refused with feature-not-implemented, the cash simulator does not play it);
 *     - tournament.blindProgression 'manual' (fixed blinds, unchanged), 'time' (every level but the last has seconds) or 'hands' (hands);
 *       tournament.breaks [{afterLevel, seconds}] optional; blinds never decrease; antes change with the levels;
 *     - tournament.payouts { enabled: true, prizePool (simulated units), places (basis points, 1st first, adding up to 10,000, never
 *       increasing, at most one per seat) };
 *     - payoffModel 'icm' for tournaments with payouts enabled. ICM is an OFFLINE ANALYTICAL view (src/icm.js) of the simulated prize
 *       pool: it never drives a decision of the simulator, the scripted policy or the Workbench.
 *     Everything a Milestone 1 - 4 configuration contained validates exactly as before (the new fields are optional and additive).
 *   - Native solver execution is not part of a configuration (engine-adapter.js keeps it disabled).
 *
 * Units: chips. 100 chips = 1 big blind by default (the simulator's convention), so the default eight-max tournament has SB 50, BB 100 and
 * an individual ante of 10 from every player dealt in: 8 x 10 + 50 + 100 = 230 chips = 2.3 BB. The starting pot is always COMPUTED from the
 * players dealt in (six players: 6 x 10 + 50 + 100 = 210 = 2.1 BB); it is never a stored constant.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchGameFormat = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA = 'eightmax-game-format';
  const SCHEMA_VERSION = 1;
  const SAVED_FORMAT = 'eightmax-game-format-file';
  const SAVED_VERSION = 1;
  const isInt = Number.isSafeInteger;

  class FormatError extends Error {
    constructor(code, message, field) { super(message); this.name = 'FormatError'; this.code = code; if (field) this.field = field; }
  }

  /** The registered formats. Adding a format later is one entry here plus its validation evidence - not a redesign. */
  const FORMATS = Object.freeze({
    'tournament-6max': Object.freeze({ id: 'tournament-6max', classification: 'tournament', maxSeats: 6, label: 'Six-max tournament' }),
    'tournament-8max': Object.freeze({ id: 'tournament-8max', classification: 'tournament', maxSeats: 8, label: 'Eight-max tournament' }),
    'cash-6max': Object.freeze({ id: 'cash-6max', classification: 'cash', maxSeats: 6, label: 'Six-max cash game' }),
    'cash-8max': Object.freeze({ id: 'cash-8max', classification: 'cash', maxSeats: 8, label: 'Eight-max cash game' }),
  });
  const FORMAT_IDS = Object.freeze(Object.keys(FORMATS));
  const BASELINE_FORMAT = 'tournament-8max';

  /**
   * What is true of each format in THIS release. Every flag is a statement backed by a test (tests/game-format-0370m1.test.cjs):
   *   configurationSupported     the configuration validates, saves, loads and drives the seat / position / game-state model
   *   simulatorImplemented       the bundled simulator plays this format (0.37.0 Milestone 2: the eight-max and the six-max tournament,
   *                              src/sim-tournament.js, every simulated hand checked by the independent audit src/sim-audit.js)
   *   engineCompatibilityVerified  a solver engine was verified for this format THROUGH THE WORKBENCH (none in Milestone 1)
   *   engineConnection           'disabled' for every format: no native decision execution in Milestone 1
   */
  const FEATURE_STATUS = Object.freeze({
    'tournament-8max': Object.freeze({ configurationSupported: true, simulatorImplemented: true, engineCompatibilityVerified: false, engineConnection: 'disabled', note: 'Operational baseline: the bundled simulator and the Milestone 4.0 tests play this format. The embedded EightMax 5.1 strategy path is unchanged and isolated (it is not EightMax 5.24).' }),
    'tournament-6max': Object.freeze({ configurationSupported: true, simulatorImplemented: true, engineCompatibilityVerified: false, engineConnection: 'disabled', note: 'Milestone 2: the bundled simulator plays six-max tournaments (scripted and operator decisions; no solver). Every simulated hand is checked by the independent rules audit.' }),
    'cash-8max': Object.freeze({ configurationSupported: true, simulatorImplemented: true, engineCompatibilityVerified: false, engineConnection: 'disabled', note: 'Milestone 3: the bundled simulator plays eight-max cash games (rake, live UTG straddle, buy-ins, rebuys, top-ups, sitting out, joining and leaving; scripted and operator decisions; no solver). Every simulated hand is checked by the independent rules audit.' }),
    'cash-6max': Object.freeze({ configurationSupported: true, simulatorImplemented: true, engineCompatibilityVerified: false, engineConnection: 'disabled', note: 'Milestone 3: the bundled simulator plays six-max cash games (rake, live UTG straddle, buy-ins, rebuys, top-ups, sitting out, joining and leaving; scripted and operator decisions; no solver). Every simulated hand is checked by the independent rules audit.' }),
  });

  const ANTE_TYPES = Object.freeze(['none', 'per-player', 'big-blind-ante']);  // 'per-player' = an individual ante from every player dealt in
  const ANTE_TYPES_RESERVED = Object.freeze([]);                       // 0.37.0 M5: the big-blind ante is implemented (tournaments)
  const BETTING_STRUCTURES = Object.freeze(['no-limit']);
  const PAYOFF_MODELS = Object.freeze({ tournament: ['chip-ev', 'icm'], cash: ['chip-ev'] });   // 0.37.0 M5: ICM (offline analysis) for tournaments
  const PAYOFF_MODELS_RESERVED = Object.freeze([]);
  const BLIND_PROGRESSIONS = Object.freeze(['manual', 'time', 'hands']);
  const BUTTON_RULES = Object.freeze(['moving']);
  // 0.37.0 M3 cash-game options
  const STRADDLE_TYPES = Object.freeze(['utg-live']);                  // a single live straddle by the first player after the big blind
  const STRADDLE_TYPES_UNSUPPORTED = Object.freeze(['button', 'mississippi', 'sleeper', 'double', 'restraddle', 'dead']);
  const REBUY_MODES = Object.freeze(['manual', 'automatic']);
  const RAKE_PERCENT_MAX = 10, STRADDLE_MAX_BB = 10;                      // the simulator's rule (hand-ledger.js): the button moves to the next dealt-in seat

  const clone = (x) => JSON.parse(JSON.stringify(x));

  /** The default configuration of a format: every seat occupied, dealer on seat 0, 100 chips = 1 BB, optional features disabled. */
  function defaults(formatId) {
    const f = FORMATS[formatId]; if (!f) throw new FormatError('unsupported-format', 'Unsupported game format "' + formatId + '" (supported: ' + FORMAT_IDS.join(', ') + ')', 'formatId');
    const tour = f.classification === 'tournament';
    const startingStack = tour ? 2500 : 10000;                       // 25 BB tournament (the simulator's default) / 100 BB cash
    return {
      schema: SCHEMA, schemaVersion: SCHEMA_VERSION, formatId: f.id, classification: f.classification,
      maxSeats: f.maxSeats,
      seats: Array.from({ length: f.maxSeats }, (_, i) => ({ seatId: i, occupied: true, stack: startingStack, sittingOut: false })),
      dealerSeat: 0,
      blinds: { small: 50, big: 100 },
      ante: tour ? { type: 'per-player', amount: 10 } : { type: 'none', amount: 0 },
      bettingStructure: 'no-limit',
      buttonRule: 'moving',
      denomination: { unit: 'chips', chipsPerBigBlind: 100, currency: null },
      payoffModel: 'chip-ev',
      rake: { enabled: false, percent: 0, cap: 0 },
      straddle: { enabled: false, amount: 0 },
      tournament: tour ? { startingStack, blindLevels: [{ level: 1, small: 50, big: 100, ante: 10 }], blindProgression: 'manual', eliminations: true, payouts: { enabled: false, places: [] } } : null,
      cash: tour ? null : { minBuyIn: 4000, maxBuyIn: 10000, rebuys: { enabled: false } },
    };
  }

  /** Validate a configuration. Returns { ok, errors: [{code, field, message}], warnings, derived } and never throws. */
  function validate(cfg) {
    const errors = [], warnings = [];
    const bad = (code, field, message) => errors.push({ code, field, message });
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) { bad('malformed', '', 'A game-format configuration must be an object'); return { ok: false, errors, warnings, derived: null }; }
    if (cfg.schema !== SCHEMA) bad('schema-mismatch', 'schema', 'Not a game-format configuration (schema "' + cfg.schema + '", expected "' + SCHEMA + '")');
    if (cfg.schemaVersion !== SCHEMA_VERSION) bad('schema-version-unsupported', 'schemaVersion', 'Configuration schema version ' + cfg.schemaVersion + ' is not supported by this release (supported: ' + SCHEMA_VERSION + ')');
    const f = FORMATS[cfg.formatId];
    if (!f) { bad('unsupported-format', 'formatId', 'Unsupported game format "' + cfg.formatId + '" (supported: ' + FORMAT_IDS.join(', ') + ')'); return { ok: false, errors, warnings, derived: null }; }
    if (cfg.classification !== f.classification) bad('classification-mismatch', 'classification', 'Format ' + f.id + ' is a ' + f.classification + ' format, not "' + cfg.classification + '"');
    if (cfg.maxSeats !== f.maxSeats) bad('invalid-player-count', 'maxSeats', 'Format ' + f.id + ' has ' + f.maxSeats + ' seats; the configuration says ' + cfg.maxSeats);
    const tour = f.classification === 'tournament';
    // seats
    let occupied = [], dealtIn = [];
    if (!Array.isArray(cfg.seats) || cfg.seats.length !== f.maxSeats) bad('invalid-seat-list', 'seats', 'The seat list must have exactly ' + f.maxSeats + ' entries (one per seat, occupied or empty); found ' + (Array.isArray(cfg.seats) ? cfg.seats.length : 'none'));
    else {
      const ids = new Set();
      cfg.seats.forEach((s, i) => {
        const at = 'seats[' + i + ']';
        if (!s || typeof s !== 'object') { bad('invalid-seat', at, 'Seat entry ' + i + ' is not an object'); return; }
        if (!isInt(s.seatId) || s.seatId < 0 || s.seatId >= f.maxSeats) bad('invalid-seat-id', at + '.seatId', 'Seat id ' + s.seatId + ' is outside 0..' + (f.maxSeats - 1));
        else if (ids.has(s.seatId)) bad('duplicate-seat-id', at + '.seatId', 'Seat id ' + s.seatId + ' appears twice');
        else if (s.seatId !== i) bad('seat-order', at + '.seatId', 'Seats must be listed in seat order (entry ' + i + ' has seat id ' + s.seatId + ')');
        ids.add(s.seatId);
        if (typeof s.occupied !== 'boolean') bad('invalid-seat', at + '.occupied', 'Seat ' + i + ': occupied must be true or false');
        if (!isInt(s.stack) || s.stack < 0) bad('negative-stack', at + '.stack', 'Seat ' + i + ': the stack must be a whole number of chips, zero or more (' + s.stack + ')');
        if (s.sittingOut !== undefined && typeof s.sittingOut !== 'boolean') bad('invalid-seat', at + '.sittingOut', 'Seat ' + i + ': sittingOut must be true or false');
        if (s.occupied === false && s.stack !== 0) bad('contradictory-seat', at, 'Seat ' + i + ' is empty but holds ' + s.stack + ' chips');
        if (s.occupied === false && s.sittingOut) bad('contradictory-seat', at, 'Seat ' + i + ' is empty and cannot be sitting out');
        if (s.occupied === true && s.stack === 0 && !tour) bad('contradictory-seat', at, 'Seat ' + i + ': a cash-game player with no chips must leave the seat (cash games have no eliminations)');
        if (s.occupied === true) occupied.push(i);
        if (s.occupied === true && s.stack > 0 && !s.sittingOut) dealtIn.push(i);
      });
    }
    if (Array.isArray(cfg.seats) && cfg.seats.length === f.maxSeats && dealtIn.length < 2) bad('invalid-player-count', 'seats', 'At least two players must be dealt in (occupied, with chips, not sitting out); found ' + dealtIn.length);
    if (!isInt(cfg.dealerSeat) || cfg.dealerSeat < 0 || cfg.dealerSeat >= f.maxSeats) bad('invalid-dealer', 'dealerSeat', 'The dealer seat ' + cfg.dealerSeat + ' is outside 0..' + (f.maxSeats - 1));
    else if (dealtIn.length >= 2 && !dealtIn.includes(cfg.dealerSeat)) bad('invalid-dealer', 'dealerSeat', 'The dealer button is on seat ' + cfg.dealerSeat + ', which is not dealt in (moving button: it only rests on a seat that is dealt in)');
    // blinds, ante
    const b = cfg.blinds || {};
    if (!isInt(b.small) || !isInt(b.big) || b.small <= 0 || b.big <= 0 || b.small > b.big) bad('invalid-blinds', 'blinds', 'Blinds must be whole chip amounts with 0 < small <= big (' + b.small + '/' + b.big + ')');
    const a = cfg.ante || {};
    if (ANTE_TYPES_RESERVED.includes(a.type)) bad('feature-not-implemented', 'ante.type', 'Ante type "' + a.type + '" is recognised but not implemented in this release');
    else if (!ANTE_TYPES.includes(a.type)) bad('invalid-ante', 'ante.type', 'Unknown ante type "' + a.type + '" (supported: ' + ANTE_TYPES.join(', ') + ')');
    if (!isInt(a.amount) || a.amount < 0) bad('invalid-ante', 'ante.amount', 'The ante must be a whole number of chips, zero or more');
    else if (a.type === 'none' && a.amount !== 0) bad('invalid-ante', 'ante.amount', 'Ante type "none" requires amount 0');
    else if (a.type === 'per-player' && a.amount === 0) bad('invalid-ante', 'ante.amount', 'Ante type "per-player" requires an amount above 0 (use type "none")');
    else if (a.type === 'big-blind-ante') { if (!tour) bad('feature-not-implemented', 'ante.type', 'The big-blind ante is a tournament setting; the cash simulator does not play it'); else if (isInt(b.big) && a.amount > b.big) bad('invalid-ante', 'ante.amount', 'The big-blind ante (' + a.amount + ') is at most the big blind (' + b.big + ')'); }
    else if (isInt(b.big) && a.amount >= b.big) bad('invalid-ante', 'ante.amount', 'The ante (' + a.amount + ') must be below the big blind (' + b.big + ')');
    if (!BETTING_STRUCTURES.includes(cfg.bettingStructure)) bad('unsupported-betting-structure', 'bettingStructure', 'Betting structure "' + cfg.bettingStructure + '" is not supported (supported: ' + BETTING_STRUCTURES.join(', ') + ')');
    if (!BUTTON_RULES.includes(cfg.buttonRule)) bad('unsupported-button-rule', 'buttonRule', 'Button rule "' + cfg.buttonRule + '" is not supported (supported: ' + BUTTON_RULES.join(', ') + ')');
    const d = cfg.denomination || {};
    if (d.unit !== 'chips' || !isInt(d.chipsPerBigBlind) || d.chipsPerBigBlind <= 0) bad('invalid-denomination', 'denomination', 'Denomination must be { unit: "chips", chipsPerBigBlind > 0 }');
    else if (isInt(b.big) && d.chipsPerBigBlind !== b.big) bad('invalid-denomination', 'denomination.chipsPerBigBlind', 'chipsPerBigBlind (' + d.chipsPerBigBlind + ') must equal the big blind (' + b.big + ')');
    if (d.currency !== null && d.currency !== undefined && (typeof d.currency !== 'string' || !/^[A-Z]{3}$/.test(d.currency))) bad('invalid-denomination', 'denomination.currency', 'Currency must be null or a three-letter code');
    if (tour && d.currency) bad('invalid-combination', 'denomination.currency', 'Tournament chips have no currency');
    // payoff model
    if (cfg.payoffModel === 'icm' && !tour) bad('invalid-combination', 'payoffModel', 'ICM does not apply to cash games');
    else if (cfg.payoffModel === 'icm' && !(cfg.tournament && cfg.tournament.payouts && cfg.tournament.payouts.enabled === true)) bad('invalid-combination', 'payoffModel', 'The ICM payoff model needs tournament payouts (a prize pool and paid places)');
    else if (!PAYOFF_MODELS[f.classification].includes(cfg.payoffModel)) bad('invalid-payoff-model', 'payoffModel', 'Payoff model "' + cfg.payoffModel + '" is not supported for ' + f.classification + ' formats');
    // optional features: structure present, must be disabled
    const rk = cfg.rake || {};
    if (typeof rk.enabled !== 'boolean') bad('invalid-rake', 'rake.enabled', 'rake.enabled must be true or false');
    else if (rk.enabled && tour) bad('invalid-combination', 'rake.enabled', 'Tournaments have no rake');
    if (rk.percent !== undefined && !(typeof rk.percent === 'number' && rk.percent >= 0 && rk.percent <= RAKE_PERCENT_MAX && Math.abs(rk.percent * 100 - Math.round(rk.percent * 100)) < 1e-9)) bad('invalid-rake', 'rake.percent', 'Rake percent must be 0 to ' + RAKE_PERCENT_MAX + ' with at most two decimals');
    if (rk.cap !== undefined && !(isInt(rk.cap) && rk.cap >= 0)) bad('invalid-rake', 'rake.cap', 'Rake cap must be a whole number of chips, zero or more (0 = no cap)');
    if (rk.enabled === true && !tour) {
      if (!(typeof rk.percent === 'number' && rk.percent > 0)) bad('invalid-rake', 'rake.percent', 'An enabled rake needs a percentage above 0 (disable the rake for a zero-rake game)');
      if (rk.noFlopNoDrop !== undefined && typeof rk.noFlopNoDrop !== 'boolean') bad('invalid-rake', 'rake.noFlopNoDrop', 'rake.noFlopNoDrop must be true or false');
      if (rk.capsByPlayers !== undefined && rk.capsByPlayers !== null) {
        if (typeof rk.capsByPlayers !== 'object' || Array.isArray(rk.capsByPlayers)) bad('invalid-rake', 'rake.capsByPlayers', 'rake.capsByPlayers must map a number of players dealt in (2..' + f.maxSeats + ') to a cap in chips');
        else for (const [k, v] of Object.entries(rk.capsByPlayers)) { const n = Number(k); if (!(isInt(n) && n >= 2 && n <= f.maxSeats && String(n) === k)) bad('invalid-rake', 'rake.capsByPlayers.' + k, 'Player count "' + k + '" is outside 2..' + f.maxSeats); if (!(isInt(v) && v >= 0)) bad('invalid-rake', 'rake.capsByPlayers.' + k, 'The cap for ' + k + ' players must be a whole number of chips, zero or more (0 = no cap)'); }
      }
    }
    const sd = cfg.straddle || {};
    if (typeof sd.enabled !== 'boolean') bad('invalid-straddle', 'straddle.enabled', 'straddle.enabled must be true or false');
    else if (sd.enabled && tour) bad('invalid-combination', 'straddle.enabled', 'Straddles are not a tournament setting');
    else if (sd.enabled) {
      const type = sd.type === undefined ? 'utg-live' : sd.type;
      if (STRADDLE_TYPES_UNSUPPORTED.includes(type)) bad('unsupported-straddle', 'straddle.type', 'Straddle type "' + type + '" is not supported; only a single live straddle by the first player after the big blind (utg-live) is played');
      else if (!STRADDLE_TYPES.includes(type)) bad('unsupported-straddle', 'straddle.type', 'Unknown straddle type "' + type + '" (supported: ' + STRADDLE_TYPES.join(', ') + ')');
      if (!isInt(sd.amount) || !isInt(b.big) || sd.amount < 2 * b.big || sd.amount > STRADDLE_MAX_BB * b.big) bad('unsupported-straddle', 'straddle.amount', 'The straddle must be a whole number of chips from 2 to ' + STRADDLE_MAX_BB + ' big blinds (' + (isInt(b.big) ? 2 * b.big + '..' + STRADDLE_MAX_BB * b.big : '?') + '); got ' + sd.amount);
    }
    // classification-specific blocks
    if (tour) {
      const t = cfg.tournament;
      if (!t || typeof t !== 'object') bad('invalid-tournament', 'tournament', 'A tournament format needs a tournament block');
      else {
        if (!isInt(t.startingStack) || t.startingStack <= 0) bad('invalid-tournament', 'tournament.startingStack', 'The tournament starting stack must be a positive whole number of chips');
        if (!Array.isArray(t.blindLevels) || !t.blindLevels.length) bad('invalid-tournament', 'tournament.blindLevels', 'At least one blind level is required');
        else t.blindLevels.forEach((l, i) => { if (!l || l.level !== i + 1 || !isInt(l.small) || !isInt(l.big) || !isInt(l.ante) || l.small <= 0 || l.small > l.big || l.ante < 0 || (a.type === 'big-blind-ante' ? l.ante > l.big : l.ante >= l.big) || (a.type === 'none' && l.ante !== 0) || (i > 0 && t.blindLevels[i - 1] && (l.big < t.blindLevels[i - 1].big || l.small < t.blindLevels[i - 1].small))) bad('invalid-tournament', 'tournament.blindLevels[' + i + ']', 'Blind level ' + (i + 1) + ' is invalid'); });
        if (Array.isArray(t.blindLevels) && t.blindLevels[0] && (t.blindLevels[0].small !== b.small || t.blindLevels[0].big !== b.big || t.blindLevels[0].ante !== a.amount)) bad('invalid-tournament', 'tournament.blindLevels[0]', 'The first blind level must equal the configured blinds and ante');
        if (!BLIND_PROGRESSIONS.includes(t.blindProgression)) bad('invalid-tournament', 'tournament.blindProgression', 'Blind progression "' + t.blindProgression + '" is not supported (supported: ' + BLIND_PROGRESSIONS.join(', ') + ')');
        else if (Array.isArray(t.blindLevels)) {
          const L = t.blindLevels, last = L.length - 1;
          if (t.blindProgression === 'manual' && L.length !== 1) bad('invalid-tournament', 'tournament.blindLevels', 'Manual (fixed) blinds have exactly one level');
          if (t.blindProgression === 'time') L.forEach((l, i) => { if (l && (i < last || l.seconds !== undefined) && !(isInt(l.seconds) && l.seconds >= 10 && l.seconds <= 36000)) bad('invalid-tournament', 'tournament.blindLevels[' + i + '].seconds', 'A timed level lasts 10 to 36,000 whole seconds'); });
          if (t.blindProgression === 'hands') L.forEach((l, i) => { if (l && (i < last || l.hands !== undefined) && !(isInt(l.hands) && l.hands >= 1 && l.hands <= 10000)) bad('invalid-tournament', 'tournament.blindLevels[' + i + '].hands', 'A level lasts 1 to 10,000 hands'); });
          if (t.breaks !== undefined) {
            if (!Array.isArray(t.breaks)) bad('invalid-tournament', 'tournament.breaks', 'Breaks are a list');
            else { const seen = new Set(); t.breaks.forEach((x, i) => { if (t.blindProgression === 'manual' || !x || !isInt(x.afterLevel) || x.afterLevel < 1 || x.afterLevel > last || seen.has(x.afterLevel) || !isInt(x.seconds) || x.seconds < 1 || x.seconds > 7200) bad('invalid-tournament', 'tournament.breaks[' + i + ']', 'A break comes after level 1 to ' + last + ' (once per level, never with manual blinds) and lasts 1 to 7,200 seconds'); else seen.add(x.afterLevel); }); }
          }
        }
        if (t.eliminations !== true) bad('invalid-tournament', 'tournament.eliminations', 'Tournament formats eliminate players who lose their chips (eliminations: true)');
        if (!t.payouts || typeof t.payouts.enabled !== 'boolean') bad('invalid-tournament', 'tournament.payouts', 'tournament.payouts.enabled must be true or false');
        else if (t.payouts.enabled) {
          const P = t.payouts, players = cfg.seats ? cfg.seats.filter((x) => x && x.occupied).length : 0;
          if (!isInt(P.prizePool) || P.prizePool < 0 || P.prizePool > 1000000000) bad('invalid-tournament', 'tournament.payouts.prizePool', 'The simulated prize pool is a whole number from 0 to 1,000,000,000');
          if (!Array.isArray(P.places) || !P.places.length || !P.places.every((x) => isInt(x) && x > 0) || P.places.reduce((x, y) => x + y, 0) !== 10000 || P.places.some((x, i) => i > 0 && x > P.places[i - 1])) bad('invalid-tournament', 'tournament.payouts.places', 'Paid places are positive basis points (1st first), never increasing, adding up to 10,000 (100 %)');
          else if (P.places.length > players) bad('invalid-tournament', 'tournament.payouts.places', P.places.length + ' paid places for ' + players + ' players');
        }
      }
      if (cfg.cash !== null && cfg.cash !== undefined) bad('invalid-combination', 'cash', 'A tournament format cannot carry cash-game settings');
    } else {
      const c = cfg.cash;
      if (!c || typeof c !== 'object') bad('invalid-cash', 'cash', 'A cash-game format needs a cash block');
      else {
        const buyInsOk = isInt(c.minBuyIn) && isInt(c.maxBuyIn) && c.minBuyIn > 0 && c.minBuyIn <= c.maxBuyIn;
        if (!buyInsOk) bad('invalid-cash', 'cash.buyIn', 'Buy-ins must be whole chip amounts with 0 < min <= max');
        // (a configuration also describes a table DURING a session, where stacks drift outside the buy-in range; the buy-in range is
        //  enforced on the session's initial buy-ins by sim-cash.js cashSetup, and on every later buy-in, rebuy and top-up)
        if (buyInsOk && isInt(b.big) && c.minBuyIn < b.big) bad('invalid-cash', 'cash.minBuyIn', 'The minimum buy-in must be at least one big blind');
        if (buyInsOk && c.maxBuyIn > 10000000) bad('invalid-cash', 'cash.maxBuyIn', 'The maximum buy-in is 10,000,000 chips');
        if (!c.rebuys || typeof c.rebuys.enabled !== 'boolean') bad('invalid-cash', 'cash.rebuys', 'cash.rebuys.enabled must be true or false');
        else if (c.rebuys.enabled) {
          const mode = c.rebuys.mode === undefined ? 'automatic' : c.rebuys.mode;
          if (!REBUY_MODES.includes(mode)) bad('invalid-cash', 'cash.rebuys.mode', 'Rebuy mode must be ' + REBUY_MODES.join(' or '));
          const amt = c.rebuys.amount === undefined ? 'max' : c.rebuys.amount;
          if (!(amt === 'max' || amt === 'min' || (isInt(amt) && buyInsOk && amt >= c.minBuyIn && amt <= c.maxBuyIn))) bad('invalid-cash', 'cash.rebuys.amount', 'The rebuy amount must be "max", "min" or a whole number of chips within the buy-in range');
        }
        const tu = c.topUp;
        if (tu !== undefined && tu !== null) {
          if (typeof tu !== 'object' || typeof tu.enabled !== 'boolean') bad('invalid-cash', 'cash.topUp', 'cash.topUp.enabled must be true or false');
          else if (tu.enabled) {
            if (!isInt(tu.to) || !buyInsOk || tu.to > c.maxBuyIn || tu.to < c.minBuyIn) bad('invalid-cash', 'cash.topUp.to', 'The top-up target must be a whole number of chips within the buy-in range');
            if (!isInt(tu.below) || tu.below <= 0 || (isInt(tu.to) && tu.below > tu.to)) bad('invalid-cash', 'cash.topUp.below', 'The top-up threshold must be a positive whole number of chips not above the target');
          }
        }
      }
      if (cfg.tournament !== null && cfg.tournament !== undefined) bad('invalid-combination', 'tournament', 'A cash-game format cannot carry tournament settings (eliminations, payouts, ICM, blind levels)');
    }
    const known = new Set(['schema', 'schemaVersion', 'formatId', 'classification', 'maxSeats', 'seats', 'dealerSeat', 'blinds', 'ante', 'bettingStructure', 'buttonRule', 'denomination', 'payoffModel', 'rake', 'straddle', 'tournament', 'cash', 'label']);
    for (const k of Object.keys(cfg)) if (!known.has(k)) bad('unknown-field', k, 'Unknown configuration field "' + k + '" (a configuration from a newer release cannot be used safely)');
    const ok = errors.length === 0;
    const derived = ok ? derive(cfg) : null;
    return { ok, errors, warnings, derived };
  }

  /** Facts computed from a VALID configuration (never stored). */
  function derive(cfg) {
    const occupied = [], empty = [], sittingOut = [], eliminated = [], dealtIn = [];
    cfg.seats.forEach((s, i) => {
      if (!s.occupied) empty.push(i);
      else { occupied.push(i); if (s.sittingOut) sittingOut.push(i); else if (s.stack === 0) eliminated.push(i); else dealtIn.push(i); }
    });
    return { maxSeats: cfg.maxSeats, occupiedSeats: occupied, emptySeats: empty, sittingOutSeats: sittingOut, eliminatedSeats: eliminated, dealtInSeats: dealtIn,
      activePlayerCount: dealtIn.length, startingPot: startingPot(cfg), startingPotBB: startingPot(cfg) / cfg.denomination.chipsPerBigBlind };
  }

  /** Throws a FormatError with the first problem; returns the derived facts. */
  function assertValid(cfg) {
    const r = validate(cfg);
    if (!r.ok) { const e = r.errors[0]; const err = new FormatError(e.code, e.message, e.field); err.errors = r.errors; throw err; }
    return r.derived;
  }

  /**
   * The opening pot from the players DEALT IN: every dealt-in player posts the ante (a stack shorter than the ante posts all it has),
   * then the blinds (a short blind posts all it has left). The same rules as hand-ledger.js; computed, never stored.
   */
  function startingPot(cfg) {
    const dealt = cfg.seats.map((s, i) => (s.occupied && !s.sittingOut && s.stack > 0 ? i : -1)).filter((i) => i >= 0);
    if (dealt.length < 2) return 0;
    const left = cfg.seats.map((s) => s.stack);
    let pot = 0;
    const ante = cfg.ante && cfg.ante.type === 'per-player' ? cfg.ante.amount : 0;
    for (const i of dealt) { const v = Math.min(ante, left[i]); left[i] -= v; pot += v; }
    const n = cfg.maxSeats, next = (from) => { for (let k = 1; k <= n; k++) { const j = (from + k) % n; if (dealt.includes(j)) return j; } return -1; };
    const sb = dealt.length === 2 ? cfg.dealerSeat : next(cfg.dealerSeat), bb = next(sb);
    const s = Math.min(cfg.blinds.small, left[sb]); left[sb] -= s; pot += s;
    const bbPaid = Math.min(cfg.blinds.big, left[bb]); left[bb] -= bbPaid; pot += bbPaid;
    if (cfg.ante && cfg.ante.type === 'big-blind-ante') pot += Math.min(cfg.ante.amount, left[bb]);   // 0.37.0 M5: after the blind
    return pot;
  }

  /** The nominal opening pot with N players dealt in and full stacks (for display: 8 players -> 2.3 BB, 6 -> 2.1 BB with the default blinds). */
  function nominalStartingPot(cfg, players) {
    const n = players === undefined ? cfg.seats.filter((s) => s.occupied && !s.sittingOut && s.stack > 0).length : players;
    const ante = cfg.ante && cfg.ante.type === 'per-player' ? cfg.ante.amount : 0;
    return n * ante + cfg.blinds.small + cfg.blinds.big + (cfg.ante && cfg.ante.type === 'big-blind-ante' ? cfg.ante.amount : 0);
  }

  // ---------- saving and loading ----------
  /** FNV-1a 32-bit over the canonical JSON: detects a damaged or hand-edited file (an integrity check, not a security measure). */
  function fnv1a(text) { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  function canonical(x) {
    if (Array.isArray(x)) return '[' + x.map(canonical).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map((k) => JSON.stringify(k) + ':' + canonical(x[k])).join(',') + '}';
    return JSON.stringify(x === undefined ? null : x);
  }

  /** Serialise a VALID configuration (refuses an invalid one) into the saved-file text. */
  function save(cfg, meta = {}) {
    assertValid(cfg);
    const body = canonical(cfg);
    return JSON.stringify({ format: SAVED_FORMAT, version: SAVED_VERSION, savedBy: meta.savedBy || 'EightMax Test Workbench 0.37.0 Milestone 1', integrity: { algorithm: 'fnv1a32-canonical-json', value: fnv1a(body) }, config: JSON.parse(body) }, null, 1);
  }

  /** Load saved-file text. Returns { ok, config, errors, migratedFrom }. Never throws; a damaged or unsupported file is refused, never repaired. */
  function load(text) {
    const fail = (code, message) => ({ ok: false, config: null, errors: [{ code, field: '', message }] });
    if (typeof text !== 'string' || !text.length) return fail('corrupted', 'The configuration file is empty');
    if (text.length > 1 << 20) return fail('corrupted', 'The configuration file is too large to be a game-format configuration');
    let doc; try { doc = JSON.parse(text); } catch (e) { return fail('corrupted', 'The configuration file is not valid JSON (' + e.message + ')'); }
    if (!doc || typeof doc !== 'object') return fail('corrupted', 'The configuration file does not contain an object');
    if (doc.format !== SAVED_FORMAT) return fail('schema-mismatch', 'Not a game-format configuration file (format "' + doc.format + '")');
    if (doc.version !== SAVED_VERSION) return fail('schema-version-unsupported', 'Configuration file version ' + doc.version + ' is not supported (supported: ' + SAVED_VERSION + ')');
    if (!doc.integrity || doc.integrity.algorithm !== 'fnv1a32-canonical-json' || typeof doc.integrity.value !== 'string') return fail('corrupted', 'The configuration file has no integrity record');
    if (!doc.config || typeof doc.config !== 'object') return fail('corrupted', 'The configuration file has no configuration');
    if (fnv1a(canonical(doc.config)) !== doc.integrity.value) return fail('corrupted', 'The configuration file was damaged or edited (integrity check failed)');
    const r = validate(doc.config);
    if (!r.ok) return { ok: false, config: null, errors: r.errors };
    return { ok: true, config: doc.config, errors: [], derived: r.derived, migratedFrom: null };
  }

  /**
   * Safe migration of the settings an existing (0.36.2) Workbench already has. Before 0.37.0 the game format was implicit: the simulator
   * always played the eight-max tournament with SB 50, BB 100 and an individual ante of 10 (hand-state.js defaults, simulator options
   * sb/bb/ante, seats 2..8). The migration reads those values WITHOUT changing the input object and produces an eight-max tournament
   * configuration (a seat count other than 8 becomes empty seats of an eight-max table: the pre-0.37 simulator always used an eight-seat
   * table). It refuses values it cannot represent rather than guessing.
   */
  function migrateLegacySettings(legacy) {
    const src = legacy && typeof legacy === 'object' ? legacy : {};
    const frozen = JSON.stringify(src);
    const cfg = defaults(BASELINE_FORMAT);
    const pick = (k, d) => (src[k] === undefined ? d : src[k]);
    cfg.blinds = { small: pick('sb', 50), big: pick('bb', 100) };
    const ante = pick('ante', 10);
    cfg.ante = ante === 0 ? { type: 'none', amount: 0 } : { type: 'per-player', amount: ante };
    cfg.denomination.chipsPerBigBlind = cfg.blinds.big;
    cfg.tournament.blindLevels = [{ level: 1, small: cfg.blinds.small, big: cfg.blinds.big, ante }];
    if (src.stackChips !== undefined) { cfg.tournament.startingStack = src.stackChips; cfg.seats.forEach((s) => { s.stack = src.stackChips; }); }
    const seats = pick('seats', 8);
    if (!isInt(seats) || seats < 2 || seats > 8) return { ok: false, config: null, errors: [{ code: 'invalid-player-count', field: 'seats', message: 'Legacy seat count ' + seats + ' cannot be migrated (2 to 8)' }], migratedFrom: '0.36.2' };
    for (let i = seats; i < 8; i++) cfg.seats[i] = { seatId: i, occupied: false, stack: 0, sittingOut: false };
    if (JSON.stringify(src) !== frozen) throw new Error('internal: the legacy settings were modified during migration');
    const r = validate(cfg);
    return r.ok ? { ok: true, config: cfg, errors: [], derived: r.derived, migratedFrom: '0.36.2' } : { ok: false, config: null, errors: r.errors, migratedFrom: '0.36.2' };
  }

  function statusOf(formatId) { const s = FEATURE_STATUS[formatId]; if (!s) throw new FormatError('unsupported-format', 'Unsupported game format "' + formatId + '"', 'formatId'); return clone(s); }

  return { SCHEMA, SCHEMA_VERSION, SAVED_FORMAT, SAVED_VERSION, FORMATS, FORMAT_IDS, BASELINE_FORMAT, FEATURE_STATUS, ANTE_TYPES, BETTING_STRUCTURES, PAYOFF_MODELS,
    ANTE_TYPES_RESERVED, PAYOFF_MODELS_RESERVED, BLIND_PROGRESSIONS, STRADDLE_TYPES, STRADDLE_MAX_BB, RAKE_PERCENT_MAX,  // 0.37.0 M4: read by engine-compat.js (WORKBENCH_REPRESENTS)
    FormatError, defaults, validate, assertValid, derive, startingPot, nominalStartingPot, save, load, migrateLegacySettings, statusOf, canonical, fnv1a };
});
