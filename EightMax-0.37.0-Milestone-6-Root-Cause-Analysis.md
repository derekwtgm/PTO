# EightMax Test Workbench 0.37.0 Milestone 6 — root cause analysis

This report covers every defect that Milestone 6 reproduced, investigated or repaired. For each one it gives the cause, the evidence, the repair and the regression test. A defect whose cause was **not** established says so, and is not called repaired.

All tests were run in a Linux container and on GitHub-hosted Windows runners (Windows Server 2025). Nothing here was run on the target PC (Windows 11 Home, i7-13700F, 3840×2160 at 125 %).

## Summary

| # | defect | where | cause established | repaired | regression test |
|---|---|---|---|---|---|
| 1 | a delivered action was reported uncertain when the harness stopped its table | `src/simulator-controls.js` | yes | yes (opt-in for planned stops) | `tests/outcome-classes-0370m6.test.cjs` |
| 2 | a window minimised during confirmation stayed paused and its operation was unclassified | `src/simulator-controls.js` | yes | yes | `tests/outcome-classes-0370m6.test.cjs` |
| 3 | cash seats not dealt in were labelled `eliminated` with a stack of 0 | `src/hand-state.js` | yes | yes | `tests/state-oracle-0370m6.test.cjs` |
| 4 | `input-driver-035`: an emergency-stop reset was intermittently refused as busy | `desktop/input/Driver.cs` | yes | yes (driver rebuilt on Windows CI) | `tests/input-driver-035.test.cjs` (unchanged) |
| 5 | `http-029`: intermittent parse failure | `tests/mono/HttpCorpusReplay.cs` (test harness) | yes | yes | `tests/http-029.test.cjs` |
| 6 | "fetch failed" from the local host ended a scenario | gameplay harness / desktop host | **no** | mitigated, not repaired | recurrence recorded in CI evidence |
| 7 | late frames made the hand untracked and stalled the table (introduced in Milestone 6) | `src/hand-state.js` | yes | yes | `tests/late-frame-0370m6.test.cjs` |
| 8 | the harness's audit summary dropped the break count | `tools/gameplay-acceptance-0362m3.cjs` (test tool) | yes | yes | checked by `--expect-breaks` runs |
| 9 | a 10-minute sustained or cash run could end before every fault kind was injected | `tools/gameplay-acceptance-0362m3.cjs` (test tool) | yes | yes | fake-window sustained run with `--faults all` |
| 10 | a refusal by an already-latched emergency stop was classified "possibly delivered" | `src/execution-adapters.js`, driver | yes | yes (`pressed` flag) | `tests/input-safety-0370m6.test.cjs` |
| 11 | the Milestone 3.1 runner checked the rebuilt executables against the Milestone 4.0 record (found on Windows CI) | `windows/Test-Milestone31.ps1` | yes | yes | `tests/release-0370m6.test.cjs` |
| 12 | the new setup-dialog test could not find the resume controls, and its failure left the dialog open for the next test (found on Windows CI) | `tests/windows/M6-Setup-Dialog.ps1` (test) | yes | yes (test only; the dialog was not changed) | Windows CI job `dialog` |
| 13 | the harness counted an action the Workbench had itself flagged as a "missed state transition" when it lay in the middle of the log (found on Windows CI) | `tools/gameplay-acceptance-0362m3.cjs` (test tool) | yes | yes | `tests/cross-check-0370m6.test.cjs` |
| 14 | a press on one table lost its click when another table's window was restored during it; the Workbench classified it correctly, but the harness called the pause a violation and its reconciliation matched an earlier street (found on Windows CI) | `tools/gameplay-acceptance-0362m3.cjs` (test tool) | yes | yes (harness); the Workbench needed no change | `tests/cross-check-0370m6.test.cjs` (with the timings of the CI run); new harness checks |
| 15 | one-table runs with `--faults all` never closed and reopened the window, and a fast cash run could reach its hand target before every fault was injected (found on Windows CI) | `tools/gameplay-acceptance-0362m3.cjs`, `tools/m6-0370-tests.cjs` (test tools) | yes | yes | fake-window one-table run with close + reopen |
| 16 | under heavy load (5 and 8 real tables on a 4-vCPU runner) about 1 press in 300 to 2,500 never reached the table's button; the Workbench classified each one `rejected` (correctly) and safety-paused the table, which fails the sustained workload (found on Windows CI) | press delivery under load (driver / Windows / simulator thread) | **no** | **no** (handled safely: nothing applied, nothing repeated) | A/B baseline comparison in Windows CI run 47418151385 |
| 17 | in a time-based tournament with 180-second scheduled breaks, the harness's 120-second stall check and 60-second fault-recovery limit ran out during a break (found on Windows CI) | `tools/gameplay-acceptance-0362m3.cjs` (test tool) | yes | yes (harness); the Workbench and simulator needed no change | fake-window time-based tournament with 70-second breaks, run with and without the repair |
| 18 | an action the table applied was counted as incorrect after the emergency-stop fault latched during its press: the log entry had no action, only the intended one (found on Windows CI, twice) | `tools/cross-check-0370m6.cjs` (test tool) | yes | yes (harness); the Workbench classified it correctly | `tests/cross-check-0370m6.test.cjs` with both CI cases |
| 19 | memory slope over the second half of a run above 2 MB/min in the **test harness's own** node process (twice); every Workbench, simulator, input-driver and host process stayed flat or shrank (found on Windows CI) | test tool (`tools/gameplay-acceptance-0362m3.cjs`) memory profile | partly | **no**; the criterion is kept, and both attempts are recorded as failures | repeat of the workloads |
| 20 | with 8 tables, a click met the desktop host's limit of 8 connections and was refused with `host-busy` **before the host read it**; the Workbench classified it "possibly delivered" and safety-paused the table (found on Windows CI) | `src/execution-adapters.js` (classification) | yes | yes (classification); the connection contention itself is not removed | `tests/input-safety-0370m6.test.cjs` |

