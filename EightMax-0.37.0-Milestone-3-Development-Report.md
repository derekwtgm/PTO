# EightMax Test Workbench 0.37.0 Milestone 3 - Development report

Six-max and eight-max cash games in the bundled simulator. All amounts are simulated chips.

## 1. Baseline

| | |
|---|---|
| Starting point | `EightMax-Test-Workbench-0.37.0-Milestone-2.zip`, SHA-256 `ef5db07c55d15ab8c823ff2002388ebe510a5a0c85680f61b6014c9d9030fa08` |
| Milestone 2 source | branch `workbench-0370-milestone-2` (preserved, unchanged), commit `0da74f5` (github.com/derekwtgm/PTO) |
| Milestone 2 Windows evidence | CI run https://github.com/derekwtgm/PTO/actions/runs/47181183788 |
| Development branch | `workbench-0370-milestone-3` |

**Baseline check before any change.**

* The Milestone 2 ZIP was extracted.
* Its SHA-256 matched.
* `tools/release-integrity.cjs` passed on it.

**Not changed in Milestone 3:**

* EightMax 5.24 is an architectural reference only (its position names, from the Milestone 1 compatibility report). No 5.24
  file is used, shipped or needed.
* The solver repository (`pie`) is not touched.
* The embedded EightMax 5.1 engine (`native/mwcli.exe`, build `7d08acc7eb4577ee`) is byte-identical.
* No Windows executable was rebuilt. `tools/make-release-0370m3.py record` refuses any executable that differs from
  Milestone 4.0.
* The shared poker rules engine `src/engine.js` is byte-identical to Milestone 2.

## 2. Design

The Milestone 2 tournament simulator plays a table from the engine `engine.js`. An independent audit checks every hand: it
replays the hand in the separately written rules engine `hand-ledger.js` and the position service `position-map.js`.

Milestone 3 keeps that structure. It does not add a second poker engine:

1. **`src/sim-cash.js` (new).**
   * **`CashTable`** extends `engine.js`'s `Table`. It adds the seat states (empty / seated / sitting out), the live straddle,
     the rake and a cash settlement. Everything else (betting, legal actions, streets, showdown, hand ranking) is the
     unchanged engine.
   * **`CashSession`** owns the table between hands:
     * per-seat accounts (buy-ins, rebuys, top-ups, cash-outs);
     * the rebuy modes;
     * top-ups;
     * queued operator requests (join, leave, sit out, sit in, rebuy, top up);
     * optional deterministic seat changes;
     * the end condition;
     * the accounting check after every step.
   * **`cashSetup` / `cashFromOptions`** turn dialog or command-line options into a configuration validated by `game-format.js`.
   * **`runSession`** plays headless sessions for the tests.
2. **The independent engine learns the cash rules.**
   * `hand-ledger.js` gains the straddle: the forced bet, the order of action, the option and the minimum raise.
   * It also gains its own rake calculation, `rakeDue`: BigInt arithmetic, a largest-remainder allocation over the pots,
     the cap and no-flop-no-drop. It is written separately from the simulator's.
   * `position-map.js` gains `straddleOrder`.
3. **`sim-audit.js` gets a cash mode.**
   * Stacks may change between hands only by recorded adjustments (`adjust(seat, delta)` for buy-ins, rebuys, top-ups and
     leaving).
   * For every hand, the audit compares the straddle seat and amount, the rake per pot and in total, and the payouts with
     the independent engine.
   * It keeps its own rake total and checks it against the table's.
4. **The windows, the dialog and the Workbench** get cash support. The tournament paths are unchanged: every cash option
   is used only when a cash format is chosen.

## 3. Rules implemented

The authoritative list is the header of `src/sim-cash.js`. The user-facing summary is section 3 of the user guide.

**Rake**
* Uncalled bets are returned first.
* The rakeable amount is everything left in the pot. The rake is `floor(rakeable x basis points / 10000)`, where basis points
  = round(percent x 100). It is capped once per hand by `capsByPlayers[players dealt in]` if given, otherwise by `cap`
  (0 = no cap).
* No-flop-no-drop (optional) means no rake when the board has fewer than three cards.
* **Allocation:** each pot gets its proportional share, rounded down. The remaining chips go to the pots with the largest
  remainders, and ties go to the earlier pot (main pot first).
* Each pot is awarded net of its rake, with odd chips as in the tournament settlement.
* Dead money from folded players stays in the pot it belongs to. A level with only folded contributors is added to the next
  live level below it, and is never refunded to a folded player.
