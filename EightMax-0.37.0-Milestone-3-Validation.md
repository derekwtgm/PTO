# EightMax Test Workbench 0.37.0 Milestone 3 - Validation report

Release validated: `EightMax-Test-Workbench-0.37.0-Milestone-3.zip`, SHA-256
`2624134513b9f77c11b65841d50b3cabaf800efc617bd76e3e140a1c6ebeae2a` (1,538 entries).

**Where the tests ran.** Linux development containers, GitHub-hosted runners (`windows-latest`: Windows Server 2025 Datacenter,
2 cores / 4 threads, 16 GiB, one virtual display; `ubuntu-latest`), and, for `RUN-0370-MILESTONE3-TESTS.cmd F` only, **your computer**
(section 6). The other tests that need your computer are listed in `EightMax-0.37.0-Milestone-3-Deferred-Tests.md`.

**Display configurations actually achieved on Windows CI:**
* 1920 x 1080 at 100 %: achieved.
* 1920 x 1080 at 125 %: achieved (monitor DPI 120).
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
| Runner `tools/m3-0370-tests.cjs all`, CI job `linux` (run 47226292434) | startup 7/7; cash 29/0/0; workbench 10/0/0; regression **309 passed, 0 failed, 2 skipped (33 suites)**; windows part NOT RUN (needs Windows) |
| Complete `node --test` suite of the release, Milestone 3 ZIP | 1,206 tests: 1,146 passed, **2 failed**, 58 skipped |
| Complete `node --test` suite of the Milestone 2 ZIP, same job | 1,162 tests: 1,104 passed, 0 failed, 58 skipped |
| The failing file alone, 3 times, both ZIPs | `windows-repairs-028`: 6 of 6 runs passed |

**The two failures are intermittent and are not regressions.**
* Both are in `windows-repairs-028`, a Mono protocol harness of the unchanged Milestone 4.0 desktop host. The first failed with
  `SocketException: Address already in use` when it bound its port; the second, the shutdown test, ran after it in the same
  file.
* The file passes alone 3 times out of 3 in both ZIPs.
* In the earlier runs, other host and driver timing tests failed in the same way: `input-driver-035` (Milestone 3 ZIP) and
  `http-029` (Milestone 2 ZIP) in run 47204899646. Each passed alone.

Development tree: 1,206 tests; 0 failed. More tests are skipped there than in CI, because tests that need the bundled Windows or
Linux runtime do not run in the container.

## 3. Windows CI

