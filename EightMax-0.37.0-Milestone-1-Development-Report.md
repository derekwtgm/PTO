# EightMax Test Workbench 0.37.0 Milestone 1 - Development Report

Milestone: dynamic game-format architecture (0.36.2 Milestone 4.0 -> 0.37.0 Milestone 1).
Status: development milestone. The test results are in `EightMax-0.37.0-Milestone-1-Validation.md`. The run on the
target PC is still pending.

## 1. Baseline

| Item | Value |
|---|---|
| Repository | github.com/derekwtgm/PTO |
| Baseline branch | `milestone-4.0-0362` (preserved, unchanged) |
| Baseline commit | `ff04ca57367c9e9af06b0d75fe28415ddd4da549` ("Milestone 4.0: report, ten-table feasibility and evidence of the release ZIP") |
| Baseline package | `EightMax-Test-Workbench-0.36.2-Milestone-4.0.zip`, SHA-256 `ab85ee9215daedd5ad72d9bb4e10f1924b82dd719d8e6caf76f8dcf5d6b22f0e` (checked against the committed ZIP) |
| Development branch | `workbench-0370-milestone-1` (created from the baseline commit). Nothing is merged into `main` |
| Embedded engine | EightMax 5.1, `native/mwcli.exe`, SHA-256 `b3e675bf...2f72`, build `7d08acc7eb4577ee` (unchanged) |
| Solver inspected | EightMax 5.24, build `78d3759b04b55a3b`, from github.com/derekwtgm/pie, branch `claude/pensive-newton-v5vxf6`, commit `43d56673b46d118abbbdf6a31050ddf06641d1fc`, archive `release-5.24/EightMax-Windows-5.24.zip`, SHA-256 `606165930b347bb4f6b24deb54906d27473e9e0f77ada1e2df3c09102bc827d1` (recomputed) |

How the baseline was checked:

* `milestone-4.0-0362` is the branch that carries the Milestone 4.0 report and the release ZIP named above.
* The committed ZIP hashes to the value recorded in the Milestone 4.0 documents.
* Its `release-0362-m40.json` records the seven executables that this milestone keeps byte-identical.
* The complete Node regression suite was run on the unmodified extracted baseline (Linux): 1,091 tests, 994 passed,
  0 failed, 97 skipped. Tests are skipped where no Windows, .NET or display is available.

The solver repository was read only. No file in it was changed. No older solver version was used for the
5.24-specific findings: every finding was read from the 5.24 source and documents inside the 5.24 archive itself.

## 2. Architecture audit (eight-player assumptions)

The source code was searched for eight-seat assumptions:

* literal 8 and 7;
* `% 8`, `seats: 8` and `length !== 8`;
* eight-element label lists;
* `heroSeat < 8` and `<= 7`.

Each hit was classified. Not every 8 is a player count; the unrelated ones were left alone.

### 2.1 Real eight-seat assumptions (found and documented)

| Location | Assumption | Milestone 1 decision |
|---|---|---|
| `src/hand-state.js:41` | `SEATS = 8`, fixed starting pot; options take 2-8 seats | Kept. This is the operational simulator baseline. Its replacement for other formats is `game-format.js` / `game-state.js` |
| `src/capture-manager.js:159` | `seats.length !== 8` refused | Kept. Screen capture reads the 8-max simulator table only |
| `src/multitable-ui.js:10,134` | position labels with `% 8` | Kept (8-max simulator view) |
| `src/solver-service.js:21,50,54,58,60,96,105` | eight-seat study table, `studySeat` formula `% 8` | Kept. This is the legacy 5.1 decision path. Its formula is reproduced and tested in `position-map.js legacyStudySeat` |
| `src/solver-tree.js:115,175,182,218,220` | eight-seat tree | Kept (legacy 5.1) |
| `src/library-source.js:41,44` | 8-handed library | Kept (legacy 5.1) |
| `src/full-hand.js:43,83,155` | trained studies are 8-handed | Kept (legacy 5.1) |
| `src/simulator-controls.js:143,245` | `seats: 8`, layout `eightmax-8max-v2` | Kept. Simulator scope is unchanged; this milestone does not expand automated gameplay |
| `src/simulator-controls-ui.js:160`, `src/sim-display.js:93`, `src/status-strip.js:19` (`viewSeat <= 7`) | 8-max display | Kept |
| `src/fixture-dealer.js:40` (`heroSeats < 8`), `src/platform-profile.js:79` (hero seat 0..7) | 8-max fixtures and profiles | Kept |
| `src/preflop-research.js`, `src/preflop-compact.js` | 8 labels | Kept (legacy 5.1 charts) |
| `src/engine.js:43`, `src/hand-ledger.js` | 2-8 seats, default 8 | Kept. These already handle 2-8 seats. `hand-ledger.js` is the independent reference that the new position service is tested against |
| `src/study-adapter.js:74` | `preflop8` | Kept (legacy 5.1) |
| tools: `test-table-035.cjs:35,38,60`, `browser-client.cjs`, `studies.cjs`, gameplay acceptance | 8-max test table | Kept (controlled simulator fixtures) |