Defects found by the Windows CI runs of this milestone are added in the section "Defects found on Windows CI" below as they are analysed.

## 1. Planned harness stop left a delivered action uncertain

- **Symptom.** In the Milestone 5 CI run 47359422143, 6 of 8 "uncertain" actions had been applied by the simulator about 150 ms before the harness stopped the table.
- **Cause.** `SimulatorTable.stop()` abandoned the confirmation of an action already sent. The action was applied, but it was never read back, so the record said "uncertain, review required".
- **Repair.** `confirmAfterStop` (default **off**; the acceptance harness turns it on for its own planned stops) keeps reading — never sending — until the normal confirmation window ends. The operation is then confirmed or rejected from the screen, and `stopOverlapped` records that the stop overlapped it.
- **Not changed.** An operator stop keeps the Milestone 3.2 behaviour: uncertain, review required, nothing repeated.

## 2. Minimised window during confirmation

- **Cause.** The confirmation loop saw capture failures (`window-minimized`) but the outcome was derived only from the final status, which had no class for them.
- **Repair.** The outcome is `invalid-target`, taken from the confirmation's failure codes. The table is safety-paused; an operator resume is required. Nothing is repeated.

## 3. Cash seats not dealt in

- **Evidence.** `tools/state-oracle-0370m6.cjs` compared every accepted reading with the simulator's truth. Cash seats that were empty, sitting out or waiting for a rebuy were reported `eliminated` with stack 0, while the simulator showed their real chips elsewhere.
- **Cause.** The bundled cash table draws such a seat as "0, folded". The tracker applied the tournament screen rule (stack 0 + folded = eliminated) to cash tables.
- **Repair.** On cash tables such a seat is `not-dealt-in` with `stackKnown: false`; the tracker never states a stack it could not read. Tournament eliminations are unchanged.

## 4. `input-driver-035` emergency-stop reset refused as busy

- **Cause.** The driver sent its failure reply **before** clearing the operation. A client that answered at once with `reset-estop` found the operation still current.
- **Repair.** The reply is sent after the operation is cleared and anything it held is released. The test is unchanged and passes as written.

## 5. `http-029` parse failure

- **Cause.** The Mono replay program returned from `Main` while its accept loop was blocked. Under load the Mono runtime printed `abort_threads: ...` on standard output, a non-JSON line.
- **Repair.** The replay program stops its listener and exits. The test reports any non-JSON runtime line instead of parsing it; every corpus case is still required. This was a test-harness defect, not a host defect.

## 6. "fetch failed" — cause not established

