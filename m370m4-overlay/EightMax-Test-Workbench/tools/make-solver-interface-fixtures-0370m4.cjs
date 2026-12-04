'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 4: writes the SYNTHETIC solver-interface fixtures in examples/solver-interface/.
 * Each file is { fixture, synthetic: true, description, message, expect: { ok, errorCode?, warningCode? } }. The tests
 * (tests/solver-interface-0370m4.test.cjs) run every fixture through the validators and check the expectation; --check compares the
 * files on disk with what this generator writes (so the fixtures cannot drift from the generator).
 *   node tools/make-solver-interface-fixtures-0370m4.cjs [--check]
 */
const fs = require('fs'), path = require('path');
const SIF = require('../src/solver-interface.js');
const OUT = path.join(__dirname, '..', 'examples', 'solver-interface');
const clone = (x) => JSON.parse(JSON.stringify(x));
const base = (over) => Object.assign({ interface: SIF.INTERFACE, type: 'strategy-request', interfaceVersion: '1.0', requestId: 'synthetic-1' }, over);

// valid requests ------------------------------------------------------------
const T8_OPEN = base({ requestId: 't8-open',
  game: { formatId: 'tournament-8max', classification: 'tournament', players: 8, unit: 'BB', blinds: { small: 0.5, big: 1 }, ante: { type: 'individual', amount: 0.125 }, payoff: { model: 'chip-ev' } },
  seats: ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB'].map((p, i) => ({ position: p, stackBB: i === 6 ? 24.375 : i === 7 ? 23.875 : 24.875, committedBB: i === 6 ? 0.5 : i === 7 ? 1 : 0, status: i < 4 ? 'folded' : 'active' })),
  hand: { heroIndex: 4, holeCards: ['Ah', 'Qd'], board: [], street: 'preflop' }, pot: { totalBB: 2.5, toCallBB: 1 },
  history: [0, 1, 2, 3].map((i) => ({ street: 'preflop', seatIndex: i, kind: 'fold' })),
  legalActions: [{ id: 'fold', kind: 'fold' }, { id: 'call', kind: 'call', toBB: 1 }, { id: 'r2.2', kind: 'raise', toBB: 2.2 }, { id: 'allin', kind: 'all-in', toBB: 24.875 }],
  betSizing: { mode: 'discrete' }, want: { frequencies: true, evs: true }, deadlineMs: 5000 });
const T6_ICM = base({ requestId: 't6-icm-bb',
  game: { formatId: 'tournament-6max', classification: 'tournament', players: 6, unit: 'BB', blinds: { small: 0.5, big: 1 }, ante: { type: 'big-blind', amount: 1 }, payoff: { model: 'icm', payouts: [35, 24, 16, 11, 8, 6] } },
  seats: [{ position: 'UTG', stackBB: 22, committedBB: 0, status: 'folded' }, { position: 'HJ', stackBB: 9, committedBB: 0, status: 'folded' }, { position: 'CO', stackBB: 31, committedBB: 0, status: 'folded' },
    { position: 'BTN', stackBB: 0, committedBB: 40, status: 'all-in' }, { position: 'SB', stackBB: 11.5, committedBB: 0.5, status: 'folded' }, { position: 'BB', stackBB: 16, committedBB: 1, status: 'active' }],
  hand: { heroIndex: 5, holeCards: ['Ad', 'Tc'], board: [], street: 'preflop' }, pot: { totalBB: 42.5, toCallBB: 39 },
  history: [{ street: 'preflop', seatIndex: 0, kind: 'fold' }, { street: 'preflop', seatIndex: 1, kind: 'fold' }, { street: 'preflop', seatIndex: 2, kind: 'fold' }, { street: 'preflop', seatIndex: 3, kind: 'all-in', toBB: 40 }, { street: 'preflop', seatIndex: 4, kind: 'fold' }],
  legalActions: [{ id: 'fold', kind: 'fold' }, { id: 'call', kind: 'call', toBB: 17 }], betSizing: { mode: 'discrete' }, want: { frequencies: true, evs: false } });
