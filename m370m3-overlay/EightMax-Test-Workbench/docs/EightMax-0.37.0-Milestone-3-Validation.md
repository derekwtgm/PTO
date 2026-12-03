# EightMax Test Workbench 0.37.0 Milestone 3 - Validation report

Status: development validation on Linux complete; Windows CI results are recorded in the repository copy of this report and in
`WINDOWS-VALIDATION-0.37.0-M3.json` next to the release ZIP. The run on your own computer is pending
(see `EightMax-0.37.0-Milestone-3-Deferred-Tests.md`). Nothing here was run on your computer.

## 1. Headless cash hands (Linux, `tests/sim-cash-0370m3.test.cjs`)

Every hand is replayed by the independent rules engine (`hand-ledger.js`, BigInt rake) and the position service; the session
accounting is checked after every step.

| | cash-6max | cash-8max |
|---|---|---|
| Audited hands over ten configurations | 10,000 | 10,000 |
| Audit problems | 0 | 0 |
| Long session (one table, consecutive hands, seats changing) | 20,000 | 20,000 |

The configurations are:
* 100 BB with no rake and no straddle;
* 20 BB, 5 % rake capped at 3 BB, automatic minimum rebuys;
* 50 BB, 4.5 % rake with no cap and no-flop-no-drop off;
* 100 BB, 2 BB straddle, 5 % rake with caps by number of players;
* 200 BB, 3 BB straddle, 10 % rake capped at 5 BB, manual rebuys;
* custom 37 BB, ante 10, top-ups;
* mixed stacks from 20 to 200 BB, 2 BB straddle, ante 5;
* short-handed, three seated, with players joining and leaving;
* heads-up only;
* 25/50 blinds with a passive policy.

The coverage per format (straddles, options used, raked, capped and no-flop-no-drop hands, raked side pots, rebuys, top-ups,
joins, leaves, sitting out) is in `cash-headless-coverage.json` in the evidence folder of the repository.

The suite also covers:
* targeted rules tests: rake rounding, cap, caps by players, no-flop-no-drop, side-pot allocation, uncalled bets, dead money,
  straddle order, option, re-raises, skipped straddles, refused straddle types and configurations, session operations,
  rebuys, top-ups, the session end and effective stacks;
* mutation tests: eight deliberately wrong cash rules, each detected by the audit;
* determinism;
* engine separation.

## 2. Linux suites (development tree)

| Part (runner `tools/m3-0370-tests.cjs`) | Result |
|---|---|
| cash (2 suites) | 29 passed, 0 failed |
| workbench (2 suites: cash, Milestone 2 six-max) | 9 passed, 0 failed |
| regression (31 suites) | see section 5 |

## 3. Windows CI

See the repository copy of this report.

## 4. Known defects carried from Milestone 4.0

Not repaired in Milestone 3. See the repository copy of this report for the evidence observed in CI.

## 5. Changed test expectations

Listed in the development report, section 6.