- **Symptom.** Occasional `fetch failed` from the harness's calls to the local desktop host. In the Milestone 4 baseline run 47343820342 one ended a scenario, which then ran into the 7,200 s step limit.
- **Investigation.** No host log entry explains it. It was not reproduced in the Linux container.
- **Mitigation, not a repair.** Harness calls that are safe to repeat (register, capture, reopen, emergency stop, oracle reads) are retried with back-off; after the retries the table is retired with a recorded violation. A click is never retried. Whether the failure recurs on Windows is recorded in the sustained-testing report.

## 7. Late frames stalled the table (introduced in Milestone 6, repaired)

- **Found by.** The unchanged Milestone 3 negative test "late capture frames never cause input" (`tests/negative-0362m3.test.cjs`). It failed on every run with the Milestone 6 recognition cache; it passed with the cache off and on the Milestone 5 code.
- **Cause.** The cache gives the same answers; the difference was speed. The test serves an older frame of the current hand for 600 ms. The Milestone 5 recogniser read it a few times; the Milestone 6 recogniser read it 25+ times. Each reading was refused (`unexplained-change`); after 25 in a row the tracker marked the hand untracked (`persistent-contradiction`) and waited for the next hand, while the simulator waited for the Workbench's action.
- **Impact.** No input was sent. The failure was a stall, not an unsafe action.
- **Repair.** The tracker keeps the content key of every reading it accepted in the current hand (up to 512). A refused reading identical to one of them can only be an older frame served again, because a hand never returns to an earlier screen state. It is refused as `late-frame` and does not count towards `persistent-contradiction`. Every other contradiction is handled as before.
- **Tests.** `tests/late-frame-0370m6.test.cjs`: an older reading served 60 times is refused, the hand stays tracked and the current reading is accepted; a contradicting reading that was never accepted still becomes `persistent-contradiction`. The Milestone 3 negative test passes unchanged.

## 8. Break count dropped from the harness's audit summary

- **Cause.** `auditOf` copied the level statistics field by field and left out `breaksChecked`.
- **Repair.** Included. Only reporting was affected; the audit itself always checked the breaks.

## 9. Fault kinds not all injected in a 10-minute run

- **Cause.** The sustained and cash suites injected one fault every 120 s by default; with six kinds a 10-minute run could end before the last (host outage).
- **Repair.** Without `--fault-every-s` every requested kind is spread over the run, as the stability suite already did. The check "faults exercised" is unchanged.

## 10. Latched emergency stop classified "possibly delivered"

- **Cause.** A failed input operation did not say whether any of its input had reached Windows, so a refusal by an emergency stop that was already latched was treated as possibly delivered.
- **Repair.** The driver reports `pressed`; `pressed: false` is a refusal before input.

## Defects found on Windows CI

### 11. Executable identity checked against an old release record

- **Found by.** Windows CI run 47412019320, first Milestone 6 package (ZIP `986441b5...be2b`), jobs `startup` and `full (m6)`: `RUN-0362-MILESTONE3.1-TESTS.cmd B` and `C` reported an environment problem (in `full (m6)` these three identity checks were the only failures) because the three rebuilt executables "differ from the release record". Release integrity itself passed (1,700 of 1,700 files).
- **Cause.** `windows/Test-Milestone31.ps1` takes the newest release record from a fixed list ending at `release-0362-m40.json`. No executable had been rebuilt since Milestone 4.0, so the list had never been extended.
- **Repair.** `release-0370-m6.json` (all seven executables, the three rebuilt ones with their Windows CI build) is first in the list.
- **Test.** `tests/release-0370m6.test.cjs`: the runner reads the Milestone 6 record first; the record matches every executable on disk.

### 12. Setup-dialog test: controls not found, dialog left open

