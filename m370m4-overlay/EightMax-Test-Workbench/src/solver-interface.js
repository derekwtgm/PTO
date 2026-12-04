/* EightMax Test Workbench 0.37.0 Milestone 4: the standardised solver interface, version 1.0 (SPECIFICATION + VALIDATORS ONLY).
 *
 * The interface a future milestone will use between the Workbench and any solver engine (an adapter translates it to the engine's own
 * protocol). It is defined in the Workbench's own terms - game configuration, seats and positions in preflop order, stacks and amounts in
 * big blinds, cards as two-character strings - and is independent of screen capture, table recognition and mouse input: a request is built
 * from a game situation, never from pixels, and a response is a strategy, never a click.
 *
 * Messages (docs/SOLVER-INTERFACE-0.37.0-M4.md describes every field):
 *   capabilities       an engine adapter states its identity, the interface versions it speaks and its capabilities (engine-compat ids)
 *   negotiation        the Workbench's offer meets the capabilities: common interface version, agreed and refused capabilities
 *   strategy-request   game config, positions, stacks, pot, hole cards, board, action history, legal actions, bet sizing, what is wanted
 *   strategy-response  one frequency (and optionally an EV) per legal action, its source, warnings
 *   error              a code from ERROR_CODES, a message, whether retrying can help
 *
 * Versioning: interfaceVersion "MAJOR.MINOR". A different MAJOR is refused (unsupported-interface-version). A higher MINOR of the same
 * major is accepted: unknown fields are ignored and listed in the validation warnings (forward compatibility, tested with synthetic 1.1
 * fixtures).
 *
 * MILESTONE 4 STATUS: specification, validators, negotiation and an OFFLINE responder that answers only from an imported study result whose
 * decision matches the request exactly (otherwise error no-strategy-available - nothing is approximated). Nothing here is called by gameplay,
 * capture or input code (isolation test), and no engine is started.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./position-map.js'), require('./engine-compat.js'));
  else root.WorkbenchSolverInterface = factory(root.WorkbenchPositions, root.WorkbenchEngineCompat);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (PM, EC) {
  'use strict';

  const INTERFACE = 'eightmax-workbench-solver-interface';
  const VERSION = '1.0', SUPPORTED_MAJOR = 1;
  const MESSAGE_TYPES = Object.freeze(['capabilities', 'negotiation', 'strategy-request', 'strategy-response', 'error']);
  const ERROR_CODES = Object.freeze({
    'invalid-request': 'The request is malformed or inconsistent (the validation errors say why)',
    'unsupported-interface-version': 'The interface major version is not spoken by the other side',
    'unsupported-capability': 'The request needs a capability the engine does not have',
    'unsupported-game-format': 'The engine does not support the game format of the request',
    'illegal-action-set': 'The legal actions do not fit the situation',
    'no-strategy-available': 'No strategy exists for this exact situation; nothing is approximated in its place',
    'engine-unavailable': 'The engine is not installed, not verified or not running',
    'native-decision-execution-disabled': 'Decision execution is disabled in this release',
    timeout: 'The engine did not answer within the deadline',
    'internal-error': 'The engine or adapter failed',
  });
  const ACTION_KINDS = Object.freeze(['fold', 'check', 'call', 'bet', 'raise', 'all-in']);
  const STREETS = Object.freeze({ preflop: 0, flop: 3, turn: 4, river: 5 });
  const FORMAT_IDS = Object.freeze(['tournament-6max', 'tournament-8max', 'cash-6max', 'cash-8max']);
  const PAYOFFS = Object.freeze(['chip-ev', 'icm', 'satellite', 'bounty', 'cash']);
  const EPS = 1e-9, FREQ_TOL = 1e-6;
  const RANKS = '23456789TJQKA', SUITS = 'cdhs';
  const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
  const cardOk = (s) => typeof s === 'string' && s.length === 2 && RANKS.includes(s[0]) && SUITS.includes(s[1]);

  function parseVersion(v) { const m = /^(\d+)\.(\d+)$/.exec(String(v || '')); return m ? { major: Number(m[1]), minor: Number(m[2]) } : null; }
  function versionCheck(msg) {
    const v = parseVersion(msg && msg.interfaceVersion);
    if (!v) return { ok: false, code: 'invalid-request', message: 'interfaceVersion "' + (msg && msg.interfaceVersion) + '" is not MAJOR.MINOR' };
    if (v.major !== SUPPORTED_MAJOR) return { ok: false, code: 'unsupported-interface-version', message: 'Interface version ' + msg.interfaceVersion + ' is not supported (this Workbench speaks ' + SUPPORTED_MAJOR + '.x)' };
    return { ok: true, version: v, newerMinor: v.minor > parseVersion(VERSION).minor };
  }
  function unknownFields(obj, known, where, warnings, newer) {
    for (const k of Object.keys(obj || {})) if (!known.includes(k)) warnings.push({ code: newer ? 'ignored-field-newer-minor' : 'unknown-field', field: where + k, message: (newer ? 'Ignored (from a newer minor version): ' : 'Unknown field: ') + where + k });
  }

  const REQUEST_FIELDS = ['interface', 'type', 'interfaceVersion', 'requestId', 'game', 'seats', 'hand', 'pot', 'history', 'legalActions', 'betSizing', 'want', 'deadlineMs', 'context'];
  const GAME_FIELDS = ['formatId', 'classification', 'players', 'blinds', 'ante', 'payoff', 'rake', 'straddle', 'unit'];

  /** Validate a strategy request. Returns { ok, errors: [{code, field, message}], warnings, version }. Never throws. */
  function validateRequest(req) {
    const errors = [], warnings = [], bad = (field, message, code = 'invalid-request') => errors.push({ code, field, message });
    if (!req || typeof req !== 'object' || Array.isArray(req)) { bad('', 'A request must be an object'); return { ok: false, errors, warnings }; }
    const vc = versionCheck(req); if (!vc.ok) { errors.push({ code: vc.code, field: 'interfaceVersion', message: vc.message }); return { ok: false, errors, warnings }; }
    if (req.interface !== INTERFACE) bad('interface', 'interface must be "' + INTERFACE + '"');
    if (req.type !== 'strategy-request') bad('type', 'type must be "strategy-request"');
    if (typeof req.requestId !== 'string' || !/^[A-Za-z0-9._:\-]{1,80}$/.test(req.requestId)) bad('requestId', 'requestId must be 1-80 letters, digits or ._:-');
    unknownFields(req, REQUEST_FIELDS, '', warnings, vc.newerMinor);
    const g = req.game || {};
    if (!req.game || typeof req.game !== 'object') { bad('game', 'game is required'); return { ok: false, errors, warnings }; }
    unknownFields(g, GAME_FIELDS, 'game.', warnings, vc.newerMinor);
    if (!FORMAT_IDS.includes(g.formatId)) bad('game.formatId', 'Unknown game format "' + g.formatId + '"', 'unsupported-game-format');
    const cash = String(g.formatId || '').startsWith('cash'), max = /6max/.test(g.formatId) ? 6 : 8;
    if (g.classification !== (cash ? 'cash' : 'tournament')) bad('game.classification', 'classification must be ' + (cash ? 'cash' : 'tournament') + ' for ' + g.formatId);
    if (g.unit !== undefined && g.unit !== 'BB') bad('game.unit', 'Amounts are in big blinds (unit "BB")');
    const n = g.players; if (!(Number.isInteger(n) && n >= 2 && n <= max)) bad('game.players', 'players must be 2..' + max + ' for ' + g.formatId);
    const bl = g.blinds || {}; if (!(isNum(bl.small) && bl.small > 0 && bl.big === 1 && bl.small <= 1)) bad('game.blinds', 'blinds must be { small: 0 < s <= 1, big: 1 } (big blinds)');
    const an = g.ante || { type: 'none' };
    if (!['none', 'individual', 'big-blind'].includes(an.type)) bad('game.ante.type', 'ante.type must be none, individual or big-blind');
    else if (an.type !== 'none' && !(isNum(an.amount) && an.amount > 0 && an.amount <= (an.type === 'big-blind' ? 2 : 1))) bad('game.ante.amount', 'An ante needs a positive amount in BB (individual at most 1, big-blind ante at most 2)');
    const pay = g.payoff || {}; if (!PAYOFFS.includes(pay.model)) bad('game.payoff.model', 'payoff.model must be one of ' + PAYOFFS.join(', '));
    else { if (cash && pay.model !== 'cash') bad('game.payoff.model', 'Cash games use payoff model "cash"'); if (!cash && pay.model === 'cash') bad('game.payoff.model', 'Tournaments cannot use payoff model "cash"');
      if (['icm', 'satellite', 'bounty'].includes(pay.model) && !(Array.isArray(pay.payouts) && pay.payouts.length && pay.payouts.every((x) => isNum(x) && x >= 0))) bad('game.payoff.payouts', pay.model + ' needs payouts'); }
    if (g.rake !== undefined && g.rake !== null) { if (!cash) bad('game.rake', 'Tournaments have no rake'); else { const r = g.rake; if (!(isNum(r.percent) && r.percent > 0 && r.percent <= 25)) bad('game.rake.percent', 'rake.percent must be 0 < p <= 25'); if (r.capBB !== undefined && !(isNum(r.capBB) && r.capBB >= 0)) bad('game.rake.capBB', 'rake.capBB must be >= 0'); if (r.noFlopNoDrop !== undefined && typeof r.noFlopNoDrop !== 'boolean') bad('game.rake.noFlopNoDrop', 'boolean'); } }
    if (g.straddle !== undefined && g.straddle !== null) { if (!cash) bad('game.straddle', 'Tournaments have no straddle'); else if (g.straddle.type !== 'utg-live' || !(isNum(g.straddle.amountBB) && g.straddle.amountBB >= 2)) bad('game.straddle', 'straddle must be { type: "utg-live", amountBB >= 2 }'); }
    // seats and positions (preflop order, Workbench labels)
    const seats = req.seats;
    if (!Array.isArray(seats) || seats.length !== n) { bad('seats', 'seats must list the ' + n + ' players dealt in, in preflop order'); return { ok: !errors.length, errors, warnings, version: req.interfaceVersion }; }
    let labels = null; try { labels = PM.labelsFor(n); } catch (e) { bad('game.players', e.message); }
    seats.forEach((s, i) => { if (!s || typeof s !== 'object') { bad('seats[' + i + ']', 'seat entry required'); return; }
      if (labels && s.position !== labels[i]) bad('seats[' + i + '].position', 'Position ' + i + ' of ' + n + ' players is ' + labels[i] + ', got "' + s.position + '"');
      // a folded seat's stack may be null ("not known") when the payoff does not depend on it (chip EV, cash); never invented
      if (s.stackBB === null && s.status === 'folded' && ['chip-ev', 'cash'].includes(pay.model)) { /* allowed */ }
      else if (!(isNum(s.stackBB) && s.stackBB >= 0)) bad('seats[' + i + '].stackBB', 'stackBB must be >= 0 (chips behind at the decision)' + (s.status === 'folded' ? '; null is allowed for a folded seat only with chip-ev or cash payoffs' : ''));
      if (!(isNum(s.committedBB) && s.committedBB >= 0)) bad('seats[' + i + '].committedBB', 'committedBB must be >= 0 (put in on this street)');
      if (!['active', 'folded', 'all-in'].includes(s.status)) bad('seats[' + i + '].status', 'status must be active, folded or all-in');
      if (s.status === 'all-in' && s.stackBB > EPS) bad('seats[' + i + ']', 'An all-in seat has no chips behind'); });
    // hand and board
    const h = req.hand || {};
    if (!(Number.isInteger(h.heroIndex) && h.heroIndex >= 0 && h.heroIndex < n)) bad('hand.heroIndex', 'heroIndex is the hero\'s index in seats');
    else if (seats[h.heroIndex] && seats[h.heroIndex].status !== 'active') bad('hand.heroIndex', 'The hero must be an active seat to have a decision');
    const hole = h.holeCards, board = h.board;
    if (!Array.isArray(hole) || hole.length !== 2 || !hole.every(cardOk)) bad('hand.holeCards', 'holeCards must be two cards like "As"');
    if (!Array.isArray(board) || !board.every(cardOk)) bad('hand.board', 'board must be a list of cards');
    if (!(h.street in STREETS)) bad('hand.street', 'street must be preflop, flop, turn or river');
    else if (Array.isArray(board) && board.length !== STREETS[h.street]) bad('hand.board', h.street + ' needs ' + STREETS[h.street] + ' board cards, got ' + board.length);
    if (Array.isArray(hole) && Array.isArray(board)) { const all = hole.concat(board); if (new Set(all).size !== all.length) bad('hand', 'A card appears twice among the hole cards and the board'); }
    // pot
    const pot = req.pot || {}, committed = seats.map((s) => s && s.committedBB || 0), maxC = Math.max(...committed), hero = seats[h.heroIndex] || {};
    if (!(isNum(pot.totalBB) && pot.totalBB > 0)) bad('pot.totalBB', 'pot.totalBB must be positive');
    else if (pot.totalBB + EPS < committed.reduce((a, x) => a + x, 0)) bad('pot.totalBB', 'The pot is smaller than this street\'s commitments');
    const toCall = maxC - (hero.committedBB || 0);
    if (!(isNum(pot.toCallBB) && Math.abs(pot.toCallBB - toCall) < 1e-6)) bad('pot.toCallBB', 'toCallBB must be ' + toCall + ' (largest commitment minus the hero\'s)');
    // history
    if (!Array.isArray(req.history)) bad('history', 'history must be a list (empty at the first decision)');
    else req.history.forEach((a, i) => { if (!a || !(a.street in STREETS) || !Number.isInteger(a.seatIndex) || a.seatIndex < 0 || a.seatIndex >= n || !ACTION_KINDS.includes(a.kind)) bad('history[' + i + ']', 'Each action is { street, seatIndex, kind (' + ACTION_KINDS.join('/') + '), toBB? }');
      else if (['bet', 'raise', 'call', 'all-in'].includes(a.kind) && !(isNum(a.toBB) && a.toBB > 0)) bad('history[' + i + '].toBB', a.kind + ' needs toBB'); });
    // legal actions
    const la = req.legalActions, stackCap = (hero.stackBB || 0) + (hero.committedBB || 0);
    if (!Array.isArray(la) || !la.length) bad('legalActions', 'At least one legal action is required', 'illegal-action-set');
    else {
      const ids = la.map((a) => a && a.id); if (new Set(ids).size !== ids.length || ids.some((x) => typeof x !== 'string' || !x)) bad('legalActions', 'Action ids must be unique strings', 'illegal-action-set');
      const facing = toCall > EPS;
      for (const [i, a] of la.entries()) {
        if (!a || !ACTION_KINDS.includes(a.kind)) { bad('legalActions[' + i + ']', 'kind must be one of ' + ACTION_KINDS.join(', '), 'illegal-action-set'); continue; }
        if (a.kind === 'fold' && !facing) bad('legalActions[' + i + ']', 'Fold is not offered when nothing is to be called', 'illegal-action-set');
        if (a.kind === 'check' && facing) bad('legalActions[' + i + ']', 'Check is not legal when facing a bet', 'illegal-action-set');
        if (a.kind === 'call' && (!facing || !(isNum(a.toBB) && Math.abs(a.toBB - Math.min(maxC, stackCap)) < 1e-6))) bad('legalActions[' + i + ']', 'A call needs a bet to call and toBB = min(price ' + maxC + ', stack ' + stackCap + ')', 'illegal-action-set');
        if (a.kind === 'bet' && facing) bad('legalActions[' + i + ']', 'A bet is not legal when facing a bet (it is a raise)', 'illegal-action-set');
        if (a.kind === 'raise' && !facing && h.street !== 'preflop') bad('legalActions[' + i + ']', 'A raise needs a bet to raise', 'illegal-action-set');
        if (['bet', 'raise'].includes(a.kind)) { const fixed = isNum(a.toBB), range = isNum(a.minToBB) && isNum(a.maxToBB);
          if (!fixed && !range) bad('legalActions[' + i + ']', a.kind + ' needs toBB, or minToBB and maxToBB', 'illegal-action-set');
          if (fixed && !(a.toBB > maxC + EPS && a.toBB <= stackCap + EPS)) bad('legalActions[' + i + '].toBB', a.kind + ' to ' + a.toBB + ' is outside (' + maxC + ', ' + stackCap + ']', 'illegal-action-set');
          if (range && !(a.minToBB > maxC + EPS && a.minToBB <= a.maxToBB && a.maxToBB <= stackCap + EPS)) bad('legalActions[' + i + ']', 'Invalid size range', 'illegal-action-set'); }
        if (a.kind === 'all-in' && !(isNum(a.toBB) && Math.abs(a.toBB - stackCap) < 1e-6)) bad('legalActions[' + i + '].toBB', 'All-in is to ' + stackCap, 'illegal-action-set');
      }
      if (facing && !la.some((a) => a && a.kind === 'fold')) warnings.push({ code: 'no-fold', field: 'legalActions', message: 'Facing a bet without fold among the legal actions' });
    }
    const bs = req.betSizing; if (bs !== undefined && !(bs && ['discrete', 'range'].includes(bs.mode))) bad('betSizing.mode', 'betSizing.mode must be discrete or range');
    if (bs && bs.mode === 'discrete' && Array.isArray(la) && la.some((a) => a && isNum(a.minToBB))) bad('betSizing', 'Discrete sizing cannot carry size ranges');
    const want = req.want || {}; if (typeof want.frequencies !== 'boolean' || (want.evs !== undefined && typeof want.evs !== 'boolean')) bad('want', 'want must be { frequencies: boolean, evs?: boolean }');
    if (req.context !== undefined && !(req.context && typeof req.context === 'object' && ['study', 'variant'].every((k) => req.context[k] === undefined || typeof req.context[k] === 'string'))) bad('context', 'context must be { study?: string, variant?: string } (selects an offline database entry)');
    if (req.deadlineMs !== undefined && !(Number.isInteger(req.deadlineMs) && req.deadlineMs >= 1 && req.deadlineMs <= 600000)) bad('deadlineMs', 'deadlineMs must be 1..600000');
    return { ok: errors.length === 0, errors, warnings, version: req.interfaceVersion };
  }

  /** The capabilities a request needs (engine-compat vocabulary). */
  function requiredCapabilities(req) {
    const g = req.game, need = ['format.' + g.formatId, 'players.' + g.players, 'stacks.any-depth', g.players === 2 ? 'strategy.heads-up' : 'strategy.multiway', req.hand.street === 'preflop' ? 'strategy.preflop' : 'strategy.postflop', 'output.action-frequencies'];
    if (new Set(req.seats.filter((s) => s.stackBB !== null).map((s) => s.stackBB + s.committedBB)).size > 1) need.push('stacks.unequal');
    if (g.ante && g.ante.type === 'individual') need.push('ante.individual'); if (g.ante && g.ante.type === 'big-blind') need.push('ante.big-blind');
    need.push({ 'chip-ev': 'payoff.chip-ev', icm: 'payoff.icm', satellite: 'payoff.satellite', bounty: 'payoff.bounty', cash: 'payoff.cash' }[g.payoff.model]);
    if (g.payoff.model === 'icm') need.push('strategy.icm'); if (g.classification === 'cash') need.push('strategy.cash');
    if (g.rake) { need.push('rake.percent'); if (g.rake.capBB > 0) need.push('rake.cap'); need.push(g.rake.noFlopNoDrop === false ? 'rake.no-flop-no-drop-optional' : 'rake.no-flop-no-drop'); }
    if (g.straddle) need.push(g.straddle.amountBB === 2 ? 'straddle.utg-live-2bb' : 'straddle.utg-live-other-amounts');
    if (req.want && req.want.evs) need.push('output.expected-values');
    return need;
  }

  /** An adapter's capabilities message from an engine profile. */
  function capabilitiesMessage(profile, versions = [VERSION]) {
    const caps = {}; for (const [k, v] of Object.entries(profile.capabilities || {})) caps[k] = v.status;
    return { interface: INTERFACE, type: 'capabilities', interfaceVersion: VERSION, supportedInterfaceVersions: versions.slice(), engine: { family: profile.engine.family, version: profile.engine.version, builds: profile.engine.builds.map((b) => b.build), profileId: profile.profileId }, capabilities: caps, decisionExecution: false };
  }
  function validateCapabilities(msg) {
    const errors = [], warnings = [], bad = (f, m) => errors.push({ code: 'invalid-request', field: f, message: m });
    const vc = versionCheck(msg); if (!vc.ok) return { ok: false, errors: [{ code: vc.code, field: 'interfaceVersion', message: vc.message }], warnings };
    if (msg.type !== 'capabilities') bad('type', 'type must be capabilities');
    if (!Array.isArray(msg.supportedInterfaceVersions) || !msg.supportedInterfaceVersions.every(parseVersion)) bad('supportedInterfaceVersions', 'A list of MAJOR.MINOR versions');
    if (!msg.engine || typeof msg.engine.version !== 'string') bad('engine', 'engine identity required');
    for (const [k, v] of Object.entries(msg.capabilities || {})) { if (!EC.STATUSES[v]) bad('capabilities.' + k, 'Unknown status ' + v); if (!EC.CAPABILITIES[k]) warnings.push({ code: 'unrecognised-capability', field: 'capabilities.' + k, message: 'Not in this Workbench\'s vocabulary; ignored' }); }
    if (msg.decisionExecution !== false) bad('decisionExecution', 'decisionExecution must be false in this release');
    return { ok: !errors.length, errors, warnings };
  }

  /**
   * Negotiate: the Workbench offers versions and the capabilities it needs; the engine's capabilities message answers. Returns
   * { ok, interfaceVersion, agreed: [ids], refused: [{id, status}], outOfScope: [ids], errors }. Capabilities count as agreed only when
   * the engine states 'supported'; 'supported-out-of-scope' is agreed but listed; anything else is refused.
   */
  function negotiate(offer, caps) {
    const v = validateCapabilities(caps); if (!v.ok) return { ok: false, errors: v.errors };
    const mine = (offer.interfaceVersions || [VERSION]).map(parseVersion).filter(Boolean), theirs = caps.supportedInterfaceVersions.map(parseVersion);
    const common = mine.filter((a) => theirs.some((b) => b.major === a.major)).map((a) => { const b = theirs.filter((x) => x.major === a.major).sort((x, y) => y.minor - x.minor)[0]; return { major: a.major, minor: Math.min(a.minor, b.minor) }; }).sort((x, y) => y.major - x.major || y.minor - x.minor)[0];
    if (!common) return { ok: false, errors: [{ code: 'unsupported-interface-version', message: 'No common interface major version (Workbench ' + (offer.interfaceVersions || [VERSION]).join(', ') + '; engine ' + caps.supportedInterfaceVersions.join(', ') + ')' }] };
    const agreed = [], refused = [], outOfScope = [];
    for (const id of offer.capabilities || []) { const s = caps.capabilities[id] || 'unknown'; if (s === 'supported') agreed.push(id); else if (s === 'supported-out-of-scope') { agreed.push(id); outOfScope.push(id); } else refused.push({ id, status: s }); }
    return { ok: refused.length === 0, interface: INTERFACE, type: 'negotiation', interfaceVersion: common.major + '.' + common.minor, agreed, refused, outOfScope, decisionExecution: false, errors: refused.map((r) => ({ code: 'unsupported-capability', message: r.id + ' is ' + r.status })) };
  }

  /** Validate a response against its request. Returns { ok, errors, warnings }. */
  function validateResponse(resp, req) {
    const errors = [], warnings = [], bad = (f, m, code = 'invalid-response') => errors.push({ code, field: f, message: m });
    if (!resp || typeof resp !== 'object') return { ok: false, errors: [{ code: 'invalid-response', field: '', message: 'A response must be an object' }], warnings };
    const vc = versionCheck(resp); if (!vc.ok) return { ok: false, errors: [{ code: vc.code, field: 'interfaceVersion', message: vc.message }], warnings };
    if (resp.requestId !== req.requestId) bad('requestId', 'The response answers ' + resp.requestId + ', not ' + req.requestId);
    if (resp.type === 'error') { if (!ERROR_CODES[resp.code]) bad('code', 'Unknown error code "' + resp.code + '"'); if (typeof resp.message !== 'string' || !resp.message) bad('message', 'An error needs a message'); if (typeof resp.retryable !== 'boolean') bad('retryable', 'retryable must be a boolean'); return { ok: !errors.length, errors, warnings, isError: true }; }
    if (resp.type !== 'strategy-response') bad('type', 'type must be strategy-response or error');
    unknownFields(resp, ['interface', 'type', 'interfaceVersion', 'requestId', 'engine', 'actions', 'source', 'warnings'], '', warnings, vc.newerMinor);
    const want = req.legalActions.map((a) => a.id), got = Array.isArray(resp.actions) ? resp.actions.map((a) => a && a.id) : [];
    if (want.slice().sort().join('|') !== got.slice().sort().join('|')) bad('actions', 'The response must give exactly the legal actions ' + want.join(', ') + ' (got ' + got.join(', ') + ')');
    if (Array.isArray(resp.actions)) {
      const f = resp.actions.map((a) => a.frequency); if (f.some((x) => !isNum(x) || x < -FREQ_TOL || x > 1 + FREQ_TOL)) bad('actions', 'Every frequency must be within 0..1');
      else if (Math.abs(f.reduce((a, x) => a + x, 0) - 1) > FREQ_TOL) bad('actions', 'Frequencies must sum to 1 (sum ' + f.reduce((a, x) => a + x, 0) + ')');
      for (const a of resp.actions) if (a.evBB !== undefined && a.evBB !== null && !isNum(a.evBB)) bad('actions', 'evBB must be a number or null');
      if (req.want && req.want.evs && resp.actions.some((a) => a.evBB === undefined)) bad('actions', 'EVs were requested: give evBB (null when unavailable)');
    }
    if (!resp.source || !['offline-database', 'solver'].includes(resp.source.kind)) bad('source.kind', 'source.kind must be offline-database or solver');
    else if (resp.source.approximated !== false) bad('source.approximated', 'source.approximated must be false: approximated strategies are not allowed in interface 1.x');
    return { ok: !errors.length, errors, warnings };
  }

  function error(req, code, message, retryable = false) { return { interface: INTERFACE, type: 'error', interfaceVersion: VERSION, requestId: req && typeof req.requestId === 'string' ? req.requestId : null, code, message, retryable }; }

  /**
   * Build a request from a study-result decision (strategy-import.js inspection, one variant). Used to validate the interface with real
   * offline fixtures: the request expresses the engine's own situation in the interface's terms.
   */
  function requestFromStudyResult(ins, variantName) {
    const v = ins.content.variants.find((x) => x.name === variantName) || ins.content.variants[0], d = v.decision, g = ins.game;
    const fail = (m) => { throw new EC.CompatError('not-expressible', 'Study ' + (ins.content.fixtureId || '') + ' ' + v.name + ': ' + m); };
    const com = d.committedBB || [], beh = d.behindBB || [], k = beh.length, heroIdx = d.seat;
    if (!k || com.length !== k) fail('no stack or commitment lists');
    const keys = g.stacksBB ? Object.keys(g.stacksBB) : [], known = (nm) => PM.labelsFor(8).includes(nm) || nm === 'MP';
    const names = keys.length === k ? keys.slice() : d.street === 'preflop' && keys.length > k ? keys.slice(keys.length - k) : fail('the study seats cannot be named');
    if (names[heroIdx] !== d.seatName) fail('hero seat name ' + d.seatName + ' does not match ' + names[heroIdx]);
    for (const a of d.history || []) if (a.seatName && names[a.seat] !== a.seatName) fail('history seat ' + a.seat + ' is ' + a.seatName + ', not ' + names[a.seat]);
    // the table: every player dealt in, in preflop order, with Workbench labels
    let n, tablePos, studyToTable;
    if (names.every(known)) {
      n = g.table && Number.isInteger(g.table.players) ? g.table.players : keys.length;
      tablePos = keys.length === n ? keys.slice() : PM.labelsFor(n);
      if (keys.length === n && !keys.every(known)) fail('position names');
      studyToTable = names.map((nm) => tablePos.indexOf(nm));
      if (studyToTable.some((x) => x < 0)) fail('position ' + names.find((nm) => !tablePos.includes(nm)) + ' is not at a ' + n + '-player table');
    } else if (k === 2) { n = 2; tablePos = null; studyToTable = d.street === 'preflop' ? [0, 1] : [1, 0]; }   // generic names: heads-up, postflop first actor is the big blind
    else fail('generic seat names with ' + k + ' seats');
    const labels = PM.labelsFor(n), board = Array.isArray(d.board) && d.board.length ? d.board.map((c) => RANKS[c >> 2] + SUITS[c & 3]) : (g.board && !/none/i.test(g.board) ? g.board.split(/\s+/) : []);
    const util = (v.utility && v.utility.model) || g.utility, model = util === 'chip' ? 'chip-ev' : util === 'icm' ? 'icm' : /sat/.test(util || '') ? 'satellite' : /tour|bounty|pko|fgs/.test(util || '') ? 'bounty' : util;
    const folded = new Set((d.history || []).filter((a) => /fold/i.test(a.action)).map((a) => a.seat));
    const seats = labels.map((p, t) => { const si = studyToTable.indexOf(t);
      if (si >= 0) return { position: p, stackBB: beh[si], committedBB: com[si], status: folded.has(si) ? 'folded' : beh[si] === 0 && si !== heroIdx ? 'all-in' : 'active' };
      const nm = tablePos ? tablePos[t] : null, st = nm && g.stacksBB && isNum(g.stacksBB[nm]) ? g.stacksBB[nm] - (g.table && g.table.antePerPlayer || 0) : null;
      return { position: p, stackBB: st === null ? null : Math.round(st * 1e9) / 1e9, committedBB: 0, status: 'folded' }; });
    const maxC = Math.max(...com), cap = beh[heroIdx] + com[heroIdx], hero = studyToTable[heroIdx];
    const kindOf = (a) => /^fold/i.test(a.name) ? 'fold' : /^check/i.test(a.name) ? 'check' : /^call/i.test(a.name) ? 'call' : /all-in/i.test(a.name) || Math.abs(a.to - cap) < 1e-9 ? 'all-in' : maxC > com[heroIdx] + 1e-9 || d.street === 'preflop' ? 'raise' : 'bet';
    const histKind = (s) => /fold/i.test(s) ? 'fold' : /all-in/i.test(s) ? 'all-in' : /call/i.test(s) ? 'call' : /check/i.test(s) ? 'check' : /raise/i.test(s) ? 'raise' : 'bet';
    const ante = g.table && g.table.antePerPlayer > 0 && n > 2 ? { type: 'individual', amount: g.table.antePerPlayer } : { type: 'none' };
    return { interface: INTERFACE, type: 'strategy-request', interfaceVersion: VERSION, requestId: (ins.content.fixtureId || 'study') + ':' + v.name,
      game: { formatId: n <= 6 ? 'tournament-6max' : 'tournament-8max', classification: 'tournament', players: n, unit: 'BB', blinds: { small: 0.5, big: 1 }, ante, payoff: model === 'chip-ev' ? { model } : { model, payouts: (g.payouts && g.payouts.places) || [100] } },
      seats, hand: { heroIndex: hero, holeCards: [d.hand.slice(0, 2), d.hand.slice(2, 4)], board, street: d.street }, pot: { totalBB: d.potBB, toCallBB: maxC - com[heroIdx] },
      history: (d.history || []).map((a) => { const kd = histKind(a.action), amt = Number((/([\d.]+)\s*$/.exec(a.action) || [])[1]); return { street: a.street || d.street, seatIndex: studyToTable[a.seat], kind: kd, ...(['bet', 'raise', 'call', 'all-in'].includes(kd) && isNum(amt) ? { toBB: amt } : {}) }; }),
      legalActions: d.actions.map((a) => { const kd = kindOf(a); return { id: 'a' + a.slot, kind: kd, ...(kd === 'fold' || kd === 'check' ? {} : { toBB: a.to }) }; }),
      betSizing: { mode: 'discrete' }, want: { frequencies: true, evs: true }, context: { study: ins.content.fixtureId || undefined, variant: v.name } };
  }

  /**
   * Offline responder over imported study results: answers only when a study decision matches the request EXACTLY (hero cards, board,
   * street, seat, pot, commitments and the legal-action set). Anything else is error no-strategy-available. It never interpolates,
   * never maps a nearby hand or size, and is not connected to gameplay.
   */
  class OfflineStudyResponder {
    constructor(inspections, options = {}) { this.entries = []; this.budget = options.budget || 'last-complete';
      for (const ins of inspections || []) if (ins && ins.formatId === 'eightmax-study-result-v1' && ins.decoded) for (const v of ins.content.variants) { try { this.entries.push({ ins, v, req: requestFromStudyResult(ins, v.name) }); } catch (e) { /* not expressible */ } } }
    key(req) { const r = req, s = (x) => JSON.stringify(x), f = (x) => x === null || x === undefined ? null : Number(x).toFixed(6); return s([r.game.players, r.game.payoff.model, r.hand.heroIndex, r.hand.holeCards.slice().sort(), r.hand.board.slice(), r.hand.street, f(r.pot.totalBB), r.seats.map((x) => [f(x.stackBB), f(x.committedBB), x.status]), r.legalActions.map((a) => [a.kind, f(a.toBB)])]); }
    respond(req) {
      const v = validateRequest(req); if (!v.ok) return error(req, v.errors[0].code === 'unsupported-interface-version' ? 'unsupported-interface-version' : v.errors[0].code, v.errors.map((e) => e.message).slice(0, 3).join('; '));
      const k = this.key(req), cx = req.context || {};
      const hits = this.entries.filter((e) => this.key(e.req) === k && (!cx.study || e.ins.content.fixtureId === cx.study) && (!cx.variant || e.v.name === cx.variant));
      if (!hits.length) return error(req, 'no-strategy-available', 'No imported study holds this exact situation; nothing is approximated', false);
      if (hits.length > 1) return error(req, 'no-strategy-available', hits.length + ' imported studies match this situation under different assumptions (opponent ranges and bet menus are not part of a 1.0 request): ' + hits.map((h) => h.ins.content.fixtureId + '/' + h.v.name).join(', ') + '. Choose one with context { study, variant }; none is picked silently.', false);
      const { ins, v: variant, req: own } = hits[0];
      const b = variant.budgets.filter((x) => x.complete).slice(-1)[0];
      if (!b) return error(req, 'no-strategy-available', 'The matching study has no complete budget', false);
      const byId = new Map(own.legalActions.map((a, i) => [this.key({ ...own, legalActions: [a] }), i]));
      const actions = req.legalActions.map((a) => { const i = byId.get(this.key({ ...own, legalActions: [a] })); const m = b.actions[i]; return { id: a.id, frequency: m.frequency.mean, evBB: req.want && req.want.evs ? (m.ev && (variant.utility || {}).model === 'chip' ? m.ev.mean : null) : undefined }; });
      const s = actions.reduce((x, a) => x + a.frequency, 0); actions.forEach((a) => { a.frequency = a.frequency / s; if (a.evBB === undefined) delete a.evBB; });
      return { interface: INTERFACE, type: 'strategy-response', interfaceVersion: VERSION, requestId: req.requestId, engine: { version: ins.engine.version, build: ins.engine.build }, actions,
        source: { kind: 'offline-database', file: ins.original.name, sha256: ins.original.sha256, variant: variant.name, budgetDeals: b.budgetDeals, statistic: 'mean average-strategy frequency across seeds (renormalised by ' + Math.abs(1 - s).toExponential(2) + ')', approximated: false },
        warnings: (variant.utility || {}).model !== 'chip' && req.want && req.want.evs ? ['EVs are in ' + ((variant.utility || {}).unit || 'the study\'s unit') + ', not BB: given as null'] : [] };
    }
  }

  return Object.freeze({ INTERFACE, VERSION, SUPPORTED_MAJOR, MESSAGE_TYPES, ERROR_CODES, ACTION_KINDS, STREETS, FORMAT_IDS, PAYOFFS, parseVersion, validateRequest, requiredCapabilities, capabilitiesMessage, validateCapabilities, negotiate, validateResponse, error, requestFromStudyResult, OfflineStudyResponder });
});
