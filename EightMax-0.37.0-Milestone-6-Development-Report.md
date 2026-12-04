# EightMax Test Workbench 0.37.0 Milestone 6 — development report

This report describes what was changed and why. It is shipped inside the ZIP.

The results of the Windows CI runs on this exact ZIP are **not** in this file, because they were produced after the ZIP was frozen. They are in `EightMax-0.37.0-Milestone-6-Validation.md` and the sustained-testing report on the branch `workbench-0370-milestone-6`.

## Baseline

- **Milestone 5:** `EightMax-Test-Workbench-0.37.0-Milestone-5.zip`
  - SHA-256 `db524a4be0f8734bfb2ef7ebcd24e68350348f0c75d17629e990b9beb78de829`
  - branch `workbench-0370-milestone-5`
  - CI run 47359422143
- **Acceptance criteria:** committed before any Milestone 6 test ran, in `docs/EightMax-0.37.0-Milestone-6-Acceptance-Criteria.md`:
  - A, hard limits: zero of each;
  - B, outcome classes;
  - C, sustained workloads;
  - D, comparisons and claims.

## 1. Input only to registered bundled simulator windows (brief §3)

**Press interlock** (`desktop/input/Driver.cs`, `Down`). The last full hit check runs a few steps before the press. Immediately before `SendInput`, under the lock the emergency stop and release use, with no sleep in between, the driver checks again:

- the cursor is at the checked point (within 1 px);
- the top-level window under it is the registered target;
- that window still belongs to the registered process.

If anything differs, nothing is pressed. The operation fails with `press-interlock`, which is a refusal before input and is never repeated.

The press guard after the press (`press-misdirected`) stays, because a window can still close in the microseconds between the check and Windows routing the press.

**Bundled simulator only.** Registration accepts only `EightMaxTestTable.exe`, byte-identical to the shipped file. Any other program is refused with `not-bundled-simulator`.

**`pressed` flag.** A failed input operation now reports whether any of its input reached Windows. `src/execution-adapters.js` treats `pressed: false` as a refusal before input. Before, a refusal by an emergency stop that was already latched was classified as "possibly delivered".

**Revalidation messages** (`src/input-scheduler.js`, `src/simulator-controls.js`). A failed revalidation now names its reason: the strip reason, a revision change, or the strip naming another table.

**Fault injection in the gameplay harness** (`tools/gameplay-acceptance-0362m3.cjs`, `--faults`):

- close and reopen;
- move and resize;
- minimise;
- focus loss;
- host outage;
- emergency stop.

Every requested fault must be injected and recovered from. Every operation must be classified. The fake move now re-renders the table at its new size, as a real window does. Before, the fixture changed the bounds without redrawing, which produced a false "no status strip".

## 2. Outcome classes (brief §5)

`src/simulator-controls.js` sorts every operation into exactly one class of criteria B:

| class | meaning |
|---|---|
| confirmed | the expected change was read |
| rejected | no change was read and the same actor is still to act |
| planned interruption | a planned stop or emergency stop overlapped the operation |
| safety refusal | refused before any button went down |
| invalid target | the window was lost, changed, minimised or hidden |
| unconfirmed | anything else |

Two defects were reproduced and repaired. Each has a deterministic regression test in `tests/outcome-classes-0370m6.test.cjs`.

**Defect 1: the harness's own planned stop left a delivered action uncertain.** The harness stopped a table while its confirmation was in flight.

- *Cause.* `stop()` abandoned the confirmation, so a delivered and applied action was reported as uncertain, with the table paused for review.
- *Repair.* With `confirmAfterStop` (opt-in, enabled only by the test harness), the confirmation already in flight is drained. The operation is classified, and a `stopOverlapped` record is kept.
- *Unchanged.* An operator stop keeps the Milestone 3.2 behaviour: uncertain, review required, nothing repeated.
- *Test.* Regression test `paused-window-0362m32` test 48 checks the operator behaviour and is unchanged.

