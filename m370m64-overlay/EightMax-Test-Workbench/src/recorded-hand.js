/* EightMax Test Workbench 0.37.0 Milestone 6.4: RECORDED HANDS - the full-information hand record of the simulator.
 *
 * Format 'eightmax-workbench-recorded-hand', version 1. One JSON object per hand (one line of a JSONL file). Chips are whole numbers
 * (100 chips = 1 BB with the default blinds); cards are two-character strings ('As', '5d'; ranks 23456789TJQKA, suits cdhs).
 *   { format, version,
 *     source: { workbench, tool, simulator, tableSeed, policy, rngStateBeforeShuffle, scenario?, oracle? },
 *     game: { formatId, classification, maxSeats, dealtIn, sb, bb, ante, anteType: 'individual'|'big-blind'|'none', chipsPerBigBlind,
 *             level (tournament level number or null), straddle: {amount}|null, rake: {percent, cap, noFlopNoDrop, capsByPlayers?}|null },
 *     hand, button, sbSeat, bbSeat, straddleSeat (-1 = none), bbAnte: {seat, paid}|null,
 *     players: [{ seat, position, startStack (BEFORE antes and blinds), startStackBB, dealtIn, holeCards, antePaid, blindPaid, stackAfterPosts }],
 *     openingPot, firstActor (-1 = nobody can act), firstActorPosition,
 *     actions: [{ i, street, board, seat, position, type: 'fold'|'check'|'call'|'raise', to (raise: street wager TO, else null),
 *                 before: { pot, currentBet, lastRaise, stack, bet, toCall, callAmount, canCheck, canRaise, minRaiseTo, maxRaiseTo },
 *                 added, allIn }],                       // 'before' = what the simulator offered the actor (engine values, unclamped)
 *     board,
 *     pendingDecision?: { seat, position, street, board, before },   // only in an unfinished record (result null): the next decision
 *     result: { showdown, contesting, shownCards, awards, finalStacks, net, rake?, rakeDetail? } | null,
 *     tournamentContext?: { payouts: [chips or fractions, 1st first], playersLeft, otherStacks: [chips of players at other tables] },
 *     replayCheck?: { ok, problems: [{code, message}] } }   // written by the recorder after an independent replay (hand-replay.js)
 * No wall-clock fields: a record is byte-reproducible (canonical key order, toJsonl).
 * Pure module (no I/O); Node and the browser (global WorkbenchRecordedHand). Never throws on bad input: validate() and parseJsonl()
 * report what is wrong.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./position-map.js'));
  else root.WorkbenchRecordedHand = factory(root.WorkbenchPositions);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (PM) {
  'use strict';

  const FORMAT = 'eightmax-workbench-recorded-hand', VERSION = 1, WORKBENCH = '0.37.0-m6.4';
  const RANKS = '23456789TJQKA', SUITS = 'cdhs';
  const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river']);
  const BOARD_LEN = Object.freeze({ preflop: 0, flop: 3, turn: 4, river: 5 });
  const ACTION_TYPES = Object.freeze(['fold', 'check', 'call', 'raise']);
  const ANTE_TYPES = Object.freeze(['individual', 'big-blind', 'none']);
  const FORMATS = Object.freeze({
    'tournament-6max': Object.freeze({ classification: 'tournament', maxSeats: 6 }),
    'tournament-8max': Object.freeze({ classification: 'tournament', maxSeats: 8 }),
    'cash-6max': Object.freeze({ classification: 'cash', maxSeats: 6 }),
    'cash-8max': Object.freeze({ classification: 'cash', maxSeats: 8 }),
  });
  const LIMITS = Object.freeze({ maxActions: 1000, maxErrors: 60, maxLineChars: 4000000, maxRecords: 200000, maxText: 512 * 1024 * 1024 });
  const isInt = Number.isSafeInteger;
  const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const isNat = (x) => isInt(x) && x >= 0;
  const isStr = (x, max) => typeof x === 'string' && x.length > 0 && x.length <= (max || 500);

  // ------------------------------------------------------------------ cards
  /** Card number (rank * 4 + suit, 0 = 2c ... 51 = As) to '2c' ... 'As'; null for anything else. */
  function cardToString(c) { return isInt(c) && c >= 0 && c < 52 ? RANKS[Math.floor(c / 4)] + SUITS[c % 4] : null; }
  /** '2c' ... 'As' to the card number; null for anything else. */
  function cardFromString(s) {
    if (typeof s !== 'string' || s.length !== 2) return null;
    const r = RANKS.indexOf(s[0]), u = SUITS.indexOf(s[1]);
    return r < 0 || u < 0 ? null : r * 4 + u;
  }
  function isCard(s) { return cardFromString(s) !== null; }
  /** True when every entry is a valid card string and no card appears twice. */
  function cardsUnique(list) { if (!Array.isArray(list)) return false; const seen = new Set(); for (const s of list) { if (!isCard(s) || seen.has(s)) return false; seen.add(s); } return true; }

  /**
   * The deal of a hand from the table's random-number state before the shuffle (the simulator's documented algorithm, written here
   * independently: xorshift32, Fisher-Yates from card 51 down, two cards per dealt-in seat in seat order, then burn + 3, burn + 1, burn + 1).
   * Returns { hole: {seat: [c, c]}, board: [5 cards] } as strings, or null for an invalid state.
   */
  function dealFromRngState(state, dealtSeats) {
    if (!isInt(state) || state < 0 || state > 0xffffffff || !Array.isArray(dealtSeats)) return null;
    let x = (state >>> 0) || 1;
    const next = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
    const d = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = Math.floor(next() * (i + 1)); const t = d[i]; d[i] = d[j]; d[j] = t; }
    const hole = {};
    for (const s of dealtSeats) hole[s] = [d.pop(), d.pop()].map(cardToString);
    const board = []; d.pop(); board.push(d.pop(), d.pop(), d.pop()); d.pop(); board.push(d.pop()); d.pop(); board.push(d.pop());
    return { hole, board: board.map(cardToString) };
  }

  // ------------------------------------------------------------------ SHA-256 (pure; identical in Node and the browser)
  const K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function utf8(text) {
    const out = [];
    for (let i = 0; i < text.length; i++) {
      let c = text.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) { const d = text.charCodeAt(i + 1); if (d >= 0xdc00 && d <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  /** SHA-256 of a text (UTF-8), lowercase hex. */
  function sha256Hex(text) {
    const bytes = utf8(String(text)), len = bytes.length, total = ((len + 9 + 63) >> 6) << 6, m = new Uint8Array(total);
    m.set(bytes); m[len] = 0x80;
    const hi = Math.floor(len / 0x20000000), lo = (len << 3) >>> 0;
    m[total - 8] = hi >>> 24; m[total - 7] = (hi >>> 16) & 255; m[total - 6] = (hi >>> 8) & 255; m[total - 5] = hi & 255;
    m[total - 4] = lo >>> 24; m[total - 3] = (lo >>> 16) & 255; m[total - 2] = (lo >>> 8) & 255; m[total - 1] = lo & 255;
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Uint32Array(64);
    const rotr = (v, n) => (v >>> n) | (v << (32 - n));
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = ((m[off + 4 * i] << 24) | (m[off + 4 * i + 1] << 16) | (m[off + 4 * i + 2] << 8) | m[off + 4 * i + 3]) >>> 0;
      for (let i = 16; i < 64; i++) {
        const a = w[i - 15], b = w[i - 2];
        w[i] = (w[i - 16] + (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10))) >>> 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) >>> 0;
        const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map((v) => ('0000000' + v.toString(16)).slice(-8)).join('');
  }

  // ------------------------------------------------------------------ canonical form
  const S_BEFORE = { order: ['pot', 'currentBet', 'lastRaise', 'stack', 'bet', 'toCall', 'callAmount', 'canCheck', 'canRaise', 'minRaiseTo', 'maxRaiseTo'] };
  const S = {
    order: ['format', 'version', 'source', 'game', 'hand', 'button', 'sbSeat', 'bbSeat', 'straddleSeat', 'bbAnte', 'players', 'openingPot', 'firstActor', 'firstActorPosition',
      'actions', 'board', 'pendingDecision', 'result', 'tournamentContext', 'replayCheck'],
    children: {
      source: { order: ['workbench', 'tool', 'simulator', 'tableSeed', 'policy', 'rngStateBeforeShuffle', 'scenario', 'oracle'] },
      game: { order: ['formatId', 'classification', 'maxSeats', 'dealtIn', 'sb', 'bb', 'ante', 'anteType', 'chipsPerBigBlind', 'level', 'straddle', 'rake'] },
      bbAnte: { order: ['seat', 'paid'] },
      players: { each: { order: ['seat', 'position', 'startStack', 'startStackBB', 'dealtIn', 'holeCards', 'antePaid', 'blindPaid', 'stackAfterPosts'] } },
      actions: { each: { order: ['i', 'street', 'board', 'seat', 'position', 'type', 'to', 'before', 'added', 'allIn'], children: { before: S_BEFORE } } },
      pendingDecision: { order: ['seat', 'position', 'street', 'board', 'before'], children: { before: S_BEFORE } },
      result: { order: ['showdown', 'contesting', 'shownCards', 'awards', 'finalStacks', 'net', 'rake', 'rakeDetail'] },
      tournamentContext: { order: ['payouts', 'playersLeft', 'otherStacks'] },
      replayCheck: { order: ['ok', 'problems'] },
    },
  };
  function canon(v, schema) {
    if (Array.isArray(v)) return v.map((x) => canon(x, schema && schema.each ? schema.each : null));
    if (v !== null && typeof v === 'object') {
      const keys = Object.keys(v), order = (schema && schema.order) || [];
      const first = order.filter((k) => keys.includes(k)), rest = keys.filter((k) => !order.includes(k)).sort(), out = {};
      for (const k of first.concat(rest)) { if (v[k] === undefined) continue; out[k] = canon(v[k], schema && schema.children ? schema.children[k] : null); }
      return out;
    }
    return v;
  }
  /** A deep copy of the record with a stable key order (documented order, then any other keys sorted). */
  function canonical(rec) { return canon(rec, S); }
  /** One JSONL line (no newline) of a record in canonical form. */
  function toLine(rec) { return JSON.stringify(canonical(rec)); }
  /** JSONL text: one canonical line per record, each ending with a newline. Byte-identical for equal records. */
  function toJsonl(records) { return (Array.isArray(records) ? records : [records]).map(toLine).join('\n') + '\n'; }
  /** SHA-256 of the record's canonical line (= the bytes of its line in a file written by toJsonl). */
  function recordSha256(rec) { try { return sha256Hex(toLine(rec)); } catch (e) { return null; } }
  /** Deterministic key '<tableSeed>:<hand>:<12 hex>' (hash of the canonical record without replayCheck). Never throws. */
  function recordKey(rec) {
    try {
      const r = isObj(rec) ? { ...rec } : {}; delete r.replayCheck;
      const seed = isObj(r.source) && isNat(r.source.tableSeed) ? r.source.tableSeed : 'x', hand = isNat(r.hand) ? r.hand : 'x';
      return seed + ':' + hand + ':' + sha256Hex(JSON.stringify(canon(r, S))).slice(0, 12);
    } catch (e) { return 'x:x:invalid'; }
  }

  // ------------------------------------------------------------------ validation
  const TOP_KEYS = new Set(S.order), SOURCE_KEYS = new Set(S.children.source.order), GAME_KEYS = new Set(S.children.game.order);
  const BEFORE_INTS = ['pot', 'currentBet', 'lastRaise', 'stack', 'bet', 'toCall', 'callAmount', 'minRaiseTo', 'maxRaiseTo'];

  /** Validate the structure of a record. Returns { ok, errors: [{code, field, message}] } (at most LIMITS.maxErrors). Never throws. */
  function validate(rec) {
    const errors = [];
    const bad = (code, field, message) => { if (errors.length < LIMITS.maxErrors) errors.push({ code, field, message }); };
    try { check(rec, bad); } catch (e) { bad('validator-error', '', 'The record could not be checked: ' + (e && e.message)); }
    return { ok: errors.length === 0, errors };
  }

  function checkBefore(b, at, bad) {
    if (!isObj(b)) { bad('invalid-action', at, 'missing the legal values before the action'); return false; }
    let ok = true;
    for (const k of BEFORE_INTS) if (!isNat(b[k])) { bad('invalid-amount', at + '.' + k, k + ' must be a whole number of chips, zero or more (' + b[k] + ')'); ok = false; }
    for (const k of ['canCheck', 'canRaise']) if (typeof b[k] !== 'boolean') { bad('invalid-action', at + '.' + k, k + ' must be true or false'); ok = false; }
    if (!ok) return false;
    if (b.toCall !== Math.max(0, b.currentBet - b.bet)) bad('inconsistent-action', at + '.toCall', 'toCall ' + b.toCall + ' is not currentBet - bet');
    if (b.callAmount !== Math.min(b.toCall, b.stack)) bad('inconsistent-action', at + '.callAmount', 'callAmount ' + b.callAmount + ' is not min(toCall, stack)');
    if (b.canCheck !== (b.toCall === 0)) bad('inconsistent-action', at + '.canCheck', 'canCheck must be true exactly when there is nothing to call');
    if (b.maxRaiseTo !== b.bet + b.stack) bad('inconsistent-action', at + '.maxRaiseTo', 'maxRaiseTo ' + b.maxRaiseTo + ' is not bet + stack');
    if (b.pot < b.bet) bad('inconsistent-action', at + '.pot', 'the pot is smaller than the actor\'s bet');
    if (b.stack === 0) bad('inconsistent-action', at + '.stack', 'a player with no chips behind cannot act');
    return true;
  }

  function check(rec, bad) {
    if (!isObj(rec)) { bad('malformed', '', 'A recorded hand is a JSON object'); return; }
    if (rec.format !== FORMAT) bad('format-mismatch', 'format', 'Not a recorded hand (format "' + rec.format + '", expected "' + FORMAT + '")');
    if (rec.version !== VERSION) bad('unsupported-version', 'version', 'Recorded-hand version ' + rec.version + ' is not supported (this Workbench reads version ' + VERSION + ')');
    for (const k of Object.keys(rec)) if (!TOP_KEYS.has(k)) bad('unknown-field', k, 'Unknown field "' + k + '"');
    // source
    const s = rec.source;
    if (!isObj(s)) bad('invalid-source', 'source', 'The source block is missing');
    else {
      for (const k of ['workbench', 'tool', 'simulator', 'policy']) if (!isStr(s[k])) bad('invalid-source', 'source.' + k, 'source.' + k + ' must be a non-empty text');
      if (!(s.tableSeed === null || isNat(s.tableSeed))) bad('invalid-source', 'source.tableSeed', 'The table seed must be a whole number or null');
      if (!(s.rngStateBeforeShuffle === null || (isInt(s.rngStateBeforeShuffle) && s.rngStateBeforeShuffle > 0 && s.rngStateBeforeShuffle <= 0xffffffff))) bad('invalid-source', 'source.rngStateBeforeShuffle', 'The RNG state must be a 32-bit whole number above 0 or null');
      if (s.scenario !== undefined && !isObj(s.scenario)) bad('invalid-source', 'source.scenario', 'source.scenario must be an object');
      if (s.oracle !== undefined && !isObj(s.oracle)) bad('invalid-source', 'source.oracle', 'source.oracle must be an object');
      for (const k of Object.keys(s)) if (!SOURCE_KEYS.has(k)) bad('unknown-field', 'source.' + k, 'Unknown field "source.' + k + '"');
    }
    // game
    const g = rec.game;
    if (!isObj(g)) { bad('invalid-game', 'game', 'The game block is missing'); return; }
    for (const k of Object.keys(g)) if (!GAME_KEYS.has(k)) bad('unknown-field', 'game.' + k, 'Unknown field "game.' + k + '"');
    const F = FORMATS[g.formatId];
    if (!F) { bad('unsupported-format', 'game.formatId', 'Unknown table format "' + g.formatId + '" (' + Object.keys(FORMATS).join(', ') + ')'); return; }
    const tour = F.classification === 'tournament', n = F.maxSeats;
    if (g.classification !== F.classification) bad('invalid-game', 'game.classification', g.formatId + ' is a ' + F.classification + ' format, not "' + g.classification + '"');
    if (g.maxSeats !== n) bad('invalid-game', 'game.maxSeats', g.formatId + ' has ' + n + ' seats, not ' + g.maxSeats);
    const stakesOk = isInt(g.sb) && isInt(g.bb) && g.sb > 0 && g.bb >= g.sb && isNat(g.ante);
    if (!stakesOk) { bad('invalid-amount', 'game', 'Blinds and ante must be whole chips with 0 < sb <= bb and ante >= 0 (' + g.sb + '/' + g.bb + '/' + g.ante + ')'); return; }
    if (!ANTE_TYPES.includes(g.anteType)) bad('invalid-game', 'game.anteType', 'Ante type must be individual, big-blind or none (' + g.anteType + ')');
    else if (g.anteType === 'none' && g.ante !== 0) bad('invalid-game', 'game.ante', 'Ante type none needs ante 0');
    else if (g.anteType !== 'none' && g.ante === 0) bad('invalid-game', 'game.ante', 'Ante type ' + g.anteType + ' needs an ante above 0 (use none)');
    if (g.anteType === 'big-blind' && !tour) bad('invalid-game', 'game.anteType', 'The big-blind ante is a tournament setting');
    if (g.chipsPerBigBlind !== g.bb) bad('invalid-game', 'game.chipsPerBigBlind', 'chipsPerBigBlind must equal the big blind');
    if (!(g.level === null || (isInt(g.level) && g.level >= 1))) bad('invalid-game', 'game.level', 'The level is a number from 1 or null');
    if (g.straddle !== null && g.straddle !== undefined) {
      if (tour) bad('invalid-game', 'game.straddle', 'Tournaments have no straddle');
      else if (!isObj(g.straddle) || !isInt(g.straddle.amount) || g.straddle.amount < 2 * g.bb || g.straddle.amount > 10 * g.bb) bad('invalid-game', 'game.straddle', 'A straddle is {amount} from 2 to 10 big blinds');
    } else if (g.straddle === undefined) bad('invalid-game', 'game.straddle', 'game.straddle must be present ({amount} or null)');
    if (g.rake !== null && g.rake !== undefined) {
      const r = g.rake;
      if (tour) bad('invalid-game', 'game.rake', 'Tournaments have no rake');
      else if (!isObj(r) || typeof r.percent !== 'number' || !(r.percent > 0 && r.percent <= 10) || Math.abs(r.percent * 100 - Math.round(r.percent * 100)) > 1e-9 || !isNat(r.cap) || typeof r.noFlopNoDrop !== 'boolean'
        || (r.capsByPlayers !== undefined && r.capsByPlayers !== null && !isObj(r.capsByPlayers))) bad('invalid-game', 'game.rake', 'A rake is {percent (0..10, two decimals), cap (chips), noFlopNoDrop, capsByPlayers?}');
    } else if (g.rake === undefined) bad('invalid-game', 'game.rake', 'game.rake must be present ({percent, cap, noFlopNoDrop} or null)');
    if (!isInt(rec.hand) || rec.hand < 1) bad('invalid-hand', 'hand', 'The hand number is a whole number from 1');
    // players
    const P = rec.players;
    if (!Array.isArray(P) || P.length !== n) { bad('invalid-seats', 'players', g.formatId + ' needs one player entry per seat (' + n + ')'); return; }
    let playersOk = true;
    P.forEach((p, i) => {
      const at = 'players[' + i + ']';
      if (!isObj(p)) { bad('invalid-seats', at, 'Seat entry ' + i + ' is not an object'); playersOk = false; return; }
      if (p.seat !== i) { bad('invalid-seats', at + '.seat', 'Seats must be listed in order (entry ' + i + ' says seat ' + p.seat + ')'); playersOk = false; }
      for (const k of ['startStack', 'antePaid', 'blindPaid', 'stackAfterPosts']) if (!isNat(p[k])) { bad('invalid-amount', at + '.' + k, k + ' must be a whole number of chips, zero or more (' + p[k] + ')'); playersOk = false; }
      if (typeof p.dealtIn !== 'boolean') { bad('invalid-seats', at + '.dealtIn', 'dealtIn must be true or false'); playersOk = false; }
      if (!Array.isArray(p.holeCards)) { bad('invalid-card', at + '.holeCards', 'holeCards must be a list'); playersOk = false; }
      for (const k of Object.keys(p)) if (!S.children.players.each.order.includes(k)) bad('unknown-field', at + '.' + k, 'Unknown field "' + k + '"');
    });
    if (!playersOk) return;
    P.forEach((p, i) => {
      const at = 'players[' + i + ']';
      if (typeof p.startStackBB !== 'number' || Math.abs(p.startStackBB - p.startStack / g.bb) > 1e-3) bad('invalid-amount', at + '.startStackBB', 'startStackBB must be startStack / bb');
      if (tour && p.dealtIn !== (p.startStack > 0)) bad('invalid-seats', at + '.dealtIn', 'In a tournament exactly the seats with chips are dealt in');
      if (!tour && p.dealtIn && p.startStack === 0) bad('invalid-seats', at + '.dealtIn', 'A seat without chips cannot be dealt in');
      if (p.dealtIn) {
        if (p.holeCards.length !== 2 || !p.holeCards.every(isCard)) bad('invalid-card', at + '.holeCards', 'A dealt-in seat holds two valid cards (' + JSON.stringify(p.holeCards) + ')');
        if (p.antePaid + p.blindPaid + p.stackAfterPosts !== p.startStack) bad('invalid-amount', at, 'antePaid + blindPaid + stackAfterPosts must equal startStack');
        if (typeof p.position !== 'string') bad('invalid-seats', at + '.position', 'A dealt-in seat has a position');
      } else {
        if (p.holeCards.length !== 0) bad('invalid-card', at + '.holeCards', 'A seat that is not dealt in holds no cards');
        if (p.antePaid !== 0 || p.blindPaid !== 0 || p.stackAfterPosts !== p.startStack) bad('invalid-amount', at, 'A seat that is not dealt in posts nothing');
        if (p.position !== null) bad('invalid-seats', at + '.position', 'A seat that is not dealt in has no position (null)');
      }
    });
    const dealt = P.filter((p) => p.dealtIn).map((p) => p.seat);
    if (g.dealtIn !== dealt.length) bad('invalid-seats', 'game.dealtIn', 'game.dealtIn ' + g.dealtIn + ' but ' + dealt.length + ' seats are dealt in');
    if (dealt.length < 2) { bad('invalid-seats', 'players', 'At least two players must be dealt in'); return; }
    // button, blinds, positions (position-map.js rules)
    let asg = null;
    try { asg = PM.assign(P.map((p) => ({ seatId: p.seat, status: p.dealtIn ? 'active' : p.startStack > 0 ? 'sitting-out' : 'eliminated' })), rec.button); }
    catch (e) { bad('invalid-button', 'button', 'Button ' + rec.button + ': ' + e.message); }
    if (asg) {
      if (rec.sbSeat !== asg.sbSeat) bad('invalid-blind-seat', 'sbSeat', 'The small blind is seat ' + asg.sbSeat + ' (button ' + rec.button + '), not ' + rec.sbSeat);
      if (rec.bbSeat !== asg.bbSeat) bad('invalid-blind-seat', 'bbSeat', 'The big blind is seat ' + asg.bbSeat + ' (button ' + rec.button + '), not ' + rec.bbSeat);
      for (const i of dealt) if (P[i].position !== asg.positionOf[i]) bad('invalid-position', 'players[' + i + '].position', 'Seat ' + i + ' is ' + asg.positionOf[i] + ', not ' + P[i].position);
    }
    // forced bets (ante first, then the blinds; the big-blind ante after the big blind; the straddle last)
    const st = (i) => P[i].startStack, indiv = g.anteType === 'individual' ? g.ante : 0;
    for (const i of dealt) if (g.anteType !== 'big-blind' && P[i].antePaid !== Math.min(indiv, st(i))) bad('invalid-forced-bet', 'players[' + i + '].antePaid', 'Seat ' + i + ' posts an ante of ' + Math.min(indiv, st(i)) + ', not ' + P[i].antePaid);
    if (asg && isInt(rec.straddleSeat)) {
      const afterAnte = (i) => st(i) - (g.anteType === 'individual' ? Math.min(indiv, st(i)) : 0);
      const wantBlind = (i) => (i === asg.sbSeat ? Math.min(g.sb, afterAnte(i)) : i === asg.bbSeat ? Math.min(g.bb, afterAnte(i)) : 0);
      for (const i of dealt) if (i !== rec.straddleSeat && P[i].blindPaid !== wantBlind(i)) bad('invalid-forced-bet', 'players[' + i + '].blindPaid', 'Seat ' + i + ' posts a blind of ' + wantBlind(i) + ', not ' + P[i].blindPaid);
      if (g.anteType === 'big-blind') {
        const bb = asg.bbSeat, want = Math.min(g.ante, st(bb) - wantBlind(bb));
        for (const i of dealt) if (i !== bb && P[i].antePaid !== 0) bad('invalid-forced-bet', 'players[' + i + '].antePaid', 'With a big-blind ante only the big blind pays an ante');
        if (P[bb].antePaid !== want) bad('invalid-forced-bet', 'players[' + bb + '].antePaid', 'The big blind pays a big-blind ante of ' + want + ', not ' + P[bb].antePaid);
        if (!isObj(rec.bbAnte) || rec.bbAnte.seat !== bb || rec.bbAnte.paid !== want) bad('invalid-forced-bet', 'bbAnte', 'bbAnte must be {seat: ' + bb + ', paid: ' + want + '}');
      } else if (rec.bbAnte !== null) bad('invalid-forced-bet', 'bbAnte', 'bbAnte is null unless the ante type is big-blind');
      // straddle: the first seat after the big blind, four or more dealt in, more than the straddle behind after the ante
      const utg = asg.preflopOrder[0], sAmt = g.straddle ? g.straddle.amount : 0;
      const mayStraddle = sAmt > 0 && dealt.length >= 4 && afterAnte(utg) > sAmt;
      if (rec.straddleSeat === -1) { if (mayStraddle) bad('invalid-forced-bet', 'straddleSeat', 'Seat ' + utg + ' posts the straddle'); }
      else if (rec.straddleSeat !== utg || !mayStraddle) bad('invalid-forced-bet', 'straddleSeat', 'Seat ' + rec.straddleSeat + ' cannot be the straddler');
      else if (P[utg].blindPaid !== sAmt) bad('invalid-forced-bet', 'players[' + utg + '].blindPaid', 'The straddler posts ' + sAmt);
    } else bad('invalid-forced-bet', 'straddleSeat', 'straddleSeat must be a seat or -1');
    const opening = P.reduce((a, p) => a + p.antePaid + p.blindPaid, 0);
    if (rec.openingPot !== opening) bad('invalid-amount', 'openingPot', 'The opening pot is the sum of the forced bets (' + opening + '), not ' + rec.openingPot);
    if (!(rec.firstActor === -1 || dealt.includes(rec.firstActor))) bad('invalid-seats', 'firstActor', 'The first actor must be a dealt-in seat or -1');
    else if (rec.firstActorPosition !== (rec.firstActor === -1 ? null : P[rec.firstActor].position)) bad('invalid-position', 'firstActorPosition', 'firstActorPosition does not match the first actor');
    // cards
    const board = rec.board;
    if (!Array.isArray(board) || ![0, 3, 4, 5].includes(board.length) || !board.every(isCard)) { bad('invalid-card', 'board', 'The board is 0, 3, 4 or 5 valid cards'); return; }
    const all = board.concat(...dealt.map((i) => P[i].holeCards));
    if (!cardsUnique(all)) bad('duplicate-card', 'board', 'Every card appears at most once (hole cards and board)');
    // actions
    const A = rec.actions;
    if (!Array.isArray(A) || A.length > LIMITS.maxActions) { bad('invalid-action', 'actions', 'actions must be a list of at most ' + LIMITS.maxActions); return; }
    let lastStreet = 0;
    A.forEach((a, k) => {
      const at = 'actions[' + k + ']';
      if (!isObj(a)) { bad('invalid-action', at, 'An action is an object'); return; }
      for (const key of Object.keys(a)) if (!S.children.actions.each.order.includes(key)) bad('unknown-field', at + '.' + key, 'Unknown field "' + key + '"');
      if (a.i !== k) bad('invalid-action', at + '.i', 'Action ' + k + ' has index ' + a.i);
      const si = STREETS.indexOf(a.street);
      if (si < 0) { bad('invalid-action', at + '.street', 'Unknown street "' + a.street + '"'); return; }
      if (si < lastStreet) bad('invalid-action', at + '.street', 'Streets go forward only'); lastStreet = Math.max(lastStreet, si);
      if (!Array.isArray(a.board) || a.board.length !== BOARD_LEN[a.street] || board.length < a.board.length || a.board.some((c, j) => c !== board[j])) bad('invalid-action', at + '.board', 'The board of a ' + a.street + ' action is the first ' + BOARD_LEN[a.street] + ' cards of the hand\'s board');
      if (!dealt.includes(a.seat)) { bad('invalid-action', at + '.seat', 'Seat ' + a.seat + ' is not dealt in'); return; }
      if (a.position !== P[a.seat].position) bad('invalid-position', at + '.position', 'Seat ' + a.seat + ' is ' + P[a.seat].position);
      if (!ACTION_TYPES.includes(a.type)) { bad('invalid-action', at + '.type', 'Unknown action "' + a.type + '"'); return; }
      if (a.type === 'raise' ? !(isInt(a.to) && a.to > 0) : a.to !== null) bad('invalid-amount', at + '.to', a.type === 'raise' ? 'A raise has a whole-chip amount TO' : 'Only a raise has an amount (to: null)');
      if (!isNat(a.added)) bad('invalid-amount', at + '.added', 'added must be a whole number of chips');
      if (typeof a.allIn !== 'boolean') bad('invalid-action', at + '.allIn', 'allIn must be true or false');
      if (!checkBefore(a.before, at + '.before', bad) || !isNat(a.added)) return;
      const b = a.before;
      if ((a.type === 'fold' || a.type === 'check') && a.added !== 0) bad('inconsistent-action', at + '.added', 'A ' + a.type + ' adds nothing');
      if (a.type === 'check' && !b.canCheck) bad('inconsistent-action', at, 'A check facing a bet');
      if (a.type === 'fold' && b.canCheck) bad('inconsistent-action', at, 'A fold when checking is free is not a recorded action');
      if (a.type === 'call' && (b.toCall === 0 || a.added !== b.callAmount)) bad('inconsistent-action', at, 'A call adds callAmount and needs something to call');
      if (a.type === 'raise' && isInt(a.to)) {
        if (!b.canRaise) bad('inconsistent-action', at, 'A raise when raising was not offered');
        if (!(a.to > b.currentBet && a.to <= b.maxRaiseTo && (a.to >= b.minRaiseTo || a.to === b.maxRaiseTo))) bad('inconsistent-action', at + '.to', 'Raise to ' + a.to + ' is outside the offered limits');
        if (a.added !== a.to - b.bet) bad('inconsistent-action', at + '.added', 'A raise adds to - bet');
      }
      if (typeof a.allIn === 'boolean' && a.allIn !== (a.type !== 'fold' && b.stack - a.added === 0)) bad('inconsistent-action', at + '.allIn', 'allIn must say whether the action put every chip in');
    });
    if (A.length && isObj(A[0]) && rec.firstActor !== A[0].seat) bad('invalid-action', 'actions[0].seat', 'The first action is by the first actor (' + rec.firstActor + ')');
    // pending decision (unfinished record) and result
    const R = rec.result;
    if (rec.pendingDecision !== undefined) {
      const d = rec.pendingDecision;
      if (R !== null) bad('invalid-result', 'pendingDecision', 'Only an unfinished record (result null) has a pending decision');
      else if (!isObj(d) || !dealt.includes(d.seat) || d.position !== P[d.seat].position || !STREETS.includes(d.street) || !Array.isArray(d.board) || d.board.length !== BOARD_LEN[d.street] || d.board.some((c, j) => c !== board[j])) bad('invalid-action', 'pendingDecision', 'pendingDecision is {seat, position, street, board, before} of a dealt-in seat');
      else checkBefore(d.before, 'pendingDecision.before', bad);
    }
    if (R === null) { /* unfinished: nothing more to check */ }
    else if (!isObj(R)) bad('invalid-result', 'result', 'result must be an object or null (unfinished hand)');
    else {
      const arr = (x) => Array.isArray(x) && x.length === n && x.every(isInt);
      if (typeof R.showdown !== 'boolean') bad('invalid-result', 'result.showdown', 'showdown must be true or false');
      if (!Array.isArray(R.contesting) || !R.contesting.every((x) => dealt.includes(x))) bad('invalid-result', 'result.contesting', 'contesting lists dealt-in seats');
      if (!arr(R.awards) || !R.awards.every((x) => x >= 0)) bad('invalid-amount', 'result.awards', 'awards: one whole chip amount per seat');
      if (!arr(R.finalStacks) || !R.finalStacks.every((x) => x >= 0)) bad('invalid-amount', 'result.finalStacks', 'finalStacks: one whole chip amount per seat');
      if (!arr(R.net)) bad('invalid-amount', 'result.net', 'net: one whole chip amount per seat');
      if (R.rake !== undefined && !(isNat(R.rake) && !tour)) bad('invalid-amount', 'result.rake', 'A rake is a whole chip amount, cash games only');
      if (!isObj(R.shownCards)) bad('invalid-result', 'result.shownCards', 'shownCards maps seats to their cards');
      else for (const [k, v] of Object.entries(R.shownCards)) { const i = Number(k); if (!dealt.includes(i) || !Array.isArray(v) || v.join() !== P[i].holeCards.join()) bad('invalid-card', 'result.shownCards.' + k, 'Shown cards must be the seat\'s hole cards'); }
      if (R.showdown && board.length !== 5) bad('invalid-result', 'board', 'A showdown has a complete board');
      if (arr(R.finalStacks) && arr(R.net)) {
        R.net.forEach((x, i) => { if (x !== R.finalStacks[i] - P[i].startStack) bad('invalid-amount', 'result.net[' + i + ']', 'net must be finalStacks - startStack'); });
        const before = P.reduce((a, p) => a + p.startStack, 0), after = R.finalStacks.reduce((a, b) => a + b, 0) + (isNat(R.rake) ? R.rake : 0);
        if (before !== after) bad('invalid-amount', 'result.finalStacks', 'Chips are not conserved (' + before + ' before, ' + after + ' after with the rake)');
        P.forEach((p, i) => { if (!p.dealtIn && R.finalStacks[i] !== p.startStack) bad('invalid-amount', 'result.finalStacks[' + i + ']', 'A seat that is not dealt in keeps its stack'); });
      }
    }
    // tournament context (ICM inputs)
    const C = rec.tournamentContext;
    if (C !== undefined && C !== null) {
      if (!tour) bad('invalid-context', 'tournamentContext', 'A tournament context belongs to a tournament hand');
      else if (!isObj(C)) bad('invalid-context', 'tournamentContext', 'tournamentContext is an object');
      else {
        for (const k of Object.keys(C)) if (!['payouts', 'playersLeft', 'otherStacks'].includes(k)) bad('unknown-field', 'tournamentContext.' + k, 'Unknown field "' + k + '"');
        if (!Array.isArray(C.payouts) || !C.payouts.length || C.payouts.length > 1000 || !C.payouts.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0) || !C.payouts.some((x) => x > 0)) bad('invalid-context', 'tournamentContext.payouts', 'payouts: a list of prizes (chips or fractions, 1st first), each zero or more, at least one above zero');
        else if (C.payouts.some((x, i) => i > 0 && x > C.payouts[i - 1])) bad('invalid-context', 'tournamentContext.payouts', 'payouts never increase from 1st place down');
        const others = C.otherStacks === undefined ? [] : C.otherStacks;
        if (!Array.isArray(others) || !others.every((x) => isInt(x) && x > 0)) bad('invalid-context', 'tournamentContext.otherStacks', 'otherStacks: chips of the players at other tables (each above zero)');
        if (!isInt(C.playersLeft) || C.playersLeft < dealt.length) bad('invalid-context', 'tournamentContext.playersLeft', 'playersLeft is at least the players dealt in (' + dealt.length + ')');
        else if (Array.isArray(others) && C.playersLeft !== dealt.length + others.length) bad('invalid-context', 'tournamentContext.playersLeft', 'playersLeft must be the players dealt in (' + dealt.length + ') plus the players at other tables (' + others.length + ')');
      }
    }
    if (rec.replayCheck !== undefined && !(isObj(rec.replayCheck) && typeof rec.replayCheck.ok === 'boolean' && Array.isArray(rec.replayCheck.problems))) bad('invalid-replay-check', 'replayCheck', 'replayCheck is {ok, problems[]}');
  }

  // ------------------------------------------------------------------ JSONL
  /**
   * Parse JSONL text. Returns { records, lines, errors: [{line, message}] }: records are the valid records (each validated unless
   * opts.validate === false), lines[i] is the 1-based line of records[i]. Blank lines are skipped. Never throws.
   */
  function parseJsonl(text, opts = {}) {
    const records = [], lines = [], errors = [], max = isInt(opts.maxRecords) && opts.maxRecords > 0 ? opts.maxRecords : LIMITS.maxRecords;
    if (typeof text !== 'string') { errors.push({ line: 0, message: 'The input is not text' }); return { records, lines, errors }; }
    if (text.length > LIMITS.maxText) { errors.push({ line: 0, message: 'The input is larger than ' + LIMITS.maxText + ' characters' }); return { records, lines, errors }; }
    const parts = text.split('\n');
    for (let i = 0; i < parts.length; i++) {
      const line = parts[i].replace(/\r$/, ''), no = i + 1;
      if (!line.trim()) continue;
      if (records.length >= max) { errors.push({ line: no, message: 'More than ' + max + ' records; the rest is not read' }); break; }
      if (line.length > LIMITS.maxLineChars) { errors.push({ line: no, message: 'Line longer than ' + LIMITS.maxLineChars + ' characters' }); continue; }
      let obj;
      try { obj = JSON.parse(line); } catch (e) { errors.push({ line: no, message: 'Not valid JSON: ' + e.message }); continue; }
      if (opts.validate !== false) {
        const v = validate(obj);
        if (!v.ok) { errors.push({ line: no, message: 'Invalid recorded hand: ' + v.errors.slice(0, 3).map((x) => x.code + ' (' + x.field + '): ' + x.message).join('; ') + (v.errors.length > 3 ? '; and ' + (v.errors.length - 3) + ' more' : ''), errors: v.errors }); continue; }
      }
      records.push(obj); lines.push(no);
    }
    return { records, lines, errors };
  }

  return Object.freeze({ FORMAT, VERSION, WORKBENCH, RANKS, SUITS, STREETS, BOARD_LEN, ACTION_TYPES, ANTE_TYPES, FORMATS, LIMITS,
    cardToString, cardFromString, isCard, cardsUnique, dealFromRngState, sha256Hex, canonical, toLine, toJsonl, recordSha256, recordKey, validate, parseJsonl });
});
