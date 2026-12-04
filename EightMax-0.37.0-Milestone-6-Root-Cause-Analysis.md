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

- **Found by.** Windows CI run 47412019320, first Milestone 6 package (ZIP `986441b5...be2b`), job `startup`: `RUN-0362-MILESTONE3.1-TESTS.cmd B` reported an environment problem because the three rebuilt executables "differ from the release record". Release integrity itself passed (1,700 of 1,700 files).
- **Cause.** `windows/Test-Milestone31.ps1` takes the newest release record from a fixed list ending at `release-0362-m40.json`. No executable had been rebuilt since Milestone 4.0, so the list had never been extended.
- **Repair.** `release-0370-m6.json` (all seven executables, the three rebuilt ones with their Windows CI build) is first in the list.
- **Test.** `tests/release-0370m6.test.cjs`: the runner reads the Milestone 6 record first; the record matches every executable on disk.

### 12. Setup-dialog test: controls not found, dialog left open

- **Found by.** Windows CI run 47412019320, job `dialog`. The new Milestone 6 test stopped with "controls not found"; the Milestone 5 dialog test that ran next as a regression then failed too.
- **Cause (test defect, not a dialog defect).** The test looked for the resume field, Browse and Start by their UI Automation names. The managed UI Automation client exposes these WinForms controls as generic panes named after their window text, not by the accessible names the dialog sets. Its own control-tree dump shows every control was present: the label "Resume saved tournament (file)", the empty edit box, "Browse...", Start and Cancel. The test then threw before closing the dialog. Its clean-up stopped only `cmd.exe`, so the PowerShell dialog stayed open. The Milestone 5 test found that leftover dialog ("opened after 0 s") and failed on it: a cascade, not a second defect.
- **Repair.** The test reads the accessible name and description through MSAA (`AccessibleObjectFromWindow`, which is what a screen reader is given), and it requires exactly the same names and description as before. It sets the text with `WM_SETTEXT` when there is no value pattern and presses buttons with `BM_CLICK`, always on the dialog's own windows. Clean-up now also stops descendants of the processes the test started, but only those created after their parent and after the test began; any other process is never touched.
- **Not changed.** The dialog itself, and every requirement of both tests.