**Defect 2: a window minimised during confirmation stayed paused and was unclassified.**

- *Repair.* The operation is classified `invalid-target` from the confirmation's failure codes. The table is safety-paused and the operator must resume it. The test harness performs that operator resume and records it.
- *Unchanged.* Nothing is repeated.

The harness also resumes, as the operator would, a table that a non-host fault left safety-paused, and a gameplay pause after a host outage. Each resume is recorded (`safetyPausedByFault`, `gameplayPauses`).

## 3. Hand-state reconstruction (brief §4)

**State oracle.** `tools/state-oracle-0370m6.cjs` plays simulator tables in four formats. On every frame it compares the production screen reader and `HandStateEngine` with the simulator's own truth:

- players;
- seat states;
- occupancy;
- hand number;
- button.

Frames are sampled four ways: every frame, gaps, sparse, and a late start.

| kind | count | meaning |
|---|---|---|
| silent contradiction | must be 0 | an accepted reading that disagrees with the simulator |
| refusal | counted | the tracker refused the reading instead of guessing |
| untracked hand | counted | the tracker never tracked the hand |
| untracked despite opening | must be 0 | a hand whose opening was read but that the tracker still did not track |

**Defect found and repaired: cash seats that are not dealt in.** A cash seat that was empty, sitting out or waiting for a rebuy was labelled `eliminated` with stack 0. The table draws it as "0, folded", and the player's real chips are elsewhere.

- *Repair* (`src/hand-state.js`). The seat is now `not-dealt-in` with `stackKnown: false`. Tournament eliminations are unchanged.
- *Tests.* `tests/state-oracle-0370m6.test.cjs` failed on the Milestone 5 `hand-state.js` and passes now.

**Oracle findings that were not defects.** A busted all-in player at the end of a hand had been counted as "eliminated with chips". The oracle now counts that only while the stack is above 0, or while the seat is dealt in and the hand is not complete.

**Untracked hands** occur only when the hand's opening position was never read: missed frames, or a late start. In that case the tracker refuses rather than guesses, which is the documented behaviour. With every frame read there are 0 silent contradictions and 0 untracked hands in all four formats.

## 4. Process isolation (brief §6)

`windows/M31-Lib.ps1`, `windows/M31-HostStart.ps1` and `windows/Test-Milestone31.ps1` record every process a run starts, or adopts as a job member or verified descendant, with its **start time**. A process is stopped only through `Stop-M31OwnedProcess`, and only if all of these hold:

- the id still has the recorded start time;
- it is not a Windows system process;
- it is in the runner's own Windows session.

A "child" that started before its parent is not its child: the parent id was reused, so it is skipped. Every refusal is logged.

`tests/windows/M6-Process-Ownership.ps1` checks the following with real processes on Windows:

- a process the run started is stopped;
- a process the run did not start keeps running;
- PID reuse: a recorded process whose start time no longer matches is not stopped, and the refusal is recorded;
- a "child" that started before its parent is not taken for a descendant;
- after a tracked process exits unexpectedly, nothing else is stopped in its place.

The system-process and other-session exclusions are checked statically by `tests/release-0370m5.test.cjs`.

`tests/windows/M6-Setup-Dialog.ps1` stops only processes it saw start, identified by id and creation time.

**Interrupted runs.** The Milestone 6 runner (`tools/m6-0370-tests.cjs`) puts a time limit on every child it runs. A child that exceeds it is stopped and reported TIMED OUT. Ctrl+C writes SUMMARY.txt, results.json and the diagnostic ZIP and reports INTERRUPTED. Neither is ever reported as a pass.

**Defect found on Windows CI and repaired: the Milestone 3.1 runner checked the rebuilt executables against the Milestone 4.0 record.** In Windows CI run 47412019320 (first Milestone 6 package, job `startup`), `RUN-0362-MILESTONE3.1-TESTS.cmd B` reported "environment problem": `EightMaxWorkbench.exe`, `EightMaxInput.exe` and `EightMaxTestTable.exe` "differ from the release record". Release integrity itself passed (1,700 of 1,700 files).

