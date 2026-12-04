# EightMax Test Workbench 0.37.0 Milestone 5: development report

**Baseline:** 0.37.0 Milestone 4 (`EightMax-Test-Workbench-0.37.0-Milestone-4.zip`, SHA-256 `5f962acb1f82810a4a4163491e9435a616f3c374b87b6c0453b285489624ab5d`, branch `workbench-0370-milestone-4`, CI run 47262300569).

**Unchanged:**

- the seven Windows executables (not rebuilt);
- the embedded EightMax 5.1 engine and the native `mwcli`;
- the rules engine `src/engine.js` (SHA-256 `bde720f4e15acdc97b9468abf24cea0f082f1867044dbf5e6dad2f1b959fa71a`).

## 1. What Milestone 5 delivers

| feature | where |
|---|---|
| Blind structures: fixed, by time, by hands; breaks; eight presets (standard, turbo, hyper-turbo, deep, by time and by hands); custom levels; versioned preset files | `src/tournament-structure.js` |
| Ante types none, individual and big-blind; the default stays 0.5 / 1 BB with an individual ante of 0.1 BB | `src/tournament-structure.js`, `src/sim-tournament.js` |
| Levels change between hands only; exact chip accounting checked on every hand by the independent audit | `src/sim-tournament.js`, `src/sim-audit.js`, `src/hand-ledger.js` |
| Payouts of a simulated prize pool, finishing places, simultaneous eliminations and ties | `src/tournament-structure.js`, `src/sim-tournament.js` |
| Tournament session: clock, pause, resume, restart, versioned save and load with CRC-32 and consistency checks | `TournamentSession` in `src/sim-tournament.js` |
| Offline ICM calculator (Malmuth-Harville), chip EV kept apart from money equity, validated against an exact rational reference | `src/icm.js`, `tools/icm-reference-0370m5.py`, `examples/icm/` |
| Simulator windows: tournament options, information panels, typed console commands, `--resume-from` | `src/fixture-dealer.js`, `src/sim-display.js`, `tools/test-table-035.cjs` |
| Setup dialog: a "Tournament structure" group, separate from the cash settings | `windows/Configure-Simulator.ps1` |
| Workbench hand tracker: told the structure, recognises a hand opened at a new level and big-blind antes | `src/hand-state.js`, `src/simulator-controls.js` |
| Dashboard section "Tournament structure and ICM" (offline) | `src/tournament-ui.js` |

The rules are in `docs/TOURNAMENT-RULES-0.37.0-M5.md`. The ICM validation is in `docs/EightMax-0.37.0-Milestone-5-ICM-Validation.md`.

## 2. Files

### New

- `src/tournament-structure.js`, `src/icm.js`, `src/tournament-ui.js`
- `tools/tournament-campaign-0370m5.cjs`: complete headless tournaments, audited.
- `tools/tournament-session-windows-0370m5.cjs`: a tournament session in a real simulator window (Windows only).
- `tools/icm-reference-0370m5.py`: exact rational ICM reference (Python standard library only; used in development, not needed by the user).
- `tools/m5-0370-tests.cjs`, `RUN-0370-MILESTONE5-TESTS.cmd`, `READ-ME-MILESTONE-0.37.0-M5-TESTS.txt`
- `tools/make-release-0370m5.py`, `release-0370-m5.json`
- `examples/icm/`: 12 reference cases.
- Tests:
  - `tests/tournament-structure-0370m5.test.cjs`
  - `tests/tournament-session-0370m5.test.cjs`
  - `tests/tournament-tracking-0370m5.test.cjs`
  - `tests/tournament-campaign-0370m5.test.cjs`
  - `tests/icm-0370m5.test.cjs`
  - `tests/tournament-ui-0370m5.test.cjs`
  - `tests/release-0370m5.test.cjs`
  - `tests/windows/M5-Setup-Dialog.ps1` (Windows CI helper)
- Documents: tournament rules, user guide, ICM validation, test-expectation changes, this report, deferred tests.

### Changed

