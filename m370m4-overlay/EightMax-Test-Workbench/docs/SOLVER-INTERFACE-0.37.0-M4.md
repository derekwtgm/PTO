# EightMax Workbench solver interface 1.0 (0.37.0 Milestone 4: specification only)

Interface name `eightmax-workbench-solver-interface`, version `1.0`. Implemented as validators and negotiation in `src/solver-interface.js`.

**Status in Milestone 4.** The interface is specified, validated and tested. No engine speaks it yet. Nothing in gameplay, capture, recognition or input calls it (tests/isolation-0370m4.test.cjs). No engine is started. Decision execution is disabled.

The only responder is `OfflineStudyResponder`. It answers from an imported EightMax study result whose decision matches the request exactly. A future milestone will add an engine adapter that translates these messages to the engine's own protocol.

## 1. Principles

- **Workbench terms.** Messages are in the Workbench's own terms:
  - a game configuration (`src/game-format.js` vocabulary);
  - seats named by position, in preflop order (`src/position-map.js`);
  - amounts in big blinds;
  - cards as two-character strings (`As`, `Td`, `2c`).
- **Independent of capture and input.** A request describes a game situation, never pixels. A response is a strategy, never a click or a coordinate.
- **No approximation.** A response must state `source.approximated: false`. A responder that has no strategy for the exact situation answers with error `no-strategy-available`. Interface 1.x has no way to return a "close" strategy.
- **Explicit refusal.** Unknown formats, unsupported capabilities and unsupported interface majors are errors, never silent fallbacks.

## 2. Messages

Every message has these fields:

```
{ "interface": "eightmax-workbench-solver-interface", "type": <type>, "interfaceVersion": "1.0", ... }
```

| type | sent by | purpose |
|---|---|---|
| `capabilities` | engine adapter | engine identity, interface versions spoken, capability ids (engine-compat vocabulary), `decisionExecution` (must be `false` in this release) |
| `negotiation` | Workbench | the result of the Workbench's offer against the capabilities: common version, agreed, refused and out-of-scope capabilities |
| `strategy-request` | Workbench | one decision point (section 3) |
| `strategy-response` | engine adapter | one frequency (and optionally an EV) per legal action (section 4) |
| `error` | either | `code` (section 5), `message`, `retryable` (boolean) |

## 3. strategy-request