- *Cause.* `windows/Test-Milestone31.ps1` takes the newest release record from a fixed list that ended at `release-0362-m40.json`. Until Milestone 6 no executable had been rebuilt since Milestone 4.0, so the list was never extended.
- *Repair.* `release-0370-m6.json` is first in the list. It records all seven executables; the three rebuilt ones with their Windows CI build.
- *Test.* `tests/release-0370m6.test.cjs` checks that the runner reads the Milestone 6 record first and that the record matches every executable on disk.

**Setup-dialog test (found on Windows CI run 47412019320).** The new dialog test could not find the resume controls. The managed UI Automation client exposes these WinForms controls as panes named after their window text, not by their accessible names. Its failure then left the dialog open, and the Milestone 5 dialog test that followed failed on that leftover window. The test now reads the accessible names and description through MSAA (what a screen reader is given), with the same requirements. It also stops the descendants of the processes it started, but only those created after their parent and after the test began. The dialog itself was not changed.

**Gameplay harness (found on Windows CI run 47412019320).** Five defects in the test tool, none in the Workbench:
- the cross-check counted an action the Workbench had itself flagged (`unconfirmed` / `invalid-target`, evidence kept) as a missed state transition when it lay in the middle of the log; repaired in `tools/cross-check-0370m6.cjs` with `tests/cross-check-0370m6.test.cjs`, and a flagged action of the wrong type now counts as a wrong action;
- a press on table 1 lost its click because table 2's window was restored between its mouse-down and mouse-up (the end of the minimise fault). The Workbench classified it `rejected`, safety-paused and repeated nothing, which is correct, but the harness called the pause a violation. It is now the fault's effect only when the press lies inside the fault's time window and the simulator's record agrees;
- the oracle reconciliation took an earlier street's action as proof that a rejected press had been applied; it now needs the same street and a time after the press, and a new check fails any `rejected` press that the simulator applied;
- one-table runs never injected close + reopen, and the fast fake cash run could end before every fault had happened;
- in a time-based tournament with 180-second breaks, the 120-second stall limit and the 60-second fault-recovery limit ran out during a scheduled break (no hand is dealt then). The time now stops counting only while the simulator's live state says the table is on a break, and every such break is recorded in the result (root cause 17).

An incorrect action was reported twice on Windows CI (root cause 18). Each time the emergency-stop fault had latched during a press. The Workbench classified it `planned-interruption` and kept its evidence, and the simulator applied exactly the intended action. But the log entry had no `action`, only the intended one, and the cross-check compared null with the applied action. The cross-check now falls back to the intended action, as the evidence record does. Entries at the end of the log are now type-checked too (stricter), and the result keeps every incorrect action's details.

**Click refused by the busy desktop host (found on Windows CI run 47426575611, root cause 20).** With 8 tables, a click met the desktop host's limit of 8 concurrent connections. The host answered `host-busy`, which it sends from its accept loop **before** reading the request, so the command never reached the input driver. The adapter did not list `host-busy` among the refusals before input, so the click was classified "possibly delivered" and the table was safety-paused.
- *Repair* (`src/execution-adapters.js`). `host-busy` is a refusal before input. The click is not re-sent: the next attempt follows a fresh reading of the screen. `host-error` (for example "fetch failed") stays "possibly delivered", because a broken connection may have delivered the command.
- *Test.* `tests/input-safety-0370m6.test.cjs`; it fails without the repair.
- *Not changed.* The host's limit of 8 connections.

### Intermittent failures investigated

**`input-driver-035`, "cancel ... emergency stop latches until reset".**

- *Cause.* The driver sent a failure reply **before** it cleared the operation. A client that answered at once with `reset-estop` found the operation still current and was refused as busy.
- *Repair.* The reply is now sent after the operation is cleared and anything it held is released.
- *Test.* Unchanged; it now passes as written.

**`http-029`.**

