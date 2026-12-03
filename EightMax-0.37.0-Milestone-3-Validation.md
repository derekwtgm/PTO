# EightMax Test Workbench 0.37.0 Milestone 3 - Validation report

Release validated: `EightMax-Test-Workbench-0.37.0-Milestone-3.zip`, SHA-256
`b6096cf19ce278c953d29d2b79ea9c55c59df7e42bf640c7d47b55ea90fd264d` (1,538 entries).

**Where the tests ran.** Linux development containers, and GitHub-hosted runners: `windows-latest` (Windows Server 2025, 4 vCPU
Xeon 8370C, 16 GiB, one virtual display) and `ubuntu-latest`. **Nothing was run on your computer.** The tests that need it are
listed in `EightMax-0.37.0-Milestone-3-Deferred-Tests.md`.

**Display configurations actually achieved on Windows CI:**
* 1920 x 1080 at 100 %: achieved.
* 1920 x 1080 at 125 %: achieved.
* 3840 x 2160 at 125 % was requested but **could not be set**. The virtual display refused the mode
  (`DISP_CHANGE_BADMODE`), so that job ran at **1024 x 768 at 125 %**. **4K is untested.**
* The full acceptance, dialog and gameplay jobs ran at 1920 x 1080 at 100 %.

## 1. Headless cash hands (Linux, `tests/sim-cash-0370m3.test.cjs`)

Every hand is replayed by the independent rules engine (`hand-ledger.js`, with its own BigInt rake) and by the position
service. The session accounting is checked after every step.

| | cash-6max | cash-8max |
|---|---|---|
| Audited hands over ten configurations | 10,000 | 10,000 |
| Audit problems | 0 | 0 |
| Long session (one table, consecutive hands, seats changing) | 20,000 | 20,000 |
| Largest number of side pots in one hand | 5 | 7 |

The configurations and coverage counters are in `m370m3-evidence/cash-headless-coverage.json`. The counters cover straddles,
options, raked, capped and no-flop-no-drop hands, raked side pots, rebuys, top-ups, joins, leaves and sitting out.

The same suite holds:
* the targeted rules tests;
* eight mutation tests: deliberately wrong rake, straddle and settlement rules, each one detected by the audit;
* the determinism and engine-separation checks.

The suite passed on Linux and on every Windows launcher job: 29 passed, 0 failed, in the two cash suites.

## 2. Linux

| Test | Result |
|---|---|
| Runner `tools/m3-0370-tests.cjs all`, CI job `linux` (run 47204899646) | startup 7/7; cash 29/0/0; workbench 9/0/0; regression **309 passed, 0 failed, 2 skipped (33 suites)**; windows part NOT RUN (needs Windows) |
| Complete `node --test` suite of the release, Milestone 3 ZIP | 1,205 tests: 1,146 passed, **1 failed**, 58 skipped |
| Complete `node --test` suite of the Milestone 2 ZIP, same job | 1,162 tests: 1,103 passed, **1 failed**, 58 skipped |
| Each failing file alone, 3 times, both ZIPs | `http-029` and `input-driver-035`: 12 of 12 runs passed |

**The single failures are intermittent and are not regressions.**
* Milestone 3 failed `input-driver-035` (an emergency-stop timing test reported `busy`).
* Milestone 2 failed `http-029` (`abort_thre...` is not valid JSON).
* Both are host or driver timing tests of the unchanged Milestone 4.0 code. Both pass alone in both ZIPs, and the same files
  failed in both ZIPs in the previous run.

Development tree: 1,205 tests; 1,108 passed, 0 failed, 97 skipped. More tests are skipped there than in CI because tests that
need the bundled Windows or Linux runtime do not run in the container.

## 3. Windows CI