- **Found by.** Windows CI run 47412019320, job `dialog`. The new Milestone 6 test stopped with "controls not found"; the Milestone 5 dialog test that ran next as a regression then failed too.
- **Cause (test defect, not a dialog defect).** The test looked for the resume field, Browse and Start by their UI Automation names. The managed UI Automation client exposes these WinForms controls as generic panes named after their window text, not by the accessible names the dialog sets. Its own control-tree dump shows every control was present: the label "Resume saved tournament (file)", the empty edit box, "Browse...", Start and Cancel. The test then threw before closing the dialog. Its clean-up stopped only `cmd.exe`, so the PowerShell dialog stayed open. The Milestone 5 test found that leftover dialog ("opened after 0 s") and failed on it: a cascade, not a second defect.
- **Repair.** The test reads the accessible name and description through MSAA (`AccessibleObjectFromWindow`, which is what a screen reader is given), and it requires exactly the same names and description as before. It sets the text with `WM_SETTEXT` when there is no value pattern and presses buttons with `BM_CLICK`, always on the dialog's own windows. Clean-up now also stops descendants of the processes the test started, but only those created after their parent and after the test began; any other process is never touched.
- **Not changed.** The dialog itself, and every requirement of both tests.
- **Second round (Windows CI run 47413773310, 2nd package, job `dialog`).** With the names now read, three steps of the repaired test still failed: "a missing saved file is refused with a warning that names it" (empty detail), "the saved file was entered in the resume field" and "autoplay ticked" (checked False). The same run shows the dialog behaved correctly:
  - nothing was started for the missing file, and the dialog stayed open;
  - Start launched the simulator with `--autoplay --resume-from <the saved file>`;
  - the table continued at hand 7 after the save at hand 6, with the saved players and 0 audit problems.

  The test could not read what it checked:
  - the warning is a standard message box that the UI Automation search did not find;
  - `GetWindowText` does not return another process's edit text;
  - this WinForms check box does not keep `BM_GETCHECK`.

  Repair (3rd package, test only):
  - the warning box is found by Win32 among the dialog's own process windows, by its title and class `#32770`, and read with `WM_GETTEXT`; its OK button is pressed with `BM_CLICK`;
  - the edit text is read with `WM_GETTEXT`;
  - the check state is read through MSAA `STATE_SYSTEM_CHECKED`, which is what a screen reader announces.

  The requirements were unchanged. The dialog job passed in every later run (47416311301, 47426575611, 47435354153).

### 13. A flagged action counted as a missed state transition

- **Found by.** Windows CI run 47412019320, sustained workloads `c6-1x10` and `c8-2x10`: the check "no missed state transition (every action the table applied was confirmed or flagged)" failed with 1 each.
- **Evidence.** `c6-1x10`: a river check during the injected host outage was classified `unconfirmed` (the hand moved on with no reading of the action); the simulator shows it applied, and it was correct. `c8-2x10`: a fold whose window the minimise fault hid during confirmation was classified `invalid-target`; the simulator applied it. Both had their evidence files.
- **Cause.** The cross-check matched confirmed actions against the simulator's record in order. Flagged actions were set only against unmatched simulator actions at the **end** of the log; a flagged action in the middle became a "dealer-only" entry, counted as missed.
- **Repair.** `tools/cross-check-0370m6.cjs` (the cross-check moved unchanged, with this one change). A simulator entry is excused only by a flagged entry of the same hand, seat and street, and each flagged entry only once. A flagged action of a different type from the one the simulator applied now counts as a wrong action. Everything else is still a missed state transition.
- **Test.** `tests/cross-check-0370m6.test.cjs`: excused in the middle of the log; unflagged actions are still missed (middle and end); another seat, another street or a second action is not excused; a different type is a wrong action.

### 14. A lost click caused by a fault on another table

- **Found by.** Windows CI run 47412019320, workload `c6-2x10`: "table 1 safety-paused: input-rejected action not applied ... it is not repeated".
- **Evidence (simulator record).** Table 1, hand 4, river, seat 3, check: mouse-down at …24848 and mouse-up at …24919, both on the enabled Check button, but no action followed. At …24884, **between** them, table 2's window was restored at the end of the injected minimise fault (`moved` 832,39). Activating another window cancelled the button's click; the simulator recorded a release without action when the window later closed. The Workbench saw no change for 4 s with the same player to act, classified the press `rejected`, safety-paused the table and repeated nothing. **That is the correct behaviour.**
- **Harness defects.** (a) The harness resumed a pause only on the faulted table itself; a pause on another table that the fault disturbed was reported as an unexpected pause. (b) The oracle reconciliation matched any action of the same hand and seat. It took seat 3's **turn** check (10 s earlier) as proof that the river check was applied, and reported `rejected:applied`, which was false.
- **Repair.** (a) Every fault records its time window. A pause on another table is the fault's effect only when the press lies inside a fault window of a different table **and** the simulator's own record agrees with the classification (a `rejected` press must not have been applied). It is then recorded and resumed by the operator; otherwise it stays a violation. (b) The reconciliation needs the same street and an action recorded at or after the press. New check: no operation classified `rejected` that the simulator applied.
- **Not changed.** The Workbench. Its confirmation, classification and safety pause were right.