- `windows/M31-Lib.ps1`: the cleanup never stops a Windows system process or a process of another Windows session (section 3, defect 8).
- `src/sim-tournament.js`: `TournamentTable` (extends the unchanged engine table) and `TournamentSession`. The existing exports are kept.
- `src/sim-audit.js`, `src/hand-ledger.js`: the independent audit derives levels, breaks, the big-blind ante, places and prizes on its own, and continues across a save and load.
- `src/hand-state.js`, `src/simulator-controls.js`: level inference and big-blind antes in the hand tracker.
- `src/game-format.js`, `src/engine-compat.js`: the Milestone 1 tournament reservations (payouts, ICM, blind progression, big-blind ante) are lifted and validated. ICM is marked *not played* (analysis only).
- `src/fixture-dealer.js`, `src/sim-display.js`, `tools/test-table-035.cjs`, `windows/Configure-Simulator.ps1`: the simulator side.
- `tools/gameplay-acceptance-0362m3.cjs` (`--structure`), `tools/lifecycle-acceptance-0362m2.cjs`, `tests/lifecycle-host-fixture.cjs`: progressive blinds in the acceptance suites.
- `dashboard.html`, `tools/build.py`, `START.html`: the new dashboard section.
- `READ-ME-FIRST.txt`, `docs/CHANGELOG.md`.
- Six test files, for the reasons in `docs/TEST-EXPECTATION-CHANGES-0.37.0-M5.md`.

## 3. Defects found and repaired during development

Each was found by a new test or by the campaign, and is covered by a test.

1. **Save right after the deciding hand.** A tournament saved after its last hand, but before the session marked itself complete, was refused on load as inconsistent. The load check now accepts that state.
2. **The level could rise after the deciding hand.** `nextHand()` raised the level before noticing that the tournament was over. It now finishes the tournament first, so no level or break begins after the winner is known.
3. **Audit statistics across a save.** After a save and load, the campaign returned only the audit summary of the hands after the load. The two parts are now merged, so every hand is counted.
4. **ICM place probabilities.** `placeProbabilities` reused `equities` with one-hot prize vectors, which the non-increasing prize check refused. It now calls the internal computation directly, without the public prize check.

### Found by Windows CI (run 47343820342) and repaired

These were defects of the test tools, not of the Workbench or the simulator. The setup dialog and the tournament sessions themselves behaved correctly in that run.

5. **Setup-dialog CI helper.** UI Automation exposes the dialog's WinForms combo boxes as panes, and `SetFocus` on them did nothing. The keys meant for the blind-structure and payout lists reached the table-format list, so the simulator was started as a cash game, and the job correctly failed.
   - `tests/windows/M5-Setup-Dialog.ps1` now clicks the combo box, checks that it has the keyboard focus, and sends no key when it does not.
6. **Tournament session tool: wrong reference for the resume check.**
   - The tool compared the resumed table with a summary taken *after* the save, while autoplay was still dealing.
   - The resumed table correctly started the hand after the save at the next level (the save followed the last hand of level 2, and levels change between hands). The check reported a failure on both six-max launcher runs.
   - The check now compares with the save file itself: the hand, the level of the next hand by the documented rule, and the players left.
   - The rule was cross-checked headless on 360 saves of the real session code, with 0 mismatches.
7. **Tournament session tool: a resume that played nothing passed.**
   - In the eight-max run, the save came after the hand that decided the tournament, with one player left. The resumed process had no hand to play, and the checks still passed.
   - Now the tool:
     - starts at 100 BB, not 30 BB;
     - requires the save to be taken while two or more players have chips;
     - requires at least one hand after the restart, both in the report and in the independent audit.
   - Headless, about 3 % of such saves still land after the deciding hand. In that case the first process is repeated with the next seed, up to 3 seeds, and every attempt is kept in the report.

### Found by Windows CI (run 47354159804) and repaired: the cleanup stopped Windows system processes

8. **The Milestone 3.1 runner's cleanup stopped another session's Windows processes.**
   - **Symptom.** In the startup job (`RUN-0362-MILESTONE3.1-TESTS.cmd B`, unchanged since Milestone 3.1), every check passed. The final cleanup then reported "stopped: csrss, winlogon, fontdrvhost, dwm", and the runner could not start its next step (exit code 0xC0000142).
   - **Cause.** The runner finds "its" processes as descendants of the processes it started, by parent process id. That includes processes that have already exited, and Windows reuses the id of an exited process. A Windows session created during the run had such an id as its parent. On a real PC, stopping `csrss` or `winlogon` crashes Windows or ends the user's session.
   - **Repair** (`windows/M31-Lib.ps1`, which only narrows the set): a process of another Windows session, or a Windows system process (a fixed list: `csrss`, `winlogon`, `smss`, `services`, `lsass`, `svchost`, `dwm`, `explorer` and others), is never counted as a process of the run. The stop step skips system processes a second time.
   - **Test:** `release-0370m5`, "the Milestone 3.1 runner never stops a Windows system process ...".
   - **Not observed before.** This did not happen in the Milestone 3.1 to 4 CI runs, nor in run 47343820342 of this milestone. It depends on the id reuse, so it is intermittent.