### 2.2 Not player-count related (left alone)

* CRC table loops and SHA-256 bit arithmetic;
* `cpu-checkpoints` slot `<= 7`;
* action menu limits `<= 7`;
* byte and colour channels.

### 2.3 Why the legacy paths were not rewritten

The prompt requires the existing operational functionality to be preserved, the embedded 5.1 engine not to be replaced,
and automated gameplay not to be expanded.

Every eight-seat assumption above belongs to one of two things:

* the 8-max simulator, which is the operational baseline validated in Milestone 4.0 on Windows;
* the legacy 5.1 decision path, which is limited to 8-handed studies.

Rewriting them would change validated behaviour without a way to verify it on the target PC.

Milestone 1 therefore adds the format-independent architecture **beside** these paths, as new modules that do not
depend on any eight-seat constant. The documented hits above are the work list for the milestones that will route the
simulator and the engine through it. The audit list is the record of what remains.

## 3. Changes

### 3.1 New modules (browser and Node, UMD, no dependencies outside the Workbench)

| File | Purpose |
|---|---|
| `src/game-format.js` (`WorkbenchGameFormat`) | Versioned game-format configuration (schema `eightmax-game-format` v1). It covers four profiles (`tournament-6max`, `tournament-8max`, `cash-6max`, `cash-8max`), feature status, validation with error codes, computed starting pot, save/load with checksum and refusal codes, and migration of legacy settings |
| `src/seat-model.js` (`WorkbenchSeats`) | Seat statuses (`empty`, `active`, `folded`, `all-in`, `sitting-out`, `eliminated`), seat-list validation, settlement (a broke tournament player is eliminated; a broke cash player leaves), and transition checks |
| `src/position-map.js` (`WorkbenchPositions`) | Position service: labels for 2-8 dealt-in players; 6-max and 8-max reference orders; button, blinds and heads-up rule; preflop and postflop orders; moving button; explicit mapping to EightMax 5.24 position identifiers |
| `src/game-state.js` (`WorkbenchGameState`) | Versioned game state (schema `eightmax-game-state` v1). Format-independent validation: chip accounting, positions, blinds, board per street, actor, amount to call, legal actions, minimum raise. Transition validation, deterministic serialization, and conversion from the existing hand ledger |
| `src/engine-adapter.js` (`WorkbenchEngineAdapters`) | Version-independent solver adapter boundary: identity parsing, capability profiles (5.1 legacy, 5.24 future), compatibility checks, adapter registry with build-identity selection, mock adapters. Native decision execution is disabled (`NATIVE_DECISION_EXECUTION = false`, frozen) |
| `src/game-format-ui.js` | Dashboard "Game format" panel (see section 5) |

### 3.2 Tools, tests and launcher

| File | Purpose |
|---|---|
| `tests/game-format-0370m1.test.cjs` | Configuration model, validation, starting pot, save/load, legacy migration (10 tests) |
| `tests/positions-0370m1.test.cjs` | Position mapping; checked against the independent hand ledger for every dealer position (11 tests) |
| `tests/game-state-0370m1.test.cjs` | Game state, serialization, transitions, invalid states, random ledger hands in all four formats (7 tests) |
| `tests/engine-separation-0370m1.test.cjs` | Engine separation and adapter architecture (7 tests) |
| `tests/release-0370m1.test.cjs` | Release wiring, unchanged simulator baseline, launcher, runner, documents (5 tests) |
| `tools/m1-0370-tests.cjs` | Milestone 1 test runner (modes startup, architecture, positions, compat, all). It writes results outside the application with a diagnostic ZIP |
| `RUN-0370-MILESTONE1-TESTS.cmd` | Windows launcher (menu A-D, F, Q). Uses the bundled Node.js only |
| `tools/make-release-0370m1.py` | Release builder: record, manifest, package, verify |
| `release-0370-m1.json` | Build identity of the release |

### 3.3 Modified files

| File | Change |
|---|---|
| `dashboard.html` | "Game format" navigation button, the panel section, and six script tags after `simulator-controls-ui.js` |
| `tools/build.py` | Inlines the six new modules into `START.html` |
| `START.html` | Rebuilt from the sources |
| `READ-ME-FIRST.txt` | 0.37.0 Milestone 1 section prepended |
| `docs/CHANGELOG.md` | 0.37.0 Milestone 1 entry prepended |
| `SHA256SUMS.txt` | Regenerated (payload manifest) |

### 3.4 Not modified

