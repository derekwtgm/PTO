# EightMax Test Workbench 0.37.0 Milestone 5: validation

**Release:** `EightMax-Test-Workbench-0.37.0-Milestone-5.zip`, SHA-256 `db524a4be0f8734bfb2ef7ebcd24e68350348f0c75d17629e990b9beb78de829`, 1,675 entries, commit `99c5ec4` on `workbench-0370-milestone-5` (third package).

**Where the tests ran:**

- the Linux development container;
- GitHub-hosted runners: `windows-latest` (Windows Server 2025, one virtual display) and `ubuntu-latest`.

**Nothing ran on your computer.** The tests that need it are listed in `EightMax-0.37.0-Milestone-5-Deferred-Tests.md`. None of them is reported as passed.

**Windows CI run of the final package:** [47359422143](https://github.com/derekwtgm/PTO/actions/runs/47359422143), conclusion **success** (attempt 2: only the Milestone 4 baseline's full acceptance was re-run, after its runner was lost).

- The results are on the branches `m5-0370-results/47359422143-*`.
- Curated copies are in `m370m5-evidence/windows-ci-47359422143/`, without the raw oracle logs (`*.jsonl`), which stay on the branches.

Two earlier packages were tested in runs [47343820342](https://github.com/derekwtgm/PTO/actions/runs/47343820342) and [47354159804](https://github.com/derekwtgm/PTO/actions/runs/47354159804). Their failures led to repairs (section 6).

## 1. Summary (final package, run 47359422143)

| area | result |
|---|---|
| package: the committed ZIP against its SHA-256 file, strict verification from a fresh extraction | PASS: 1,674 of 1,674 listed files verified |
| Linux: complete `node --test` suite of the Milestone 5 ZIP | 1,293 tests: 1,241 passed, **1 failed** (`http-029`, timing; section 2), 51 skipped |
| Linux: complete suite of the Milestone 4 ZIP, same job | 1,255 tests: 1,203 passed, 1 failed (the same `http-029`), 51 skipped |
| Linux: runner `tools/m5-0370-tests.cjs --mode all` | PASS. The windows part was NOT RUN (it needs Windows). |
| `RUN-0370-MILESTONE5-TESTS.cmd G` on Windows, 1920 × 1080 / 100 % | PASS (section 3) |
| the same, 1920 × 1080 / 125 % | PASS |
| the same, requested at 3840 × 2160 / 125 % | PASS, but **at 1024 × 768 / 125 %**: the virtual display does not offer 3840 × 2160 (`DISP_CHANGE_BADMODE`) |
| setup dialog, Tournament structure group, six-max and eight-max (real dialog, UI Automation and keys) | PASS: 14 of 14 steps each (section 4) |
| dashboard section "Tournament structure and ICM" and the Milestone 5 suites, Windows and Ubuntu | PASS on both: 31 passed, 0 failed, 0 skipped |
| startup checks of the extracted ZIP on Windows | PASS: 114 passed, 0 failed, 0 warnings, 5 skipped; cleanup stopped nothing |
| full acceptance (`RUN-0362-MILESTONE3.1-TESTS.cmd C`), Milestone 5 ZIP | PASS: 143 passed, 0 failed, 0 warnings, 5 skipped |
| full acceptance, Milestone 4 ZIP (baseline) | PASS: 143 / 0 / 0 / 5 in the re-run of that job. Its first attempt gave no result: the hosted runner lost contact with GitHub after 74 minutes (section 5). |
| gameplay with real windows: **progressive blinds**, six-max, turbo by hands (3 hands a level), big-blind ante | PASS: campaign of 72 hands (6 tournaments, 20 level changes, up to level 6) and 2-table stability |
| the same, eight-max | PASS: 67 hands (6 tournaments, 20 level changes, up to level 6) and 2-table stability |
| gameplay with real windows, fixed blinds (regression): eight-max tournament | PASS: 66 hands, stability |
| gameplay with real windows (regression): six-max cash | PASS: 10 of 10 checks, 120 hands |

**Every gameplay run had:**

- no incorrect action or invalid wager;
- no hand-reconstruction failure;
- no untracked hand that needed a decision;
- 0 problems in the independent audit of every hand, including the level of every hand and the big-blind ante.

## 2. Linux

| run | result |
|---|---|
| development container, complete suite of the final tree before the third package | 1,292 tests: 1,194 passed, 0 failed, 98 skipped |
| development container, after the third package's changes | the affected suites: `release-0370m5`, `release-0370m4`, `release-integrity-0362m31`, `runner-0362m31`, `windows-findings-0362m3` (43 passed, 0 failed) |
| CI job `linux`, both ZIPs | 1 failure each: `http-029` "every corpus request gets its expected status". Alone, the file passed 3 times out of 3 in both ZIPs. Run 47343820342 also had `input-driver-035`, which also passed 3 of 3 alone. These are the host-timing failures known since Milestone 3. Milestone 5 does not change the host. |

More tests are skipped in the development container than in CI, because the tests that need Mono, Xvfb or Playwright with the bundled tools skip there.

## 3. `RUN-0370-MILESTONE5-TESTS.cmd G` on Windows

The same on all three desktops:

| part | result |
|---|---|
| startup verification | PASS: 7 checks, including the integrity of all 1,674 files, the default tournament unchanged (0.5 / 1 BB, individual ante 0.1 BB), ICM not referred to by any gameplay module, no solver connected |
| tournament rules (structures, antes, payouts, session, save and load, tracking) | PASS: 28 passed, 0 failed, 3 skipped. The 3 skipped tests run elsewhere: the dashboard test (no Playwright on this runner; it runs in the dashboard jobs) and the two "NOT RUN off Windows" checks, whose real part is the windows part below. |
| offline ICM calculator | PASS: 6 passed, 0 failed |
| headless campaign, 1,000 complete tournaments per format | PASS: six-max 1,000 / 1,000, 20,456 hands; eight-max 1,000 / 1,000, 20,688 hands; 0 audit problems |
| Milestone 4, 3, 2, 1 and 4.0 regression | PASS: 392 passed, 0 failed, 7 skipped |
| tournament session in a real window, six-max | PASS: 16 of 16 (below) |
| tournament session in a real window, eight-max | PASS: 16 of 16 |
| Milestone 3 simulator windows regression | PASS |

**Engine and folder watch.** The only engine processes seen were 2 runs of the bundled EightMax 5.1 `native\mwcli.exe` (SHA-256 `b3e675bf…2f72`), used by the unchanged Milestone 4.0 suites. No file in the application folder was created or changed.

### 3.1 The tournament session in a real window

Turbo by hands (3 hands a level), big-blind ante, 100 BB, three places paid on a pool of 1,000.

| step | six-max | eight-max |
|---|---|---|
| hands dealt by autoplay in the real window | yes | yes |
| pause: no hand for 5 s, the session reports paused | yes | yes |
| resume: hands continue | yes | yes |
| the blind level went up before the save | level 2: 100 / 200, ante 200, big-blind | the same |
| save between hands, versioned file | after hand 6, 2 players left | after hand 6, 3 players left |
| a corrupted copy (one digit of the body changed) | refused: `corrupted-state` (CRC-32 mismatch) | the same |
| a copy with version 99 | refused: `incompatible-version` | the same |
| the intact save | accepted | accepted |
| a **new process** resumed it: hand, level of the next hand, players left | hand 6; level 3 (hand 7 opens level 3); 2 players | hand 6; level 3; 3 players |
| played to the end after the resume | yes, 17 hands in all, up to level 6 | yes, 14 hands, up to level 5 |
| finishing places | 1 to 6 | 1 to 8 |
| prizes | 500 / 300 / 200, 1,000 paid of 1,000 | the same |
| independent audit before and after the restart | 0 problems; at least one hand audited after the restart | the same |

The first attempt (seed 5) was used on every desktop. No repeat was needed.

## 4. Setup dialog: the Tournament structure group

`START-POKER-SIMULATOR.cmd` was started. The real dialog was driven as follows:

1. the format was chosen with keys;
2. autoplay was ticked;
3. in the Tournament structure group, the blind structure was set to "Turbo by hands: 8 hands a level, BB ante", and the payouts to "Three places 50 / 30 / 20 %";
4. Start was pressed.

| check | six-max | eight-max |
|---|---|---|
| the simulator's command line carries `--structure turbo-hands --payout top-3 --prize-pool 1000` | yes | yes |
| the blinds went up between hands (oracle `level-change`, big-blind ante) | 3 level changes (hands 9, 17, 25) | 1 (hand 9) |
| a finished tournament paid the pool exactly | 500 / 300 / 200, 1,000 of 1,000 | the same |
| independent audit | 0 problems | 0 problems |

Screenshots of the dialog and the table are in `m370m5-evidence/windows-ci-47359422143/dialog-*/`. The CI desktop is 1024 × 768, not your monitor; dialog readability at 4K is deferred.

## 5. Full acceptance and the carried Milestone 4.0 defects

| run | Milestone 5 ZIP | Milestone 4 ZIP (baseline) |
|---|---|---|
| 47343820342 (first package) | PASS 143 / 0 / 0 / 5 | **FAIL 137 / 6 / 0 / 5**: in the multi-table stage, the desktop host stopped answering (`fetch failed`) and the stage timed out after 7,200 s |
| 47354159804 (second package) | PASS 143 / 0 / 0 / 5 | PASS 143 / 0 / 0 / 5 |
| 47359422143 (final package) | PASS 143 / 0 / 0 / 5 | first attempt: no result ("The hosted runner lost communication with the server" after 74 minutes); re-run of that job (attempt 2): **PASS 143 / 0 / 0 / 5** |

The two baseline problems happened with the **unchanged Milestone 4 ZIP**. The same ZIP passed in run 47354159804, in the re-run of 47359422143 and in the Milestone 4 CI. The Milestone 5 ZIP passed all three of its full acceptance runs.

**Possible cause, not proven.** The Milestone 4 ZIP still has the cleanup defect repaired in this milestone (development report, defect 8). That defect can stop the Windows session processes the runner itself needs. The job left no log, so this cannot be confirmed.

**Counters of the carried defects.** These are sums over the stability scenarios M1, M2, M5 and M8 of the full acceptance:

| counter | run 47343820342 M5 | run 47354159804 M5 / M4 | run 47359422143 M5 / M4 (re-run) |
|---|---|---|---|
| deadline misses | 1 | 2 / 1 | 2 / 1 |
| uncertain or unconfirmed input | 8 | 4 / 11 | 8 / 7 |
| refused readings | 0 | 1 / 0 | 0 / 0 |
| clean refusals | 31 | 32 / 28 | 32 / 33 |
| untracked hands; misdirected (cross-window) presses | 0 / 0 | 0 / 0 and 0 / 0 | 0 / 0 and 0 / 0 |

- These are the same kinds and ranges as in Milestones 1 to 4, and the Milestone 5 and Milestone 4 ZIPs are within the same range of each other. The stability scenarios accept flagged, unconfirmed or refused actions as long as no wrong action is applied.
- **None of the carried defects is repaired.** Deadline misses and unconfirmed input still occur on hosted Windows.
- The seat-state contradictions and the cross-window press were not observed. The CI does not run the long 30-minute multi-table workloads in which Milestone 4.0 observed them, so this is not evidence that they are repaired.
- The carried defect "Pot has no eligible player" **is** repaired on the simulator side. The evidence is the constructed test in `tournament-session-0370m5` and the independent audit (development report, 4.1).

## 6. Earlier packages: what CI found

| run | failure | cause | repair |
|---|---|---|---|
| 47343820342 | setup dialog, both formats: the simulator was started as a **cash** game | the CI helper's keys reached the format list (UI Automation exposes the combo boxes as panes; `SetFocus` did nothing) | the helper clicks the combo box and checks the focus before any key (defect 5) |
| 47343820342 | launcher, all three desktops: tournament session six-max, 14 of 15 | the resume check compared with a summary taken after the save, while autoplay kept dealing | the check compares with the save file (defect 6) |
| 47343820342 | eight-max session passed, but its resume played no hand | the save came after the deciding hand | at least one hand after the restart is required; 100 BB stacks; next seed if needed (defect 7) |
| 47354159804 | startup: all 113 checks passed, then the job broke (0xC0000142) | the Milestone 3.1 cleanup stopped `csrss`, `winlogon`, `dwm` and `fontdrvhost` of another Windows session (parent process id reuse) | never a system process or a process of another session (defect 8, `windows/M31-Lib.ps1`) |
| 47354159804 | launcher (all three) and Linux reported failure although their tests passed | workflow: the launcher's Outcome step read a step id that did not exist; the Linux step ended when **no** test failed (`grep` found nothing under `pipefail`) | workflow corrected; the tests and their limits are unchanged |

Evidence: `m370m5-evidence/earlier-runs-failures/`.

## 7. Display and scaling

| job | requested | achieved |
|---|---|---|
| launcher | 1920 × 1080, 100 % | 1920 × 1080, 100 % (96 dpi) |
| launcher | 1920 × 1080, 125 % | 1920 × 1080, 125 % (monitor 120 dpi) |
| launcher | 3840 × 2160, 125 % | **1024 × 768, 125 %**: 3840 × 2160 not offered by the virtual display |
| gameplay, full acceptance | 1920 × 1080 | 1920 × 1080, 100 % |
| dialog | (default) | 1024 × 768, 100 % |

Your monitor (3840 × 2160 at 125 %) has not been tested.

## 8. What this validation does not show

- **Your PC.** Nothing ran there. See `EightMax-0.37.0-Milestone-5-Deferred-Tests.md`.
- **4K.** No CI job ran at 3840 × 2160.
- **Long time-based tournaments in real windows.** Real-window runs use hand-count levels. Time levels were tested headless, on a simulated clock.
- **The carried Milestone 4.0 defects.** They are not repaired (section 5).
- **ICM in play.** ICM is offline analysis by design. It was validated against an exact rational reference (`EightMax-0.37.0-Milestone-5-ICM-Validation.md`). No test connects it to gameplay; the isolation test checks that nothing does.