Runs:
* [47226292434](https://github.com/derekwtgm/PTO/actions/runs/47226292434), commit `ac9fdc6`, **this ZIP**: all jobs. **Primary
  evidence.**
* [47238995867](https://github.com/derekwtgm/PTO/actions/runs/47238995867), commit `80494f5`, **this ZIP**: the full acceptance of both ZIPs
  repeated (started by hand on the branch, because GitHub did not start a run for the push). Nothing in the release changed.
* Earlier packages (history; their defects are repaired in this ZIP, see the development report, section 5):
  * [47204899646](https://github.com/derekwtgm/PTO/actions/runs/47204899646), commit `0df2db7`, ZIP `b6096cf1...`: all jobs. The
    cash gameplay failed on its hand count only (40-minute budget: 78 and 61 hands of the 120 required).
  * [47212488885](https://github.com/derekwtgm/PTO/actions/runs/47212488885), commit `b66181f`, same ZIP: the cash gameplay with a
    120-minute budget. Both runs were emergency-stopped after about 61 minutes by the expiry of the acceptance tool's 1-hour QA
    authorization (six-max at 119 hands; eight-max at 92 hands, after both tables had also been safety-paused once for
    unconfirmed input). The tool now requests an authorization that covers the run; the 8-hour limit is unchanged.

Results branches: `m3-0370-results/<run>-<job>`. Copies are in `m370m3-evidence/windows-ci-<run>/`.

| Job (run 47226292434) | Result |
|---|---|
| package (ZIP SHA-256, extraction, integrity) | success |
| linux | success (section 2) |
| startup (`RUN-MILESTONE3-TESTS` startup checks on the extracted ZIP) | success: 114 passed, 0 failed, 5 skipped (build-only cases start no host) |
| launcher 1920x1080-100 | PASS (section 3.1) |
| launcher 1920x1080-125 | PASS |
| launcher "3840x2160-125" | PASS, **at 1024 x 768 / 125 %** |
| dialog tournament-6max, tournament-8max | success: 9 of 9 steps each |
| dialog cash-6max, cash-8max | success: 14 of 14 steps each |
| gameplay tournament-6max (campaign + stability) | success |
| gameplay tournament-8max (campaign + stability) | success |
| **gameplay cash-6max, cash-8max** | **success: 120 hands each, every check passed (section 3.4)** |
| full acceptance, Milestone 3 ZIP | **FAIL: 142 passed, 1 failed, 0 warnings, 5 skipped** (section 3.5) |
| full acceptance, Milestone 2 ZIP | **no result**: the hosted runner lost communication with GitHub after 66 minutes (no log, no results) |
| *repeat run 47238995867:* full acceptance, Milestone 3 ZIP | **PASS: 143 / 0 / 0 / 5** |
| *repeat run 47238995867:* full acceptance, Milestone 2 ZIP | PASS: 143 / 0 / 0 / 5 (identical) |

### 3.1 `RUN-0370-MILESTONE3-TESTS.cmd F` (launcher jobs)

On each of the three desktops, the launcher was started the way you would start it. It ran parts A to E and passed:
* startup: 7 of 7 checks;
* cash: 29 passed, 0 failed;
* workbench: 10 passed, 0 failed;
* regression: 307 passed, 0 failed, 4 skipped, in 33 suites.

In part E, real simulator windows played with autoplay:

| Desktop achieved | cash-6max hands per table | cash-8max hands per table | tournament-6max | tournament-8max |
|---|---|---|---|---|
| 1920 x 1080 / 100 % | 158, 151 | 150, 161 | 22, 2 | 34, 5 |
| 1920 x 1080 / 125 % | 158, 151 | 150, 162 | 22, 2 | 34, 5 |
| 1024 x 768 / 125 % (4K requested) | 158, 151 | 150, 162 | 22, 2 | 34, 5 |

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

  On both tables the accounting reconciled (for example, six-max: 115,258 on the table + 1,346 rake + 9,700 taken away = 126,304
  bought in), there was no tournament end, and no window was left after the stop.
* **Tournament formats.** They behaved as in Milestone 2; the cash group's values are not passed.

### 3.3 Workbench gameplay with real windows, capture and mouse input (tournaments, Milestone 2 regression)

| | tournament-6max | tournament-8max |
|---|---|---|
| Campaign | PASS: 63 hands (60 required), audit 64 hands / 0 problems | PASS: 66 hands, audit 67 / 0 |
| Two-table stability (closure, reopen, emergency stop) | PASS, audit 12 / 0 | PASS, audit 12 / 0 |

The hand counts are the same as for the Milestone 2 ZIP in its own CI.

### 3.4 Workbench gameplay on cash tables (`--suite cash`, 2 tables, real windows, capture and mouse input)

Run 47226292434, 120 hands required, 120-minute budget: **PASS on both formats, 10 of 10 checks each.**

| Check | cash-6max | cash-8max |
|---|---|---|
| Cash hands completed (120 required) | **120** (in 60 min) | **120** (in 79 min) |
| Confirmed actions per table | 1,048, 1,048 | 1,375, 1,376 |
| Incorrect actions / invalid wagers (oracle) | 0 / 0 | 0 / 0 |
| Missed state transitions | 0 | 0 |
| Reconstruction failures, untracked hands, untracked hands needing a decision | 0, 0, 0 | 0, 0, 0 |
| Stalls, unexpected pauses, safety pauses; tournament end on a cash table | none; 0 | none; 0 |
| Session accounting reconciles on both tables | yes (rake 13,766 and 14,112 chips) | yes (rake 17,433 and 16,400) |
| Straddles / straddle options / raked hands / capped / no-flop-no-drop / side-pot hands | 115 / 53 / 119 / 73 / 1 / 27 | 122 / 35 / 119 / 105 / 1 / 57 |
| Joins / leaves / sit-outs / sit-ins / automatic rebuys / top-ups | 11 / 11 / 9 / 7 / 50 / 32 | 11 / 14 / 10 / 9 / 122 / 49 |
| Independent audit | 122 hands, 0 problems | 122 hands, 0 problems |
| Unconfirmed input; deadline misses; refused readings | 2, both caused by the test's own stop at the end (counted as `uncertainByTestStop`); 0; 0 | 0; 0; 0 (2 clean refusals) |

The pacing on the hosted runner is about two hands per minute with the real input pacing (mouse movement of at least 140 ms per
action, about 3.2 s per input operation including scheduling). The hand target was **not lowered**.

The safety pauses for unconfirmed input that ended run 47212488885's eight-max tables (section 3) did **not** recur in this run.
They are the carried Milestone 4.0 defect (section 4), which is intermittent; nothing found points to a cause specific to cash
tables. The CI now uploads the evidence files of any such event (`unconfirmed-*.json` with before and after screenshots).

### 3.5 Full acceptance (`RUN-0362-MILESTONE3.1-TESTS.cmd C`)

**Run 47226292434, Milestone 3 ZIP: FAIL, 142 passed, 1 failed.** Every other part passed: the complete regression suite (1,157
passed, 0 failed, 49 skipped), lifecycle A-K, gameplay T1-T3, T5, T5P and T6, and the multi-table stability M1, M2, M5 and M8.

The failed check is in scenario **T4** (think-time holds: one seat acting on consecutive streets with every control hidden), a
tournament scenario of Milestone 4.0:
* `no controls-disagree refusal`: **failed**, with one `controls-disagree` refusal of a reading;
* every other T4 check passed: 15 of 15 actions confirmed, every one matching the dealer; no incorrect click; no safety pause;
  no unconfirmed input; no deadline miss.

A refused reading is one of the carried Milestone 4.0 defects (section 4). T4 passed in the three Milestone 4.0 CI runs, in run
47204899646 on the Milestone 3 code with the same reader, and again in the repeat run 47238995867 on this ZIP (no refusal at all in T4). Milestone 3 changes nothing in the reader or in tournament tables.
**It is reported as a failure, not as a pass.**

**Repeat run 47238995867, same ZIP and runner type, both ZIPs: PASS.**

| | Milestone 3 ZIP | Milestone 2 ZIP |
|---|---|---|
| Checks | **143 passed, 0 failed, 0 warnings, 5 skipped** | 143 passed, 0 failed, 0 warnings, 5 skipped |
| Gameplay acceptance T1-T6, T5P | 7 of 7 scenarios, 68 checks | 7 of 7, 68 checks |
| Multi-table stability M1, M2, M5, M8 | 4 of 4, 20 checks | 4 of 4, 20 checks |

So the full acceptance of this ZIP failed once (run 47226292434) and passed once (run 47238995867). Both results are reported.
The T4 failure is consistent with the intermittent refused readings of Milestone 4.0; it is not shown to be repaired.

## 4. Known defects carried from Milestone 4.0 (not repaired)

The full acceptance gameplay runs the same scenarios on both ZIPs, on the same runner type and in the same run. The counters
below are summed over all scenarios of each suite.

| Counter | M3, run 47226292434 | M3, run 47238995867 | M2, run 47238995867 | M3 (old ZIP), run 47204899646 | M2, run 47204899646 |
|---|---|---|---|---|---|
| Acceptance: refused readings | 9 (1 of them `controls-disagree` in T4) | 7 | 7 | 8 | 7 |
| Acceptance: untracked hands (needing input) | 1 (0) | 1 (0) | 1 (0) | 1 (0) | 1 (0) |
| Acceptance: deadline misses | 0 | 0 | 0 | 0 | 0 |
| Stability: deadline misses | 1 | 1 | 1 | 1 | 1 |
| Stability: uncertain or unconfirmed input | 9 | 8 | 6 | 9 | 9 |
| Stability: missed state transitions | 0 | 1 | 0 | 1 | 1 |
| Stability: clean refusals | 31 | 31 | 30 | 32 | 30 |

The counters are summed over the scenarios of each suite, from `gameplay-acceptance.json` and `gameplay-stability.json` (copies in
`m370m3-evidence/windows-ci-<run>/full-<zip>/`). They are computed the same way for every column. They replace the table of the
previous version of this report, which summed the per-table values differently.

Milestone 3 behaves like Milestone 2. Deadline misses and unconfirmed input still occur in the stability suite, which runs
under deliberate load; they are within the suite's limits, and the suite passes. Milestone 3 does not claim to have repaired:
* seat-state contradictions;
* refused readings (including `controls-disagree`, section 3.5) and refusals of untracked hands;
* unconfirmed input (it safety-paused both eight-max cash tables once in run 47212488885);
* the cross-window mouse press;
* deadline misses;
* the intermittent input-driver and host test failures (section 2).

In the passing cash runs (section 3.4), none of these blocked correct play. There were no untracked hands that needed a decision,
no reconstruction failures, no missed transitions and no incorrect actions.

## 5. Changed test expectations

Listed in the development report, section 6. No test was disabled and no acceptance limit was lowered. The cash hand target of
the CI request stayed at 120; only the time allowed was raised, and the acceptance tool's QA authorization now covers the run
(still at most 8 hours).

## 6. `RUN-0370-MILESTONE3-TESTS.cmd F` on your computer (deferred test 1)

You ran the launcher on 2026-12-03 at 19:49 (local time) and sent back `Milestone0.37.0-M3-20261203-194958-all.zip`. A copy without
your user name in the paths is in `m370m3-evidence/target-pc-20261203-194958/`.

| | Result |
|---|---|
| Machine reported | Windows 10.0.26300 x64 (Windows 11), 13th Gen Intel Core i7-13700F (24 logical processors), 15.8 GiB |
| Display scaling | **125 %** (every simulator window reported DPI 120) |
| Resolution | **not recorded** by the launcher; it was not measured, so 3840 x 2160 is not confirmed by this run |
| Overall | **PASS** in 16 min 23 s, no part skipped |
| A startup | 7 of 7 checks; package integrity 1,537 of 1,537 files; the 500-hand audited cash session per format passed |
| B cash simulator | 29 passed, 0 failed |
| C Workbench (fake host) | 10 passed, 0 failed |
| D regression | 307 passed, 0 failed, 4 skipped, in 33 suites |
| E real simulator windows (autoplay) | cash-6max [158, 151], cash-8max [150, 162], tournament-6max [22, 2], tournament-8max [34, 5] hands per table |

I also read the eight oracle files in the ZIP myself:
* no `audit-problem` line on any table;
* every cash `hand-complete` line has `reconciled: true`;
* the final totals add up on all four cash tables (for example, six-max table 1: 297,140 on the table + 36,566 rake + 1,231,028
  taken away = 1,564,734 bought in).

The hand counts are identical to the CI launcher job at 1920 x 1080 / 125 %, as expected: the deal is seeded.

**What this run does not cover.** Part E plays with the simulator's autoplay; the Workbench does not read the tables or move the
mouse in it. The Workbench playing cash tables with real mouse input on your monitor (deferred test 4) and the readability checks
(tests 2 and 3) are still open.
