# EightMax Test Workbench 0.37.0 Milestone 5: changed test expectations

Milestone 5 changes the expectations of six existing test files:

- three because a reserved feature is now implemented (sections 1 to 3);
- four because READ-ME-FIRST.txt and the changelog now open with Milestone 5 (section 5; `release-0370m2` is in both groups).

It also extends one test fixture (section 4).

No test was disabled, skipped or removed, and no acceptance limit was lowered. The changes in sections 1 to 3 follow from features that earlier milestones **reserved** and Milestone 5 **implements**:

- Up to Milestone 4, these tests checked that the feature was refused as *not implemented*.
- They now check that it is validated: a valid configuration is accepted, an invalid one is refused with a specific code.

## 1. `tests/game-format-0370m1.test.cjs`

### Tournament reservations

Up to Milestone 4, four tournament settings were reserved. Each was expected to be refused with `feature-not-implemented`:

- payouts;
- the ICM payoff model;
- blind progression;
- the big-blind ante.

They are implemented in Milestone 5. The test now checks that each is **validated**. It has 11 assertions in place of 4:

| setting | now refused with | now accepted |
|---|---|---|
| payouts | `invalid-tournament`: places not in basis points adding up to 10,000, or no prize pool | a valid payout block |
| the ICM payoff model | `invalid-combination`: without payouts | ICM with payouts |
| blind progression | `invalid-tournament`: unknown progression `timed`, or a timed level other than the last without its seconds | two timed levels |
| big-blind ante | `invalid-ante`: an ante above the big blind | an ante of one big blind |

Two cash-game refusals are **added**:

- the big-blind ante stays a tournament setting (`feature-not-implemented` in cash);
- ICM is refused in cash games (`invalid-combination`).

### Save and load

The save test used an invalid payout block to show that a reserved feature cannot be saved. It now expects `invalid-tournament`, and checks that a valid payout block saves and loads back. The forged-file check, a file with an invalid block written past the validator, is unchanged apart from the code it expects.

## 2. `tests/engine-compat-0370m4.test.cjs`

**Before.** Assessing EightMax 5.25 for `payoff.icm` and `ante.big-blind` gave two `workbench-cannot-represent` reasons: the engine supported them and the Workbench's configuration did not.

**Now.** The Workbench represents both, so there are 0 such reasons. The test also checks the compatibility table (`src/engine-compat.js`):

- the big-blind ante is **played** by the simulator;
- ICM is **not played**. It is offline analysis.

## 3. `tests/release-0370m2.test.cjs`

This test lists the modules the Milestone 2 simulator modules may require. `./tournament-structure.js` is added to that list. It is pure data and arithmetic, with no file access, no process and no solver.

All other checks of the test are unchanged:

- no `fs`;
- no `child_process`;
- no network;
- no solver.

## 4. Fixture: `tests/lifecycle-host-fixture.cjs`

This is not an expectation change: the fake desktop host **accepts** an optional tournament structure. Without one, it sets up the table exactly as before (blinds 50 / 100, ante 10). The gameplay acceptance tool uses it when it runs with `--structure` in fake mode.

## 5. READ-ME-FIRST.txt and the changelog now open with Milestone 5

This is the same change every milestone has made to these tests.

| test | before | now |
|---|---|---|
| `release-0370m1` | READ-ME-FIRST opens with Milestone 1, 2, 3 or 4 | ... or 5 |
| `release-0370m2` | Milestone 2, 3 or 4 | ... or 5 |
| `release-0370m3` | Milestone 3 or 4 | ... or 5 |
| `release-0370m4` | Milestone 4 | Milestone 4 or 5 |

In `release-0370m4`, the changelog's Milestone 4 entry is now looked for on any line, not only on the first. This is the form the Milestone 1 to 3 tests already use: the Milestone 5 entry is now first.

The Milestone 1 to 4 documents themselves still ship, unchanged.

## 6. Earlier milestone tests that now see a different START.html

The release tests of earlier milestones check that `START.html` embeds the current sources:

- `release-0370m2`;
- `release-0370m3`;
- `release-0370m4`.

Their expectations are unchanged. They pass because `START.html` is rebuilt from the changed sources, and `SHA256SUMS.txt` is regenerated when the release is packaged.