- *Cause.* The Mono replay program returned from `Main` while its accept loop was blocked. Under load the Mono runtime then printed `abort_threads: ...` on standard output, and that line broke the test's JSON parser.
- *Repair.* The program stops its listener and exits. The test reports any non-JSON runtime line instead of parsing it, and every case is still required.
- This was a harness defect, not a defect of the host.

**"fetch failed".** The gameplay harness's calls to the local desktop host occasionally failed with `fetch failed`. In the Milestone 4 baseline run 47343820342 this ended a scenario, which then hit the 7,200 s step limit.

- *Cause.* **Not established.** No host log entry explains it.
- *Mitigation.* The harness now reports such failures in its own steps (register, capture, reopen, emergency stop, oracle reads) and continues:
  - bounded retries with back-off;
  - after the retries, the table is retired with a recorded violation;
  - a click is never retried.
- Whether it recurs is recorded in the CI evidence of this milestone. A short clean run is not presented as proof that it is gone.

## 5. Performance (brief §7)

`tools/profile-0370m6.cjs` profiles the per-frame work on **offline fixtures only**: the bundled simulator's renderer and dealer, run in-process, with no window and no input. The same tool profiles the Milestone 5 code with `--root`.

Character classification (`TemplateSet.classify` in `src/vision-ocr.js`) took 94 % of the time.

**Change: an exact cache.**

- *Key.* A hash of the glyph's pixel values and contrast.
- *Hits.* Every hit is confirmed by a full pixel-by-pixel comparison.
- *Bounds.* 512 entries, least recently used first out.
- *Invalidation.* Whenever the templates change.
- *Results.* Copies are returned, so a cached result is never shared with a caller.

**Equivalence.** `tests/ocr-cache-0370m6.test.cjs` reads about 1,000 frames in four formats with the cache on and off. The observations are identical.

**No validation was removed.** The tracker, the strip checks, the confirmation reads and the safety checks are unchanged.

Measured in a Linux container (4-core Intel Xeon, Node v22.23.5), 800 frames per format. The tournaments ended earlier: 137 and 68 frames. These figures are for scale only. The Windows comparison of the two ZIPs on the same runner is in the validation report.

| format | Milestone 5, ms/frame | Milestone 6, ms/frame |
|---|---|---|
| tournament six-max | 28.5 | 1.58 |
| tournament eight-max | 12.6 | 1.78 |
| cash six-max | 49.1 | 1.74 |
| cash eight-max | 16.5 | 2.00 |

**Defect introduced by the faster recogniser, found by the regression suite and repaired: late frames abandoned the hand.** The Milestone 3 negative test "late capture frames never cause input" (`tests/negative-0362m3.test.cjs`) failed on every run with the cache and passed with it off and on the Milestone 5 code. The cache itself gives identical answers; the cause was speed:

- the test serves an older frame of the current hand for 600 ms. The Milestone 5 recogniser read it a few times; the Milestone 6 recogniser read it 25+ times;
- each read was refused as a contradiction (`unexplained-change`). After 25 in a row the tracker marked the hand untracked (`persistent-contradiction`) and waited for the next hand;
- the simulator was waiting for the Workbench's action, so neither moved. No input was sent; the failure was a stall, not an unsafe action.

*Repair* (`src/hand-state.js`). The tracker keeps the content key of every reading it accepted in the current hand (up to 512). A refused reading identical to one of them can only be an older frame served again, because a hand never returns to an earlier screen state. It is refused as `late-frame` (no state, no input) and does not count towards `persistent-contradiction`. Every other contradiction is handled as before.

*Tests.* `tests/late-frame-0370m6.test.cjs`:
- an older reading served 60 times is refused as `late-frame`, the hand stays tracked, and the current reading is accepted again;
- a contradicting reading that was never accepted still becomes `persistent-contradiction` (unchanged safety);
- the content key ignores only the sequence number, capture time and confidence.

`tests/negative-0362m3.test.cjs` passes unchanged.