### 15. Faults missing from one-table and fast runs

- **Found by.** Windows CI run 47412019320, `c6-1x10` (close + reopen never injected: an extra emergency stop was injected in its place) and the launcher's fake cash fault run at custom speed 1,600 px/s and at 1,200 px/s (the 20-hand target was reached in 27–34 s, before the faults spaced 10 s apart had all happened).
- **Repair.** With `--faults`, close + reopen is injected on one-table runs too. The runner's fake cash fault run plays its whole 2 minutes (`--full-duration`), with 20 hands as the minimum. The one-table fake tournament fault run now includes close + reopen. Focus loss still needs two tables (the harness may only focus its own registered test windows).

### Not a defect: the 3840 × 2160 launcher desktop

Run 47412019320 requested 3840 × 2160 at 125 %. The hosted runner's virtual display refused it (`DISP_CHANGE_BADMODE`); the job ran at **1024 × 768 at 125 %** (about 819 logical pixels wide). The second 800-pixel table window lay off the desktop. The Workbench refused every press to it before any input (`path-outside-desktop`, 10 safety refusals), which is correct. **4K was not tested**; it is listed as a deferred physical test.

### 16. Presses lost under heavy load (cause not established, not repaired)

- **Found by.** Windows CI run 47412019320: all four 30-minute tournament workloads with 5 and 8 tables failed the check "no stall, no unexpected pause, no violation"; one 10-minute cash workload had one such case too.
- **Numbers.** 15 presses were classified `rejected` across these runs, against 2,385–2,474 confirmed actions per 30-minute workload:
  - t6-5x30: 8;
  - t6-8x30: 2;
  - t8-5x30: 3;
  - t8-8x30: 1;
  - c6-2x10: 1.

  By the simulator's own record (reconciled with the repaired rule of root cause 14), **none of the 15 was applied**. Every one was classified correctly. No input reached any other window, and nothing was repeated.
- **Two kinds.**
  - **2 of 15: a click lost after the press.** The button took the press and lost the click because another table's window moved or was restored in the same instant: the move/resize fault, about 15 ms before the reply, and the minimise fault's restore (root cause 14). These are fault effects and are now judged by the rule of root cause 14.
  - **13 of 15: a press never received.** The driver's hook saw the press reach the right window and the right button (`root` and `child` match). But the button never took the mouse capture (`capturedByControl: false`), the window's message queue did not drain within 300 ms (`drained: false`), and the simulator, which records every press its thread retrieves, recorded none, even in the 4–5 s before the window was replaced. No other table recorded a press at that moment.
- **Load.** These runs had mean scheduling delays of 2.4 s (5 tables) and 4.7 s (8 tables) on a 4-vCPU runner without a GPU. The 1- and 2-table tournament workloads of the same run passed.
- **Cause.** Not established. The evidence points to the press being lost between Windows' input routing and the simulator's GUI thread while that thread was busy. It does not show where. It was not reproduced in the Linux container, which cannot run real windows.
- **Not done.** The check was not relaxed, and the pause is not resumed automatically. A real operator would have to look at the table, and the acceptance criteria count such a pause as a failure.
- **Seen again after the third package.** Windows CI run 47416311301, `t6-8x30`: 1 press of the "never received" kind (table 7, hand 17, turn check; `capturedByControl: false`, `drained: false`, no simulator record before the window closed 4.95 s later; no fault window open). Classified `rejected`, not applied, not repeated. The 1- and 2-table workloads of that run passed.
- **Baseline comparison (Windows CI run 47418151385).** The same workload (eight-max, stability suite, 5 and 8 tables, 30 minutes, the Milestone 5 fault rotation) ran on the Milestone 5 and the Milestone 6 ZIP, each on its own hosted runner. **The Milestone 5 baseline fails the same way.**
  - `ab-m5-t8-8x30`: one press of the "never received" kind (table 1, hand 36, river call; the button never took the capture, the simulator recorded no press, and the window closed 0.26 s later). The Milestone 5 Workbench classified it as "no change" and safety-paused the table.
  - `ab-m5-t8-5x30`: one press **reached another window**: its target closed at that instant. The Milestone 5 press guard released it off the control it reached, so no action happened there, and it was not repeated. The Milestone 6 press interlock checks the window under the cursor immediately before the press and refuses before any input. No Milestone 6 run recorded a misdirected press.
  - `ab-m6-t8-5x30`: two presses of the "never received" kind.
  - `ab-m6-t8-8x30`: one press of the "never received" kind.

  The behaviour is therefore **not new in Milestone 6**. Its cause is still not established and it is not repaired.