* No existing `src/` module.
* No existing test.
* No launcher of earlier milestones.
* No executable (desktop host, input driver, test table, capture helpers, `native/mwcli.exe`, bundled `node.exe`): all
  seven are byte-identical to Milestone 4.0, which `make-release-0370m1.py record` enforces.
* No setting key.
* `release-integrity-policy.json`.

The application version string compiled into the executables stays `0.36.2-dev`. Changing it would require
rebuilding the Windows executables that were validated in Milestone 4.0. The release is identified as 0.37.0
Milestone 1 by `release-0370-m1.json`, the ZIP name, `READ-ME-FIRST.txt` and the dashboard panel.

## 4. Architecture

```
 dashboard "Game format" panel (game-format-ui.js) - configuration only; never touches the simulator, input or host
        |
        v
 game-format.js  -- configuration, validation, starting pot, save/load, legacy migration
        |  uses
        v
 seat-model.js   -- seat statuses, settlement, transitions
 position-map.js -- positions, orders, button, blinds, 5.24 label mapping
        |
        v
 game-state.js   -- versioned state, validation, serialization, fromLedger(hand-ledger.js)
        |
        v
 engine-adapter.js -- identity, capabilities, compatibility, registry, mock adapters
                      requestDecision() -> {ok:false, code:'native-decision-execution-disabled'}

 legacy path (unchanged): simulator -> hand-state / hand-ledger -> solver-service -> EightMax 5.1 (native/mwcli.exe)
```

### 4.1 Configuration model (`game-format.js`)

Fields:

* `schema`, `schemaVersion`;
* `formatId`, `classification` (`tournament` | `cash`), `maxSeats`, `seats[{seatId, status, stack}]`, `dealerSeat`;
* `blinds{small, big}`, `ante{type, amount}`, `bettingStructure` (`no-limit`), `buttonRule` (`moving`);
* `denomination{unit, chipsPerBigBlind}`, `payoffModel` (`chip-ev`);
* `rake`, `straddle`;
* `tournament{startingStack, blindLevels, blindProgression, eliminations, payouts}` (tournament only);
* `cash{minBuyIn, maxBuyIn, rebuys}` (cash only).

Optional features are explicitly disabled:

* rake, straddle, payouts and rebuys are disabled;
* big-blind ante and ICM are reserved identifiers that are refused with `feature-not-implemented`;
* the payoff model is chip EV.

Cash profiles carry structure only. Validation refuses ICM, eliminations, payouts and tournament blocks for cash
(`invalid-combination`).

### 4.2 Seats

A 6-max table has six seats (`maxSeats: 6`, seat ids 0-5). It is not an 8-max table with two eliminated players.

* A 6-max profile with eight seats is refused (`invalid-player-count`).
* An empty seat (`empty`) is not an eliminated player (`eliminated`, tournament only).
* `sitting-out` is not dealt in.
* Contradictions are refused (`contradictory-seat`), for example:
  * an active seat with 0 chips;
  * an eliminated seat in a cash game;
  * an empty seat with chips.

### 4.3 Starting pot

The starting pot is always computed from the configuration. It is never a constant. With the ledger rules, antes are
posted by dealt-in players (capped by the stack), and heads-up the small blind is the dealer.

| Format | SB / BB / ante | Dealt in | Starting pot |
|---|---|---:|---:|
| tournament-8max (defaults 50/100/10) | 0.5 / 1 / 0.1 BB | 8 | 2.3 BB (230 chips) |
| tournament-6max | 0.5 / 1 / 0.1 BB | 6 | 2.1 BB (210 chips) |
| tournament-8max, one seat empty | 0.5 / 1 / 0.1 BB | 7 | 2.2 BB |
| cash-6max / cash-8max (no ante) | 0.5 / 1 BB | any | 1.5 BB |

## 5. Position mapping

### 5.1 Workbench labels (dealt-in players, preflop order, the last two are always SB and BB)

| Players | Workbench | EightMax 5.24 identifiers |
|---:|---|---|
| 2 | BTN/SB, BB | SB, BB |
| 3 | BTN, SB, BB | BTN, SB, BB |
| 4 | UTG, BTN, SB, BB | CO, BTN, SB, BB |
| 5 | UTG, CO, BTN, SB, BB | HJ, CO, BTN, SB, BB |
| 6 | UTG, HJ, CO, BTN, SB, BB | UTG, HJ, CO, BTN, SB, BB |
| 7 | UTG, UTG+1, HJ, CO, BTN, SB, BB | UTG+1, MP, HJ, CO, BTN, SB, BB |
| 8 | UTG, UTG+1, MP, HJ, CO, BTN, SB, BB | UTG, UTG+1, MP, HJ, CO, BTN, SB, BB |

* The Workbench labels are the existing `capture-ui.js` convention, kept for backward compatibility.
* 5.24 differs at 2, 4, 5 and 7 players.
* The mapping is explicit (`mapEngineLabels('eightmax-5.24', n)`) and goes by preflop order index, never by label text.
  For example, Workbench 7-max `UTG` maps to 5.24 `UTG+1`.