**Memory growth** (criteria C) is judged by `tools/resource-sampler-040.cjs` (`growthReport`) for each Workbench process and for the harness's own Node process:

- growth between the first and last thirds of at most 25 % + 64 MB;
- a least-squares slope over the second half below 2 MB/min.

A run shorter than 10 minutes is recorded but not judged, because garbage-collection cycles dominate the slope of short runs.

## 5a. Sustained workloads (brief §10)

The sustained real-window workloads are run by `tools/gameplay-acceptance-0362m3.cjs` on Windows CI, one workload per runner (workflow `.github/workflows/windows-0370-m6.yml`, request `ci-request-0370m6.json`). Four options were added for them; no existing check was changed:

- `--full-duration` (cash): play the whole `--max-minutes`. `--hands` becomes the minimum the session must reach; the check itself ("at least N cash hands completed") is unchanged. Without it a cash session stops at its hand target, which cannot give a 10- or 30-minute run.
- `--level-seconds N`: time-based levels of N seconds (passed to the simulator's existing `--level-seconds`).
- `--expect-breaks`: an extra check that at least one tournament break was taken and checked by the independent audit (no hand dealt during it) and that play went on at a later level.
- fault spacing: without `--fault-every-s`, the sustained and cash suites spread every requested fault kind over the run, as the stability suite already did. Before, they injected one fault every 120 s, so a 10-minute run could end before the sixth kind (host outage) was injected and the "faults exercised" check failed.

*Defect found and repaired (test tool).* The per-tournament audit summary in the harness copied the level statistics field by field and left out the audit's `breaksChecked`, so no report showed the breaks the audit had checked. It is now included.

Checked in the fake-window mode (in-process simulator, Linux): a one-minute cash session with `--full-duration` played 37 hands against a minimum of 2 and passed every check; a two-minute six-max tournament with breaks after every level and every fault kind passed, including the break check.

## 6. Mouse speed (brief §8)

The setting is `--mouse-speed normal|fast|custom` (with `--speed`), in the gameplay tools and the runner. The launcher asks N, F or C, or takes an argument.

| setting | maximum speed |
|---|---|
| Normal | 1,200 px/s (the default and the benchmark baseline) |
| Fast | 2,000 px/s |
| Custom | 400–2,800 px/s, validated by `src/input-presets.js` |

- **Acceleration** follows the speed and stays within its own limits.
- **Scope.** The setting applies only to the bundled simulator test operations.
- **Records.** It is written to `results.json`, `SUMMARY.txt` and every gameplay report.
- **Launcher input.** The custom value typed in the launcher is passed in an environment variable and is never expanded on a `cmd` command line.

## 7. Usability (brief §9)

**Setup dialog** (`windows/Configure-Simulator.ps1`):

- **Resume saved tournament (file)**, with **Browse...**. The file is checked before anything starts. A missing file gives a warning that names it and returns the focus to the field.
- **Cancel** and Escape close the dialog without starting anything.
- Accessible names and descriptions on the new controls.
- Message boxes now have a title and an icon.

**Version.** The application is 0.37.0 everywhere. Three executables were rebuilt on Windows (CI run 47404697392, `evidence/0.37.0-m6/build/`):

- `EightMaxWorkbench.exe`;
- `EightMaxInput.exe`;
- `EightMaxTestTable.exe`.

**Separate settings.** Tournament and cash settings stay separate: the resume field is ignored for cash formats.

**Compatibility.** Saved tournament files of Milestone 5 load unchanged.

## 8. What was not changed (brief §13)

- No native solver decision execution.
- No imported strategy connected to gameplay.
- The embedded EightMax 5.1 engine is not replaced: `native/mwcli.exe` is byte-identical, and the rules of `src/engine.js` are unchanged (only its `VERSION` line).
- The EightMax solver repository is not modified.
- No dependency on a newer solver version.
- No connection to any external poker application.

## 9. Test expectation changes

See `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.md`. No test was disabled, skipped or weakened.