| field | meaning |
|---|---|
| `requestId` | caller-chosen string, echoed by the response |
| `game.formatId` | `tournament-6max`, `tournament-8max`, `cash-6max` or `cash-8max`; anything else is `unsupported-game-format` |
| `game.classification` | `tournament` or `cash`; must match the format |
| `game.players` | the number of seats dealt in (2 to the format's maximum). Short-handed and heads-up tables use the same format id with fewer players. |
| `game.unit` | `BB` |
| `game.blinds` | `{ small, big }` in BB (big = 1) |
| `game.ante` | `{ type: none \| individual \| big-blind, amount }`. Individual: at most 1 BB per player. Big-blind ante: at most 2 BB. |
| `game.payoff` | `{ model: chip-ev \| icm \| cash, payouts? }`. ICM needs `payouts`. Cash formats need `cash`. Bounty and satellite are reserved and refused. |
| `game.rake` | cash only: `{ percent, capBB, noFlopNoDrop }`. Rake on a tournament is invalid. |
| `game.straddle` | cash only: `{ type: utg-live, amountBB }`, 2 to 10 BB. Other straddle types are invalid. |
| `seats[]` | one per dealt-in seat, in preflop order. Each has `position` (the label `position-map.js` gives for that player count), `stackBB` (chips behind), `committedBB` (this street) and `status` (`active`, `folded` or `all-in`). A folded seat may have `stackBB: null` (not known) only with chip-EV or cash payoffs, because ICM needs every stack. |
| `hand` | `heroIndex`, `holeCards` (2 cards), `board` (0, 3, 4 or 5 cards for preflop, flop, turn or river), `street`. No card may appear twice. The hero must be active. |
| `pot` | `totalBB` and `toCallBB`; both must agree with the seats |
| `history[]` | `{ street, seatIndex, kind, toBB }` in order |
| `legalActions[]` | `{ id, kind, toBB }` or `{ id, kind, minToBB, maxToBB }` for a size range. Kind is one of fold, check, call, bet, raise, all-in. Fold is illegal without a bet to face, check is illegal facing one, a call must be min(price, stack + committed), and no raise may exceed the stack. A wrong set is `illegal-action-set`. |
| `betSizing` | `{ mode: discrete \| range }` |
| `want` | `{ frequencies: true, evs?: boolean }` |
| `context` (optional) | `{ study, variant }` pins a request to one stored study. It is used only when several stored decisions match the same situation. |

## 4. strategy-response

`actions[]` lists every legal action id exactly once:

```
{ id, frequency (0..1), evBB? (number or null) }
```

- Frequencies must sum to 1 within 1e-6.
- When `want.evs` is true, every action needs `evBB`, which may be `null` when the EV is not available.
- `engine` is `{ version, build }`.
- `source` is `{ kind: offline-database | solver, approximated: false, ... }`. The offline responder also returns `file` and `sha256` of the original.
- `warnings[]` may carry further notes.

A response to another `requestId`, a missing or extra action, a bad sum or `approximated: true` fails validation with code `invalid-response`.

## 5. Error codes

| code | meaning |
|---|---|
| `invalid-request` | the request is malformed or inconsistent; the validation errors name each field |
| `unsupported-interface-version` | the interface major version is not spoken by the other side |
| `unsupported-capability` | the request needs a capability the engine does not have |
| `unsupported-game-format` | the engine does not support the request's game format |
| `illegal-action-set` | the legal actions do not fit the situation |
| `no-strategy-available` | no strategy exists for this exact situation; nothing is approximated in its place |
| `engine-unavailable` | the engine is not installed, not verified or not running |
| `native-decision-execution-disabled` | decision execution is disabled in this release |
| `timeout` | the engine did not answer within the deadline |
| `internal-error` | the engine or adapter failed |

## 6. Versioning and negotiation

- `interfaceVersion` is `MAJOR.MINOR`.
- A message of another major is refused with `unsupported-interface-version`.
- A higher minor of the same major is accepted. Its unknown fields are ignored and reported as warnings `ignored-field-newer-minor`. The synthetic `future/*-v1.1` fixtures test this.
- Negotiation picks the highest common version.
- Each capability the request needs (`requiredCapabilities(request)`) is checked against the engine's capability statuses:
  - `supported` → agreed;
  - `supported-out-of-scope` → agreed but listed in `outOfScope`. EightMax 5.25 cash games are an example: the engine supports cash games, but its release states they are outside its scope.
  - `partial`, `not-supported` or `unknown` → refused with `unsupported-capability`.
- Capability messages that claim `decisionExecution: true` are invalid in this release.

## 7. Validation in Milestone 4

- **Synthetic fixtures.** There are 31, in `examples/solver-interface/{requests,responses,future}`, generated by `tools/make-solver-interface-fixtures-0370m4.cjs` (`--check` detects drift). Each states its expected result. They include requests for interface 1.1 (accepted with warnings) and 2.0 (refused), and capabilities for 1.3 and 2.0.
- **Offline fixtures.** Every decision of the shipped EightMax 5.25 study results is expressed as a request (`requestFromStudyResult`), validated, and answered by `OfflineStudyResponder`. The returned frequencies are the study's final complete budget, normalised, to 1e-12.
- **Exact matching.** A changed hand, bet size or stack gets `no-strategy-available`.
- **One study cannot be expressed.** `known-sat-akq-river` does not name its seats, so it is reported as not expressible rather than guessed.
- **Tests.** tests/solver-interface-0370m4.test.cjs.