const C6_FLOP = base({ requestId: 'c6-straddle-rake-flop',
  game: { formatId: 'cash-6max', classification: 'cash', players: 6, unit: 'BB', blinds: { small: 0.5, big: 1 }, ante: { type: 'none' }, payoff: { model: 'cash' }, rake: { percent: 5, capBB: 3, noFlopNoDrop: true }, straddle: { type: 'utg-live', amountBB: 2 } },
  seats: [{ position: 'UTG', stackBB: 94, committedBB: 0, status: 'active' }, { position: 'HJ', stackBB: null, committedBB: 0, status: 'folded' }, { position: 'CO', stackBB: null, committedBB: 0, status: 'folded' },
    { position: 'BTN', stackBB: 120, committedBB: 0, status: 'active' }, { position: 'SB', stackBB: null, committedBB: 0, status: 'folded' }, { position: 'BB', stackBB: null, committedBB: 0, status: 'folded' }],
  hand: { heroIndex: 3, holeCards: ['Js', 'Ts'], board: ['9s', '8d', '2c'], street: 'flop' }, pot: { totalBB: 17.5, toCallBB: 4 },
  history: [{ street: 'preflop', seatIndex: 0, kind: 'raise', toBB: 6 }, { street: 'preflop', seatIndex: 3, kind: 'call', toBB: 6 }, { street: 'flop', seatIndex: 0, kind: 'bet', toBB: 4 }],
  legalActions: [{ id: 'fold', kind: 'fold' }, { id: 'call', kind: 'call', toBB: 4 }, { id: 'raise', kind: 'raise', minToBB: 8, maxToBB: 120 }], betSizing: { mode: 'range' }, want: { frequencies: true } });
C6_FLOP.seats[0].committedBB = 4; C6_FLOP.seats[0].stackBB = 90;
const HU_RIVER = base({ requestId: 'hu-river',
  game: { formatId: 'tournament-8max', classification: 'tournament', players: 2, unit: 'BB', blinds: { small: 0.5, big: 1 }, ante: { type: 'none' }, payoff: { model: 'chip-ev' } },
  seats: [{ position: 'BTN/SB', stackBB: 10, committedBB: 0, status: 'active' }, { position: 'BB', stackBB: 0, committedBB: 10, status: 'all-in' }],
  hand: { heroIndex: 0, holeCards: ['Kh', 'Kd'], board: ['2c', '3d', '7h', '8s', '9c'], street: 'river' }, pot: { totalBB: 20, toCallBB: 10 },
  history: [{ street: 'river', seatIndex: 1, kind: 'all-in', toBB: 10 }], legalActions: [{ id: 'fold', kind: 'fold' }, { id: 'call', kind: 'call', toBB: 10 }], betSizing: { mode: 'discrete' }, want: { frequencies: true, evs: true } });

const fixtures = [];
const add = (dir, name, description, message, expect) => fixtures.push({ file: path.join(dir, name + '.json'), doc: { fixture: name, synthetic: true, description, message, expect } });
add('requests', 'valid-tournament-8max-preflop', 'Eight-max tournament, cutoff facing the blinds after four folds, individual antes', T8_OPEN, { ok: true });
add('requests', 'valid-tournament-6max-icm-bb-call', 'Six-max ICM final table, big blind facing an all-in, big-blind ante, short call', T6_ICM, { ok: true });
add('requests', 'valid-cash-6max-straddle-rake-flop', 'Six-max cash with a live UTG straddle and capped rake; flop raise as a size range; folded stacks not known (null)', C6_FLOP, { ok: true });
add('requests', 'valid-heads-up-river', 'Heads-up river facing an all-in (the A-K-Q known game in interface terms)', HU_RIVER, { ok: true });