Runs on the committed ZIP:
* [47204899646](https://github.com/derekwtgm/PTO/actions/runs/47204899646), commit `0df2db7`: all jobs.
* [47212488885](https://github.com/derekwtgm/PTO/actions/runs/47212488885), commit `b66181f`: the cash gameplay jobs with a longer
  time budget. The ZIP is unchanged.

Results branches: `m3-0370-results/<run>-<job>`. Copies are in `m370m3-evidence/windows-ci-47204899646/`.

| Job | Result |
|---|---|
| package (ZIP SHA-256, extraction, integrity) | success |
| linux | success (section 2) |
| startup (`RUN-MILESTONE3-TESTS` startup checks on the extracted ZIP) | success: 114 passed, 5 skipped (build-only cases start no host) |
| full acceptance, Milestone 3 ZIP | **PASS: 143 passed, 0 failed, 0 warnings, 5 skipped** |
| full acceptance, Milestone 2 ZIP, same run | PASS: 143 / 0 / 0 / 5 (identical) |
| launcher 1920x1080-100 | PASS (see below) |
| launcher 1920x1080-125 | PASS |
| launcher "3840x2160-125" | PASS, **at 1024 x 768 / 125 %** |
| dialog tournament-6max, tournament-8max | success: 9 of 9 steps each |
| dialog cash-6max, cash-8max | success: 14 of 14 steps each |
| gameplay tournament-6max (campaign + stability) | success |
| gameplay tournament-8max (campaign + stability) | success |
| gameplay cash-6max, cash-8max | run 47204899646: **failure on the hand count only**; run 47212488885: see section 3.4 |

### 3.1 `RUN-0370-MILESTONE3-TESTS.cmd F` (launcher jobs)

On each of the three desktops, the launcher was started the way you would start it. It ran parts A to E and passed:
* startup: 7 of 7 checks;
* cash: 29 passed, 0 failed;
* workbench: 9 passed, 0 failed;
* regression: 307 passed, 0 failed, 4 skipped, in 33 suites.

In part E, real simulator windows played with autoplay:

| Desktop achieved | cash-6max hands per table | cash-8max hands per table | tournament-6max | tournament-8max |
|---|---|---|---|---|
| 1920 x 1080 / 100 % | 158, 151 | 150, 162 | 22, 2 | 34, 5 |
| 1920 x 1080 / 125 % | 158, 151 | 150, 162 | 22, 2 | 34, 5 |
| 1024 x 768 / 125 % (4K requested) | 158, 150 | 150, 162 | 22, 2 | 34, 5 |

On every cash table, part E checked:
* the audit: 0 problems;
* `reconciled: true` on every hand;
* no tournament end;
* straddles posted and rake collected.

The tournament tables play until one player is left. The second six-max table ended in hand 2 after two big all-ins, as
seeded. This is the same deterministic deal on every desktop.

### 3.2 Setup dialog

For each of the four formats, the real `Configure-Simulator.ps1` dialog was:
1. found through UI Automation and focused;
2. driven by keyboard: format, autoplay, Start;
3. checked through the simulator's command line and oracle.

Screenshots: `dialog-opened.png`, `dialog-filled.png`, `simulator-playing.png` for each format.

* **Cash formats.** The command line carried:
  * `--format cash-6max` or `cash-8max`;
  * `--stack-chips 10000 --ante-chips 0 --straddle-chips 200 --rake-percent 5 --rake-cap 300`;
  * `--rebuy automatic --top-up-below 5000 --cash-events`.

  The tables then played:

  | | cash-6max | cash-8max |
  |---|---|---|
  | Hands, every one straddled | 7 | 5 |
  | Rake (chips) | 1,346 | 1,200 |
  | Automatic rebuys | 4 | 8 |
  | Top-ups | 3 | 2 |

  On both tables the accounting reconciled, there was no tournament end, and no window was left after the stop.
* **Tournament formats.** They behaved as in Milestone 2; the cash group's values are not passed.

### 3.3 Workbench gameplay with real windows, capture and mouse input (tournaments)

| | tournament-6max | tournament-8max |
|---|---|---|
| Campaign | PASS: 63 hands (60 required), audit 64 hands / 0 problems | PASS: 66 hands, audit 67 / 0 |
| Two-table stability (closure, reopen, emergency stop) | PASS, audit 12 / 0 | PASS, audit 11 / 0 |

### 3.4 Workbench gameplay on cash tables (`--suite cash`, 2 tables, real windows, capture and mouse input)

**Run 47204899646** (40-minute budget, 120 hands required): **FAIL on the hand count only.** Every correctness check passed:

| Check | cash-6max | cash-8max |
|---|---|---|
| Cash hands completed (120 required) | **78** | **61** |
| Confirmed actions per table | 702, 702 | 707, 708 |
| Incorrect actions / invalid wagers (oracle) | 0 / 0 | 0 / 0 |
| Missed state transitions | 0 | 0 |
| Reconstruction failures, untracked hands needing a decision | 0, 0 | 0, 0 |
| Stalls; tournament end on a cash table | none; 0 | none; 0 |
| Session accounting reconciles on both tables | yes (rake 8,774 and 8,558 chips) | yes (rake 8,683 and 7,805) |
| Straddles / straddle options / raked hands / capped / no-flop-no-drop / side-pot hands | 77 / 35 / 77 / 44 / 1 / 20 | 63 / 19 / 60 / 50 / 1 / 28 |
| Joins / leaves / sit-outs / sit-ins / automatic rebuys / top-ups | 6 / 8 / 5 / 4 / 39 / 22 | 5 / 7 / 8 / 7 / 52 / 27 |
| Independent audit | 80 hands, 0 problems | 63 hands, 0 problems |

The Workbench on the 4 vCPU hosted runner, with the real input pacing (mouse movement of at least 140 ms per action) made
about two hands per minute. The 120-hand requirement was **not lowered**. Instead, the time budget was raised to 120 minutes
in run 47212488885, with the same ZIP:

**Result pending:** run 47212488885 was still running when this version of the report was committed. The final commit of this branch replaces this paragraph with its result.

## 4. Known defects carried from Milestone 4.0 (not repaired)

The full acceptance gameplay runs the same scenarios on both ZIPs, on the same runner type and in the same run. The counters
below are summed over all scenarios of each suite.

| Counter | M3 acceptance | M2 acceptance | M3 stability | M2 stability |
|---|---|---|---|---|
| Deadline misses | 0 | 0 | 3 | 3 |
| Uncertain or unconfirmed input | 0 | 0 | 9 | 9 |
| Refused readings | 10 | 9 | 0 | 0 |
| Untracked hands (of which needing input) | 4 (1) | 4 (1) | 0 | 0 |
| Missed state transitions | - | - | 1 | 1 |
| Clean refusals | - | - | 32 | 30 |

Milestone 3 behaves like Milestone 2. Deadline misses and unconfirmed input still occur in the stability suite, which runs
under deliberate load; they are within the suite's limits, and the suite passes. Milestone 3 does not claim to have repaired:
* seat-state contradictions;
* refusals of untracked hands;
* unconfirmed input;
* the cross-window mouse press;
* deadline misses;
* the intermittent input-driver and host test failures (section 2).

On the cash tables (section 3.4), none of these blocked correct play. There were no untracked hands that needed a decision, no
reconstruction failures, no missed transitions and no incorrect actions.

## 5. Changed test expectations

Listed in the development report, section 6. No test was disabled and no acceptance limit was lowered. The cash hand target of
the CI request stayed at 120; only the time allowed was raised.