* The rake is held outside the stacks (`rakeTotal`).

**Straddle**
* Only `utg-live` is supported: the first player after the big blind posts 2 to 10 BB.
* It is posted only with four or more players dealt in, and only when the straddler keeps chips behind after the ante.
* `currentBet = lastRaise = amount`, so the bet to call is the straddle and the minimum raise is to twice the straddle.
* Action starts with the player after the straddler. The straddler acts last preflop with the option.
* The postflop order is unchanged.
* `button`, `mississippi`, `sleeper`, `double`, `restraddle` and `dead` straddles, and unknown types, are refused with
  `unsupported-straddle`.

**Seats**
* Nobody is eliminated. Busted players rebuy (automatic), sit out and wait (manual) or leave (off).
* Rebuys and top-ups never exceed the maximum buy-in.
* All seat changes happen between hands.
* With fewer than two players able to play, the simulator table waits. It invites a player at the maximum buy-in and brings
  back funded players who are sitting out. After three waits the session ends (`insufficient-players`).

**Accounting invariant**, checked after every step:

`chips on the table + rake + chips cashed out = chips bought in`, and the sum of all profits = minus the rake.

## 4. Defects found and repaired in development

Each defect was found by a new test, repaired, and covered by a regression assertion.

1. **Dead money above a short all-in big blind.**
   * Seed 14, hand 587: a small blind folded after raising above a big blind who was all-in for less.
   * The independent engine refunded the folded blind's excess as if it were an uncalled bet, so its rake and payouts
     differed from the simulator's.
   * Both engines now treat a folded player's chips as dead money, which is never refunded to the folder.
   * Test: "uncalled bets are returned before rake; a folded small blind above a short all-in big blind is dead money".
2. **A pot level with only folded money.**
   * Two players went all-in for less than the small blind, and the small blind folded.
   * The shared settlement threw for the level that held only the folded blind's excess.
   * The cash settlement adds such a level to the next live level. The tournament engine is unchanged; it has the same
     pre-existing edge case, which is outside the scope of Milestone 3.
   * Test: "two players all-in for less than the small blind with the small blind folded".
3. **The Workbench treated a cash table as a tournament.**
   * The Workbench's hand tracker (`src/hand-state.js`) applies tournament seating: a player with no chips is eliminated,
     and one player left with chips means the tournament is over. On a cash table, a heads-up bust would therefore have
     reported "tournament complete" and stopped automation on that table.
   * The tracker now has an explicit cash mode (`cash: true`, only with tournament rules off; the Workbench passes it for
     cash formats):
     * a seat that is not dealt in becomes `not-dealt-in`;
     * a player who loses every chip is recorded as `busted`;
     * there is never an elimination or a tournament end.
   * Test: "heads-up cash: a player who loses every chip is not the end of a tournament".
4. **The cash acceptance could never finish.**
   * `gameplay-acceptance-0362m3.cjs` counted hands only when a table's tournament finished, and a cash table never finishes.
   * It now counts completed hands live from the simulator oracle.
   * Found when the first cash run on the fake host reached its time limit after 105 correctly played hands.
5. **A setup dialog too tall for 1920 x 1080 at 125 %.**
   * The first version of the cash group made the dialog 820 px tall: about 1025 physical px at 125 %, which leaves the
     Start button under the taskbar on a 1080p screen.
   * The cash group now sits in a right-hand column (960 x 470). Tab order follows creation order, so the tournament fields
     and their tab order are unchanged.

6. **Found by Windows CI (first package, run 47197922955): the cash gameplay suite was stopped by an outer time limit.**
   * `gameplay-acceptance-0362m3.cjs` gave `--suite cash` the fixed 15-minute scenario limit of the other suites, below the
     session's own `--max-minutes` budget (40 in CI). Both two-table cash jobs were stopped at 15 minutes with no metrics.
   * The cash suite now gets the campaign rule: an outer limit of `--max-minutes` + 10 minutes, a safety net above the
     session's own budget.
7. **Found by Windows CI (same run): a PowerShell lint failure.**
   * The structural lint of the regression suite (`tests/windows-release.test.cjs`) reported `Configure-Simulator.ps1` as
     unbalanced. The cause was the apostrophe in "each seat's" inside a double-quoted string; the real PowerShell parser
     accepted the script, and all four dialog jobs passed.
   * The text was reworded; the lint is unchanged. That suite is now part of the Milestone 3 regression list
     (`tools/m3-0370-tests.cjs`).