const bad = (name, description, mutate, errorCode, src = T8_OPEN) => { const m = clone(src); mutate(m); m.requestId = name; add('requests', 'invalid-' + name, description, m, { ok: false, errorCode }); };
bad('wrong-position', 'Seat 3 labelled CO instead of HJ', (m) => { m.seats[3].position = 'CO'; }, 'invalid-request');
bad('duplicate-card', 'The board repeats a hole card', (m) => { m.hand.street = 'flop'; m.hand.board = ['Ah', '7c', '2d']; }, 'invalid-request');
bad('board-count', 'Flop with four board cards', (m) => { m.hand.street = 'flop'; m.hand.board = ['7c', '2d', '9h', 'Ts']; }, 'invalid-request');
bad('check-facing-bet', 'Check offered while facing the big blind', (m) => { m.legalActions[0] = { id: 'check', kind: 'check' }; }, 'illegal-action-set');
bad('fold-without-bet', 'Fold offered when nothing is to be called', (m) => { m.legalActions[0] = { id: 'check', kind: 'check' }; m.legalActions.push({ id: 'fold', kind: 'fold' }); m.legalActions.splice(1, 1); }, 'illegal-action-set', HU_RIVER_CHECK());
bad('call-amount', 'Call to the wrong amount', (m) => { m.legalActions[1].toBB = 2; }, 'illegal-action-set');
bad('raise-over-stack', 'Raise larger than the stack', (m) => { m.legalActions[2].toBB = 40; }, 'illegal-action-set');
bad('to-call', 'toCallBB does not match the commitments', (m) => { m.pot.toCallBB = 0.5; }, 'invalid-request');
bad('no-legal-actions', 'No legal actions', (m) => { m.legalActions = []; }, 'illegal-action-set');
bad('icm-no-payouts', 'ICM without payouts', (m) => { m.game.payoff = { model: 'icm' }; }, 'invalid-request');
bad('rake-on-tournament', 'Rake on a tournament', (m) => { m.game.rake = { percent: 5 }; }, 'invalid-request');
bad('unknown-format', 'Unknown game format', (m) => { m.game.formatId = 'tournament-9max'; }, 'unsupported-game-format');
bad('null-stack-with-icm', 'A folded seat with an unknown stack under ICM (ICM needs every stack)', (m) => { m.seats[0].stackBB = null; }, 'invalid-request', T6_ICM);
bad('straddle-type', 'Button straddle (not part of interface 1.0)', (m) => { m.game.straddle = { type: 'button', amountBB: 2 }; }, 'invalid-request', C6_FLOP);
bad('hero-folded', 'The hero has already folded', (m) => { m.hand.heroIndex = 0; }, 'invalid-request');
function HU_RIVER_CHECK() { const m = clone(HU_RIVER); m.seats[1] = { position: 'BB', stackBB: 10, committedBB: 0, status: 'active' }; m.pot = { totalBB: 10, toCallBB: 0 }; m.history = [{ street: 'river', seatIndex: 1, kind: 'check' }]; m.legalActions = [{ id: 'check', kind: 'check' }, { id: 'bet', kind: 'all-in', toBB: 10 }]; return m; }

// future interface versions --------------------------------------------------
const v11 = clone(T8_OPEN); v11.interfaceVersion = '1.1'; v11.requestId = 'future-1.1'; v11.solverHints = { preferExact: true }; v11.game.tableId = 'T-7';
add('future', 'request-v1.1-extra-fields', 'A request from a newer MINOR version (1.1) with fields 1.0 does not know: accepted, the fields are ignored and listed', v11, { ok: true, warningCode: 'ignored-field-newer-minor' });
const v20 = clone(T8_OPEN); v20.interfaceVersion = '2.0'; v20.requestId = 'future-2.0'; v20.seats = { layout: 'ring', list: v20.seats };
add('future', 'request-v2.0', 'A request from a newer MAJOR version (2.0, restructured): refused', v20, { ok: false, errorCode: 'unsupported-interface-version' });
add('future', 'capabilities-v2-only', 'An engine that speaks interface 2.x only: negotiation finds no common version', { interface: SIF.INTERFACE, type: 'capabilities', interfaceVersion: '1.0', supportedInterfaceVersions: ['2.0', '2.1'], engine: { family: 'EightMax', version: '6.0', builds: ['0123456789abcdef'], profileId: 'synthetic-6.0' }, capabilities: { 'format.tournament-8max': 'supported' }, decisionExecution: false }, { ok: false, errorCode: 'unsupported-interface-version' });
add('future', 'capabilities-v1.3-new-capability', 'An engine speaking 1.0-1.3 with a capability unknown to this Workbench: negotiated at 1.0, the capability ignored', { interface: SIF.INTERFACE, type: 'capabilities', interfaceVersion: '1.3', supportedInterfaceVersions: ['1.0', '1.3'], engine: { family: 'EightMax', version: '5.30', builds: ['fedcba9876543210'], profileId: 'synthetic-5.30' }, capabilities: { 'format.tournament-8max': 'supported', 'players.8': 'supported', 'variant.short-deck': 'supported' }, decisionExecution: false }, { ok: true, warningCode: 'unrecognised-capability', negotiatedVersion: '1.0' });
add('future', 'response-v1.1', 'A response from a 1.1 engine with an extra field: accepted, the field listed', { interface: SIF.INTERFACE, type: 'strategy-response', interfaceVersion: '1.1', requestId: 't8-open', engine: { version: '5.30', build: 'fedcba9876543210' }, actions: [{ id: 'fold', frequency: 0.1, evBB: 0 }, { id: 'call', frequency: 0.2, evBB: 0.1 }, { id: 'r2.2', frequency: 0.6, evBB: 0.3 }, { id: 'allin', frequency: 0.1, evBB: 0.2 }], source: { kind: 'solver', approximated: false }, warnings: [], solveSeconds: 1.5 }, { ok: true, warningCode: 'ignored-field-newer-minor', forRequest: 'valid-tournament-8max-preflop' });