## 4. Carried defects: review

The task asks to repair the carried defects that block tournament functionality and to document the others for Milestone 6.

### 4.1 Repaired: "Pot has no eligible player"

**The defect.** Known since Milestone 3 (Milestone 3 development report, defect 2). A small blind folds above two players who are both all-in for less than the small blind. The contribution level above both all-ins then holds only the folded small blind's chips. The engine's settlement (`src/engine.js`) threw *Pot has no eligible player* and the table stopped. In a tournament with rising blinds and short stacks this can end a tournament, so it blocks tournament play.

**The repair.** `TournamentTable` settles such a hand: chips at a level paid only by folded players are dead money and go to the pot below. This is the rule the independent ledger (`src/hand-ledger.js`) already applied. `src/engine.js` is unchanged.

**Validation.**

- A test builds the exact case. It shows that the engine settlement throws and that the tournament table settles the hand, with the ledger audit clean.
- The 2,000-tournament campaign never needed the repair, so the campaign alone is not evidence for it; the constructed case is.

### 4.2 Not repaired, documented for Milestone 6

These are the Milestone 4.0 defects carried through Milestones 1 to 4. They concern the Workbench's capture, reading and input in real windows. Milestone 5 does not change capture, input or the decision path. None was found to block tournament play: the tournament tests in real windows treat them as the earlier milestones did (a flagged, refused or unconfirmed action is allowed as long as no wrong action is applied). **None of them is claimed repaired.**

| defect | status | evidence so far | for Milestone 6 |
|---|---|---|---|
| unconfirmed input | open, intermittent | present on hosted Windows in Milestones 1 to 3 (Milestone 2 validation, 5.1); safety pauses on two eight-max cash tables in Milestone 3 run 47212488885 | the evidence files (`unconfirmed-*.json` with before and after screenshots) are uploaded by CI; find the cause |
| deadline misses | open, intermittent | 0 to 2 per full acceptance run (Milestone 2 validation, 5.1) | clock-aware deadlines (listed as not implemented in Milestone 4.0) |
| `controls-disagree` refusals of a reading | open, intermittent | one in scenario T4 of Milestone 3 run 47226292434; not in the repeat | reader robustness on hidden controls |
| untracked hands (first hand already finished when first seen) | open, harmless | 2 in the Milestone 2 six-max campaign | track from the first frame |
| seat-state contradictions | open, not observed since Milestone 4.0 | needs 30-minute multi-table workloads, which CI does not run | long multi-table runs on the target PC |
| cross-window mouse press | open, guarded | the Milestone 4.0 press guard releases a misdirected press off the control; not observed since | misdirected-press prevention (not implemented in Milestone 4.0) |

The Milestone 5 validation report records the related counters of this milestone's CI runs.

## 5. Solver separation

Milestone 5 does not:

- connect a newer solver;
- activate native solver decision execution;
- connect imported strategies to gameplay;
- replace the embedded engine;
- modify the EightMax solver repository;
- add any dependency on a newer solver version;
- connect to an external poker application.

**ICM is offline.** `src/icm.js` does no I/O. The test `icm-0370m5` checks that no gameplay, simulator, capture, input, decision or engine module refers to it. The release record states `icm.connectedToGameplay: false` and `solverConnection.icmUsedInDecisions: false`.

Decisions at the simulator's tables are made by the scripted test policy or by the operator.

## 6. Limitations

- **Resuming.** The setup dialog does not offer resuming a saved tournament. Use `--resume-from` on the command line.
- **Single table.** Each table is its own tournament. There is no multi-table balancing, rebuy or add-on in tournaments.
- **Time levels in CI.** The real-window CI runs use hand-count levels, so tournaments finish within the job budget. Time levels are tested headless on a simulated clock.
- **The target PC.** Nothing has run on it yet. See `docs/EightMax-0.37.0-Milestone-5-Deferred-Tests.md`.

## 7. Validation

The results are in `EightMax-0.37.0-Milestone-5-Validation.md`, next to the ZIP in the repository.

**Headless campaign.** 1,000 complete tournaments per format, every hand audited independently, 0 problems:

| | 6-max | 8-max |
|---|---|---|
| hands | 20,456 | 20,688 |
| tournaments saved and resumed | 109 | 112 |
| level changes | 1,665 | 1,848 |
| breaks | 66 | 73 |
| hands with a big-blind ante | 6,036 | 5,798 |
| simultaneous eliminations | 958 | 1,456 |
| ties | 401 | 631 |