* The mapping is refused (`unmapped-engine-positions`) if:
  * the engine is unknown;
  * the label count differs from the player count;
  * the order does not end with BB;
  * a label repeats.
* The big blind is never omitted. `assign()` checks that every hand with two or more dealt-in players has exactly one
  BB, and that BB is the last position preflop.

### 5.2 Rules (checked against the independent `hand-ledger.js` for every dealer position of 6-max and 8-max)

* **Button:** the dealer seat if dealt in. The button moves to the next dealt-in seat after each hand (moving button).
* **Heads-up:** the button posts the small blind, acts first preflop and last postflop.
* **Orders:** preflop starts after the BB. Postflop starts with the first dealt-in seat after the button. Folded and
  all-in seats keep their position but leave the acting order.
* **Short tables:** eliminated, empty and sitting-out seats are skipped. Positions are assigned to dealt-in players
  only.

## 6. Schemas

* **`eightmax-game-format` v1:** the configuration (section 4.1). The saved file is `eightmax-game-format-file` v1:
  `{format, version, savedAt, checksum (FNV-1a 32 over canonical JSON), config}`.
  * Loading refuses `corrupted`, `schema-mismatch` and `schema-version-unsupported` files, and any validation error.
  * Unknown fields are refused, never silently dropped.
* **`eightmax-game-state` v1:** fields
  * `formatId`, `classification`, `tableId`, `handId`, `revision`;
  * `maxSeats`, `dealerSeat`, `sbSeat`, `bbSeat`, `blinds`, `ante`;
  * `seats[{seatId, status, stack, streetBet, contribution, position}]`, `startingStacks`;
  * `street`, `phase`, `board`, `pot`;
  * `currentActor`, `toCall`, `minRaiseTo`, `legalActions`;
  * `handComplete`, `settledStacks`.

  Serialization uses a fixed field order, so it is byte-stable. Deserialization refuses unknown fields and other
  schema versions.
* **Legacy migration:** the existing simulator settings (`sb`, `bb`, `ante`, `seats` 2-8, `stackChips`) become a
  `tournament-8max` configuration. Missing seats become `empty`. The input object is never modified. There is no
  automatic migration of solver databases or checkpoints.

## 7. Limitations

* Only the eight-max tournament is played by the bundled simulator. The other three formats are configuration and
  validation only ("Simulator: feature not yet implemented").
* The simulator, screen capture, multi-table view, fixtures and the legacy 5.1 decision path still use their 8-max code
  (section 2). They are not yet routed through the new modules.
* EightMax 5.24 is not connected. No 5.24 file is shipped. No 5.24 program is started. No engine compatibility is
  claimed as verified: the compatibility checks compare configurations with a capability profile that was read from
  the 5.24 source and documents, not with a running 5.24.
* Cash profiles are structure only. Rake, straddle and rebuys are disabled. The 5.24 cash model (`cash-5.20-v1`) is
  present in the engine but out of scope per its own release notes.
* The big-blind ante and ICM are reserved and refused.
* The executables still report version `0.36.2-dev` (section 3.4).

## 8. Deferred items (next milestones)

1. Route the simulator, hand-state and screen capture through `game-format.js` / `game-state.js`, starting with
   tournament-6max in the simulator.
2. Implement a 5.24 adapter that actually starts the engine. This needs a separate authorisation and Windows
   validation: identity check via `mwcli --build-id` / `GET /api/info`, then spec generation from `game-state`.
3. Translate Workbench chip amounts to 5.24 big-blind units through `describeStudyTable` (already previewed offline).
4. Add the big-blind ante, ICM and payouts in that order, each behind its own feature flag.
5. Remove the 8-seat constants listed in section 2.1, one module at a time, each with its own regression test.
6. Decide whether to bump the version string compiled into the executables, which needs a Windows rebuild and
   revalidation.

## 9. Known defects carried from Milestone 4.0

These defects are carried from Milestone 4.0:

* seat-state contradictions;
* refusals of untracked hands;
* unconfirmed input;
* a cross-window mouse press;
* deadline misses.

The Milestone 4.0 evidence for them is preserved unchanged on the `milestone-4.0-0362` branch and in its result
branches. Milestone 1 does not change the simulator, input driver, scheduler or capture code paths where they occur,
so none of them is claimed repaired: none was reproduced and verified as fixed.

The new seat model and game-state validation can detect seat-state contradictions (`contradictory-seat-status`,
`stale-hand-status`). They are not yet connected to the simulator, so they do not change its behaviour. Whether
Milestone 1 introduced additional occurrences is checked by the Windows full-acceptance comparison with the Milestone
4.0 ZIP on the same CI runner type (see the validation report).