8. **Found by Windows CI (run 47212488885): long acceptance runs met the expiry of their own authorization.**
   * The acceptance tool registers each simulator table with an authorization. It always asked for a 1-hour authorization
     (`tools/lifecycle-acceptance-0362m2.cjs`).
   * The cash run had a 120-minute budget, so after about 60 minutes the executor's safety check emergency-stopped the
     tables ("QA authorization expired"). The safety check was right.
   * The tool now asks for an authorization that covers the run's own budget plus 15 minutes, in whole hours. That is 1 hour
     for every run of 45 minutes or less, so the earlier suites are unchanged, and the executor and the driver still refuse
     anything above 8 hours.
   * The CI now also uploads the work folder of the cash run (diagnostics and the evidence of every unconfirmed input).
   * Test: "acceptance tool: the authorization covers the run".

## 5. Changed files

**New**
* `src/sim-cash.js`
* tests: `tests/sim-cash-0370m3.test.cjs`, `tests/sim-window-0370m3.test.cjs`, `tests/workbench-cash-0370m3.test.cjs`,
  `tests/release-0370m3.test.cjs`, `tests/windows/M3-Setup-Dialog.ps1`
* `tools/m3-0370-tests.cjs`, `tools/make-release-0370m3.py`
* `RUN-0370-MILESTONE3-TESTS.cmd`, `release-0370-m3.json`
* the Milestone 3 documents

**Changed**

| File | Change |
|---|---|
| `src/hand-ledger.js` | straddle, `rakeDue`, net settlement, dead money, serialization version 3 when a straddle or rake is set |
| `src/position-map.js` | `straddleOrder` |
| `src/sim-audit.js` | cash mode |
| `src/game-format.js` | cash features enabled and validated; all four formats marked simulator-implemented |
| `src/sim-display.js` | full letter glyphs, clipped labels, the two cash panels, seats not dealt in |
| `src/fixture-dealer.js` | cash sessions, `cash` state in the oracle, `cash-events`, waiting and the session end |
| `src/hand-state.js` | cash mode; straddle and rake passed to the independent engine |
| `src/simulator-controls.js`, `src/simulator-controls-ui.js`, `dashboard.html` | four formats, the "Cash game" row, panel text |
| `tools/test-table-035.cjs` | cash options and `--check-setup` |
| `tools/gameplay-acceptance-0362m3.cjs` | `--suite cash`, live hand count |
| `tools/lifecycle-acceptance-0362m2.cjs`, `tests/lifecycle-host-fixture.cjs` | cash formats |
| `windows/Configure-Simulator.ps1` | four formats, cash group |
| `tools/build.py`, `START.html` | `sim-cash.js` inlined |

## 6. Changed test expectations

Each change is marked in the test file with a "0.37.0 Milestone 3 (justified expectation change)" comment. None weakens a
check of behaviour that Milestone 3 keeps.

* `tests/game-format-0370m1.test.cjs`: Milestone 1 asserted that a cash ante, rake, straddle and rebuys are refused as "not
  implemented", and that only tournaments are simulator-implemented. These features are now implemented and validated.
  The refusals now tested are the unsupported ones: other straddle types, a big-blind ante, ICM, and invalid values. The load test that used a raked cash configuration as its "not implemented" example now uses tournament payouts,
  which are still not implemented; a raked cash configuration is now checked to save and load.
* `tests/sim-window-0370m2.test.cjs`: the format the Milestone 2 simulator refused was `cash-6max`. It is playable now, so
  the refused case is `cash-9max` (an unknown format).
* `tests/release-0370m1.test.cjs`, `tests/release-0370m2.test.cjs`: READ-ME-FIRST.txt and the changelog open with
  Milestone 3. The earlier sections are still checked to be present.

## 7. Scope kept

Not implemented, as instructed:
* solver integration or native decision execution;
* rising tournament blinds;
* big-blind antes;
* ICM and payouts.

No external poker application is connected. All decisions in the simulator come from the scripted test policy, the operator
or the Milestone 4.0 scripted bot.

The carried Milestone 4.0 known defects are not repaired, because none blocked correct cash play in the tests: seat-state
contradictions, untracked-hand refusals, unconfirmed input, cross-window mouse presses, deadline misses and intermittent
input-driver failures. The validation report gives the evidence for each.