// responses ------------------------------------------------------------------
const resp = (over) => Object.assign({ interface: SIF.INTERFACE, type: 'strategy-response', interfaceVersion: '1.0', requestId: 't8-open', engine: { version: '0.0', build: '0000000000000000' }, actions: [{ id: 'fold', frequency: 0.25, evBB: 0 }, { id: 'call', frequency: 0.25, evBB: 0.1 }, { id: 'r2.2', frequency: 0.25, evBB: 0.2 }, { id: 'allin', frequency: 0.25, evBB: -0.1 }], source: { kind: 'solver', approximated: false }, warnings: [] }, over);
add('responses', 'valid-response', 'A well-formed response to valid-tournament-8max-preflop', resp({}), { ok: true, forRequest: 'valid-tournament-8max-preflop' });
add('responses', 'valid-error-no-strategy', 'A well-formed error: no strategy for the situation (nothing approximated)', { interface: SIF.INTERFACE, type: 'error', interfaceVersion: '1.0', requestId: 't8-open', code: 'no-strategy-available', message: 'No strategy for this situation', retryable: false }, { ok: true, forRequest: 'valid-tournament-8max-preflop' });
add('responses', 'invalid-missing-action', 'The response omits a legal action', resp({ actions: resp({}).actions.slice(0, 3).map((a) => ({ ...a, frequency: 1 / 3 })) }), { ok: false, errorCode: 'invalid-response', forRequest: 'valid-tournament-8max-preflop' });
add('responses', 'invalid-frequency-sum', 'Frequencies sum to 1.2', resp({ actions: resp({}).actions.map((a, i) => ({ ...a, frequency: i ? 0.25 : 0.45 })) }), { ok: false, errorCode: 'invalid-response', forRequest: 'valid-tournament-8max-preflop' });
add('responses', 'invalid-approximated', 'The response admits an approximated strategy', resp({ source: { kind: 'offline-database', approximated: true } }), { ok: false, errorCode: 'invalid-response', forRequest: 'valid-tournament-8max-preflop' });
add('responses', 'invalid-error-code', 'An error with a code outside the specification', { interface: SIF.INTERFACE, type: 'error', interfaceVersion: '1.0', requestId: 't8-open', code: 'busy', message: 'try later', retryable: true }, { ok: false, errorCode: 'invalid-response', forRequest: 'valid-tournament-8max-preflop' });
add('responses', 'invalid-wrong-request', 'The response answers another request', resp({ requestId: 'other' }), { ok: false, errorCode: 'invalid-response', forRequest: 'valid-tournament-8max-preflop' });

const check = process.argv.includes('--check'); let drift = 0;
for (const f of fixtures) {
  const p = path.join(OUT, f.file), text = JSON.stringify(f.doc, null, 1) + '\n';
  if (check) { if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== text) { drift++; console.error('differs: ' + f.file); } }
  else { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); }
}
console.log((check ? 'checked ' : 'wrote ') + fixtures.length + ' synthetic solver-interface fixtures' + (check ? (drift ? ', ' + drift + ' differ' : ', all identical') : ''));
process.exit(drift ? 1 : 0);