### 17. Scheduled breaks counted as stalls

- **Found by.** Windows CI run 47412019320, workload `t6-time-2x40` (standard time-based structure, a 180-second break after every level). Two violations: "table 2: not playing again within 60 s after the minimize fault (ACTIVE, between-hands: hand 24 is over)" and "table 1 generation 0: no confirmed action for 120 s (between-hands: hand 58 is over)".
- **Reproduced.** Windows CI run 47416311301 (third package, before this repair) showed the same two violations in `t6-time-2x40`: the minimise fault on table 2 was not recovered from within 60 s, and table 1 had no confirmed action for 120 s; both at hand ends before a break.
- **Evidence.** The simulator's oracle records break events of about 163–179 s at those moments: no hand was dealt, so no action could be confirmed. The rules audit found no hand dealt during a break. The eight-max time-based workload (90-second breaks) passed because its breaks were shorter than both limits.
- **Cause (test defect).** The harness's stall clock and fault-recovery clock did not know about breaks. A break is a planned pause, which acceptance criterion C excludes.
- **Repair.** In tournaments with breaks, the harness asks the simulator's live state (`tournamentInfo.onBreak` in the oracle summary) when a table has had no confirmed action for 30 s. Only while the simulator itself says the table is on a break does the time stop counting toward the 120-second stall limit and the 60-second recovery limit. Every break the harness skipped is recorded in the result (`breaksNotCountedAsStalls`, with table, start and end), as is the break time during each recovery (`breakMsDuringRecovery`). Outside breaks both limits are unchanged, and runs without breaks behave exactly as before.
- **On Windows after the repair.** CI run 47426575611 (fourth package): `t6-time-2x40` and `t8-time-2x40` passed. In `t6-time-2x40` five breaks were recorded, each ended by the next confirmed action. Their spans in the harness were 113–146 s.
- **Test.** A fake-window time-based tournament with 70-second breaks (longer than the fake runs' 45-second stall limit and 20-second recovery limit), with all faults. Results are in the validation report: it passes with the repair and fails without it.

### 18. An applied action counted as incorrect after an emergency stop latched during the press

- **Found by.** Windows CI run 47416311301, workload `c8-5x30` (cash, eight-max, 5 tables, 30 minutes), and A/B run 47418151385, workloads `ab-m6-t8-5x30` and `ab-m6-t8-8x30`. Each reported 1 incorrect action ("no incorrect action, no invalid wager (oracle)"), with no incorrect click of any kind and no invalid wager.
- **Evidence.** In the A/B run, the tournament path printed the cross-check: `wrong: [{hand 18, seat 4, workbench: null, dealer: check, flagged: uncertain}]`. The Workbench's evidence record of that operation (table 2) says: river check, `planned-interruption`; "Click failed: emergency-stop: Emergency stop is latched (dashboard emergency stop)". The simulator applied that check (oracle reconciliation `oracleApplied: true`, the same type). `ab-m6-t8-8x30` is the same (table 5, hand 23, seat 6, river check: `planned-interruption`, emergency stop, applied as a check). `c8-5x30` has exactly one operation of this kind (table 3, hand 7, preflop call, applied as a call). Offline, every other flagged operation of that run was checked against the simulator's record and none could produce a wrong action.
- **Cause (test defect).** When the injected emergency stop latches while a press is in progress, the click "failed after it may have happened". The Workbench's log entry then has no `action`, only the intended action. Its evidence record already falls back to the intended action. The cross-check (`tools/cross-check-0370m6.cjs`, root cause 13 repair) did not: it compared null with the applied check and counted a wrong action. A second gap: dealer entries after the last matched one (the end of the log) were offset against the number of flagged entries **without comparing types**, a behaviour older than Milestone 6.
- **The Workbench.** Its classification was correct: `planned-interruption`, evidence kept, nothing repeated. The action the simulator applied is the one the Workbench intended.
- **Repair (test tool).**
  - The cross-check takes the entry's action and, when there is none, its intended action, as the evidence record does. An entry with neither is still a wrong action.
  - Entries at the end of the log go through the same hand, seat and street pairing, so a wrong type there is now caught. This is stricter than before.
  - The result keeps every incorrect action's details (`incorrectActionDetails`).
- **On Windows after the repair.** CI run 47426575611: 0 incorrect actions in all 20 sustained workloads, including `c8-5x30` (passed).
- **Test.** `tests/cross-check-0370m6.test.cjs`: both CI cases, with null action and intended action, give 0 wrong actions. An intended action that differs from what the table applied is a wrong action, also at the end of the log. An entry with no action at all is never excused.

### 19. Memory slope of the test harness

- **Found by.** Windows CI run 47416311301, `t6-1x10` (harness node: overall growth -18.7 MB, slope over the second half 2.451 MB/min) and `t8-5x30` (the same harness process seen by the operating-system sampler: +12.9 MB over 30 minutes, allowed 93.1 MB, slope over the second half 2.092 MB/min; the harness's own measurement was 1.994).
- **Product processes.** In both runs, every judged Workbench, input-driver, desktop-host and simulator-table process had zero or negative growth, with slopes between -0.11 and +0.34 MB/min.
- **Reading.** The harness keeps every table's action log, the timelines and the oracle data in memory for the end-of-run cross-check, so it grows with the work done. Its garbage-collected heap moves in a saw-tooth. On a 10-minute run, a regression over only the second half can exceed 2 MB/min even when memory fell overall.
- **Repeats.** Not seen again: every workload of runs 47426575611 and 47435354153 passed the memory check, including `t6-1x10` and `t8-5x30`. Run 47412019320 had no memory failure either.
- **Not done.** Acceptance criterion C applies to every long-lived process, and the harness process is judged like the others. The limit was not changed and no process was excluded. Both attempts are recorded as failures in the sustained-testing report.

### 20. A click refused by the busy desktop host was classified "possibly delivered"

- **Found by.** Windows CI run 47426575611 (fourth package), `t6-8x30` and `t8-8x30`: "safety-paused: unconfirmed-input action not confirmed: Click failed: host-busy: Eight requests are already in progress; retry shortly." (once in each run).
- **Evidence.** The desktop host serves at most 8 connections at once (`desktop/DesktopHost.cs`, since 0.28.0). A 9th connection is answered with 503 `host-busy` in the accept loop, **before the request is read**, so the command never reaches the input driver. The simulator's record agrees: both operations reconcile as `unconfirmed:not-applied`. The Workbench limits its own concurrent requests below 8. The connection slots are shared with other clients of the host, here the test harness's registration and capture calls; in normal use, a dashboard page can take one too.
- **Cause.** `src/execution-adapters.js` treats a failed click as "input may have happened" unless the driver code is in its list of refusals before input. `host-busy` was not in it.
- **Repair.** `host-busy` is a refusal before input. The operation is classified as a safety refusal, and the click is **not** re-sent: the next attempt, if any, follows a fresh reading of the screen, as for `queue-full` and `table-busy`. `host-error` (for example "fetch failed") is **not** treated that way, because a broken connection may have delivered the command: it stays "possibly delivered", with a safety pause and operator review.
- **Test.** `tests/input-safety-0370m6.test.cjs`: `host-busy` gives no input sent; `host-error` "fetch failed" still gives "input may have happened". The test fails without the repair.
- **On Windows after the repair.** CI run 47435354153 (fifth package): no table was safety-paused for `host-busy` in any of the 20 sustained workloads.
- **Not repaired.** The contention for the host's 8 connections under 8 tables. The same run had 4 "fetch failed" errors on host requests in `t8-8x30`, one of them on a click; the simulator shows that click was not applied. Whether some of these are busy refusals cut short by the connection closing is not established, so they stay classified conservatively. This is the first recurrence of "fetch failed" in a Milestone 6 run. Run 47435354153 had one more on a click (`t6-5x30`); the simulator shows it was not applied either.

