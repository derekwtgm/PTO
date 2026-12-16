# 0.37.0 Milestone 6.6 - in development (package W1: defects)

Baseline: EightMax Test Workbench 0.37.0 Milestone 6.5 (`EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip`, release candidate 2, SHA-256 `441582d5...4a65`). The Milestone 6.5 manifest is frozen as `evidence/0.37.0-m66/milestone-6.5-SHA256SUMS.txt` (the `SHA256SUMS.txt` of that ZIP). No executable is rebuilt (one solver program is added unchanged: the EightMax 5.37 `mwcli.exe`); no gameplay, capture, input, simulator or desktop-host module changes.

- New engine: EightMax 5.37 (`solvers/eightmax-5.37/mwcli.exe`, build `7f6da16c6019e6a4`, Solver API 1.2.0, SHA-256 `15082670...8f96`, the unchanged program of the final 5.37 build) with its manifest, identity record and read-me, trusted in `solvers/TRUSTED-ENGINES.json` with status supported. It is the default engine of Milestone 6.6 (the newest usable supported engine); EightMax 5.36 (supported), 5.35 (legacy) and 5.1 (rollback) are unchanged and selectable; features only 5.37 has (EV policy `averageThenCurrent`) are refused `engine-feature-missing` on them. Decision and reason: `docs/ENGINES-0.37.0-M6.6.md`. New test: `tests/engines-537-0370m66.test.cjs`.
- Changed: `RUN-SOLVER-ANALYSIS.cmd` starts the analysis service, `analyze`, `identity` and `verify` with the engine manager (`--engine-manager`): the engine selected with `ENGINES.cmd select ID`, else the default engine (the newest supported engine: EightMax 5.37 since package R-W1, see below). `RUN-SOLVER-ANALYSIS.cmd 5.35 VERB ...` keeps the pinned EightMax 5.35 program of Milestone 6.4. The launcher window and the service window print the engine in effect (id, version, build, status, how it was chosen).
- Repaired: `tools/solver-analysis-0370m64.cjs identity --engine-manager` printed the pinned 5.35 program whatever engine was active; it now names the active engine. `analysis/analyzer.cjs`: with the engine manager and no usable engine, the identity and refusals no longer name the pinned 5.35 program (no version, no build); the Solver Analysis panel shows "none usable".
- Repaired: `analysis/mwcli-bridge.cjs` (the timeout race of the engine manager test, 2 of 4 Milestone 6.5 CI suite runs): after a timeout, a cancel or too much output, `runProcess` resolves only once every killed process has terminated (gone, or a zombie), polled every 25 ms for at most 2 s; processes still running then are reported in `leftoverPids` (also in the engine manager's rejection). A caller that removes the work folder or starts another engine right after a cancel no longer races the teardown.
- Version: results of version 2 and analysis reports are made as `0.37.0-m6.6`; results made by Milestone 6.5 (`0.37.0-m6.5`) still validate.
- Stale texts: the Solver Analysis heading and banner, `ENGINES.cmd`, `READ-ME-FIRST.txt` and this change log name Milestone 6.6 and the engine manager.
- Skipped tests: every skip of the suite with its reason, and the CI changes that enable the FFmpeg and EightMax 5.1 CLI tests: `docs/SKIPPED-TESTS-0.37.0-M6.6.md`.
- New tests: `tests/mwcli-bridge-0370m66.test.cjs`, `tests/launcher-0370m66.test.cjs`, `tests/version-0370m66.test.cjs`. Test expectation changes: `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`.

# 0.37.0 Milestone 6.5 - solver engines, postflop studies, quality checks, strategy store

Baseline: EightMax Test Workbench 0.37.0 Milestone 6.4 (`EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip`, SHA-256 `adb50299...2fe2`). Release record: `release-0370-m65.json`. No executable of Milestone 6.4 was rebuilt.

- New: the engine manager (`analysis/engine-manager.cjs`, `ENGINES.cmd`, `solvers/TRUSTED-ENGINES.json`, engine manifests): engines are verified (trust store, file SHA-256, build id, capabilities), selected, installed and rolled back without a Workbench rebuild. EightMax 5.36 (`solvers/eightmax-5.36/mwcli.exe`, build `7f8469d8a33cab7f`) is bundled as the supported default engine; EightMax 5.35 is kept as legacy and EightMax 5.1 (`native/mwcli.exe`) as rollback. See `docs/ENGINES-0.37.0-M6.5.md`.
- New: postflop-rooted studies, routing (preflop MCCFR, multiway postflop MCCFR, heads-up DCFR) and linked analysis (`analysis/linked-analyzer.cjs`, `src/solver-translate-536.js`, result version 2 with result classes; `docs/POSTFLOP-0.37.0-M6.5.md`), quality checks (`analysis/quality.cjs`, `docs/QUALITY-0.37.0-M6.5.md`), the persistent strategy store and checkpointed training (`analysis/strategy-store.cjs`, `analysis/training-runner.cjs`, `docs/STRATEGY-STORE-0.37.0-M6.5.md`), section 7 of the Solver Analysis panel (`src/solver-analysis-ui-0370m65.js`, `docs/SOLVER-ANALYSIS-UI-0.37.0-M6.5.md`), the endurance harness (`docs/ENDURANCE-0.37.0-M6.5.md`), coverage and performance measurements (`docs/COVERAGE-0.37.0-M6.5.md`, `docs/PERFORMANCE-0.37.0-M6.5.md`, `docs/DECISIONS62-0.37.0-M6.5.md`).
- New launchers: `ENGINES.cmd`, `RUN-0370-MILESTONE6.5-TESTS.cmd` (`READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt`). Every ZIP entry is at most 120 characters.
- Test expectation changes: `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md`.

# 0.37.0 Milestone 6.4 - native solver integration and decision validation (offline)

Baseline: EightMax Test Workbench 0.37.0 Milestone 6.3 (`EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip`, SHA-256 `9c2d8243...acf5`, branch `workbench-0370-milestone-6.3`).

- New program: `solvers/eightmax-5.35/mwcli.exe` (EightMax 5.35, build `2e68f567199245a4`, SHA-256 `621f81b1...a841`), from `EightMax-Windows-5.35.zip` (SHA-256 `62a8789a...5a21`), with the EightMax 5.35 chart libraries `solvers/eightmax-5.35/web/lib_*.js` and `IDENTITY.json`. Used only by the offline solver analysis. EightMax 5.1 (`native/mwcli.exe`) is unchanged and kept as the rollback.
- New (offline analysis, browser modules, pure): `src/recorded-hand.js`, `src/hand-recorder.js`, `src/hand-replay.js`, `src/solver-translate-535.js`, `src/decision-validator.js`, `src/solver-analysis-result.js`, `src/solver-analysis-ui.js` (the Solver Analysis section).
- New (offline analysis, Node only): `analysis/solver-identity.cjs`, `analysis/mwcli-bridge.cjs` (the only module that starts the solver: limits, timeout, cancellation, strict output checks), `analysis/chart-source.cjs` (exact-match chart lookups only), `analysis/analyzer.cjs`, `analysis/service.cjs` (127.0.0.1:48764, never the desktop host port).
- New tools and launchers: `tools/solver-analysis-0370m64.cjs`, `tools/record-hands-0370m64.cjs`, `tools/first-integration-0370m64.cjs`, `tools/standalone-run-0370m64.cjs`, `tools/standalone-spec-0370m64.py`, `tools/solver-coverage-0370m64.cjs`, `tools/solver-perf-0370m64.cjs`, `tools/m64-0370-tests.cjs`, `RUN-0370-MILESTONE6.4-TESTS.cmd` (N solver analysis, U expanded validation, W solver performance and reliability; A-V as Milestone 6.3 through the unchanged Milestone 6.3 runner), `RUN-SOLVER-ANALYSIS.cmd`, `STANDALONE-SOLVER-CHECK.cmd`.
- Changed (wiring only): `dashboard.html` (Solver Analysis navigation button, panel and script tags), `tools/build.py` (module tuple), `START.html` (built).
- Unchanged: every gameplay, capture, recognition, input, simulator and desktop-host module and every executable of Milestone 6.3; the acceptance limits; the press interlock, the emergency stop, process ownership.
- Test expectation changes: `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.4.md`.

# 0.37.0 Milestone 6.3 - stability, reliability and performance

Baseline: EightMax Test Workbench 0.37.0 Milestone 6.2 (`EightMax-Test-Workbench-0.37.0-Milestone-6.2.zip`, release candidate 2, SHA-256 `2cc00472...efed`, branch `workbench-0370-milestone-6.2`, CI run 47805938096). `EightMaxWorkbench.exe` (assembly 0.37.0.9, `0.37.0-m6.3`) and `EightMaxCapture.exe` (its own version 0.35.0 / 0.35.0.0, unchanged; rebuilt because it compiles `desktop/CaptureService.cs`) were rebuilt on Windows (CI run 47896621050, `evidence/0.37.0-m63/build/`). EightMax 5.1 (`native/mwcli.exe`), the input driver, the controlled test table, `EightMaxWgc.exe`, Node.js and `src/engine.js` are byte-identical to Milestone 6.2. No solver is connected. No acceptance limit changed.

- Changed: `src/raw-capture.js` (new), `src/frame-pool.js` (new), `desktop/CaptureService.cs`, `desktop/DesktopHost.cs`, `src/simulator-controls.js`, `tools/gameplay-acceptance-0362m3.cjs`, `tools/lifecycle-acceptance-0362m2.cjs`, `tools/evidence-frames-0370m62.cjs` (one-table memory slope, Milestone 6.2 open item 1). Captured frames now travel as raw pixels (`POST /api/capture/raw`: a 32-byte header, the metadata `/api/capture/frame` returns, then RGBA pixels) instead of PNG -> base64 -> JSON, and the client reads them into a frame pool: frames are reference-counted, a released frame's memory is detached (a stale reference reads nothing, never another frame) and reused by the next capture of the same size. The host pools its pixel buffers too. The PNG route is unchanged; `--capture png` keeps the Milestone 6.2 transport as a control arm. Every gameplay run checks that every captured frame went back to the pool after the tables stopped. Windows development runs (CI run 47888449702, the same judgement for every tree): 0 of 8 one-table 10-minute runs over the limit with raw frames, 1 of 2 with the Milestone 6.2 transport on the same tree, 1 of 4 with the Milestone 6.2 ZIP; the harness's external memory (the frames in flight) spanned about 24 MB between its 5th and 95th percentiles with PNG frames and about 2 MB with raw frames. The result of the release run is in the validation report.
- Changed: `src/fixture-dealer.js`, `src/sim-display.js`, `src/image-codec.js`. The simulator reuses one render image and one PNG row buffer per table (the same pixels and the same PNG bytes as before).
- Changed: `tools/resource-sampler-040.cjs` (memory measurement, Milestone 6.2 open item 2). Memory is judged when the RUN lasts at least 10 minutes (Milestone 6.2: when one process's samples happened to span 600,000 ms), over the same time windows for every process and for both samplers; a process present through the run is judged; a reused process id is a second process. The system sampler keeps a fixed cadence and stamps each sample with the time its processes were read. Growth is printed with its sign (Milestone 6.2 printed `+-29.8 MB`); the slope's standard error, Windows working-set trims and private bytes (informational) are reported beside it. Replayed on the 167 saved raw sample files of Milestone 6.2 runs: 1,095 judged process series instead of 776; ten runs change from pass to fail, none from fail to pass. Limits unchanged (growth <= 25 % of the first third + 64 MB, slope < 2 MB/min over the second half).
- Repaired: `src/frame-stamp.js` (new), `src/fixture-dealer.js`, `src/simulator-controls.js`, `src/boundary-trace.js`, `desktop/CaptureService.cs`, `desktop/DesktopHost.cs` (action confirmation, Milestone 6.2 open item 3: a press that ended a hand was applied by the simulator but could not be confirmed before the next hand appeared). One host request now waits until the status strip changes and returns that whole frame (`waitChange`), instead of strip polls followed by a second full capture. The simulator draws a frame stamp at the top edge of every frame: the frame revision, and a journal of the window actions it accepted (count, hand, seat, control, amount) and refused. A press that ended a hand is confirmed from the journal after the next hand is on the screen; a press the table refused is told from one that never arrived; a journal that moved by more than the Workbench sent (an input the Workbench did not send, or a duplicate) pauses the table for review before any further input. An action left unconfirmed gets the journal of the first later stamped frame of the same window as late evidence (applied or not applied), recorded on the action, its unconfirmed-input record and the history; its outcome class, the safety pause and the rule that nothing uncertain is repeated are unchanged. The harness compares every late verdict with the simulator's own record. Tables narrower than 540 px carry no stamp and keep the Milestone 6.2 behaviour.
- Changed: `src/simulator-controls.js`, `src/frame-stamp.js` (screen capture reliability). A capture whose top (stamp) and bottom (status strip) revisions differ was put together from two renders and is refused as a whole; the next whole frame is used. Raw-transport fault tests (chunked replies, connections cut at every point, inconsistent replies, refusals, aborts, timeouts) and gameplay scenario tests (eliminations, seat changes, side pots, hand transitions, interrupted captures, every fault) were added.
- Repaired: `tools/cross-check-0370m6.cjs`, `tools/lifecycle-acceptance-0362m2.cjs`, `tools/gameplay-acceptance-0362m3.cjs`, `src/simulator-controls.js` (a defect of the acceptance harness, found by the 60-minute one-table cash run of development round 1, CI run 47888449702: `no missed state transition` failed with `[126, 0]`). The Workbench keeps the newest 3,000 entries of a table's action log (a memory bound older than Milestone 5, unchanged); one window of that run lived 51 minutes and logged 3,126 actions (3,123 confirmed), and the oracle cross-check, which read only the table's own log, counted the dealer's first 126 actions of that window as applied but not confirmed. The Workbench now counts the entries it lets go (diagnostics `actionLog`) and hands them to an observer; every harness table keeps a compact copy, and the cross-check (also the input-status and misdirected-press counts) reads the whole log. Entries let go and not kept are a gap and are still counted as missed transitions - a gap never passes. Each report states how much of the log was read (`actionLog`). `--log-keep N` (testing only, recorded in the report) lets a short run exercise it. No check, limit or safety rule changed.
- Repaired: `src/fixture-dealer.js`, `tools/test-table-035.cjs`, `tests/lifecycle-host-fixture.cjs`, `tools/cross-check-0370m6.cjs`, `tools/lifecycle-acceptance-0362m2.cjs`, `tools/gameplay-acceptance-0362m3.cjs` (a second record bound of the acceptance harness, found by the 120-minute one-table cash run of development round 2, CI run 47893586525, which ran on the tree before the whole-log repair: its cross-check showed 3,000 confirmed actions against 5,000 accepted). The simulator's dealer keeps a window's newest 5,000 accepted actions (a memory bound older than Milestone 5, unchanged); a table that plays for more than about 80 minutes accepts more, and the cross-check would have set the Workbench's earliest confirmed actions against nothing (counted as confirmed but not applied) or against a later action of the same seat (a wrong action). The dealer now counts what it lets go (`acceptedDropped`); the dealers of the test tables (`tools/test-table-035.cjs`, which `START-TEST-TABLES.cmd` also starts, and the simulated host of the Linux tests) keep it - about 110 bytes per action past the first 5,000 of a window, under 0.5 MB per table-hour - and the full oracle summary returns the whole record; each report states how much of it was read (`dealerRecord`). Records let go and not kept are a gap and are counted as confirmed but not applied - a gap never passes. `--dealer-keep N` (testing only, recorded in the report) lets a short run exercise it. No check, limit or safety rule changed.
- Repaired: `tools/cross-check-0370m6.cjs` (the reconciliation of an action left unconfirmed with the simulator's record, found by the final run 47913764494 on ZIP `eeab520f...27c6`: its one-table cash run c6-1x10 failed the 6.3 check that the late journal evidence agrees with the simulator). In hand 23 seat 3 raised to 1,750 on the turn (simulator revision 455), was re-raised, and was to act again at revision 459; the Workbench typed 13060 and the injected host outage cut the click before the press (`host-error: fetch failed`, outcome unconfirmed, the table paused, nothing repeated). The simulator applied nothing more for seat 3 and the Workbench's late evidence said so (not applied). The harness, which had no press time for this press, matched it with seat 3's EARLIER raise on the same street. It now takes only an action applied after the frame the decision read (its revision); a record without that revision is matched as before. The Workbench, its classification and its evidence were right and are unchanged; no check or limit changed.
- Repaired: `tools/m63-0370-tests.cjs` (the time limit of a long run, found by the final run 47913764494: launcher option R, the 120-minute endurance run, was stopped by the runner after 45 minutes and reported TIMED OUT). The runner gave every gameplay run the part limit (`--part-timeout-min`, default 45 minutes), so the two choices new in Milestone 6.3 that run longer - R (120 minutes) and S (two runs of 60 minutes) - could never finish. A run planned for longer than the part limit now gets 1.25 times its planned minutes plus 15 minutes (R: 165, S: 90, K: 53); every shorter run keeps 45 minutes. A run stopped by its limit is still TIMED OUT and never a pass; SUMMARY.txt names the limit. No run, check or acceptance limit changed.
- Repaired: `tools/m63-0370-tests.cjs` (the minimum cash hands of a ten-table run, found by the final run 47927965823 on ZIP `861d09bd...22df`: launcher option P's two ten-table cash runs, 5 minutes each, failed only `at least 20 cash hands completed`, with 19 and 12 hands). Ten tables had no entry in the minimums and took the one-table rate times ten, while five and eight tables are asked for 5 and 7 hands in 5 minutes and completed 19 and 19 (cash 6-max), 17 and 15 (cash 8-max) with the same one mouse. Ten tables now have the eight-table minimum (40 hands per 30 minutes, scaled down for a shorter run: 7 in 5 minutes; 40 from 30 minutes up, as before); the other minimums and the check are unchanged. `tools/capacity-0370m63.cjs`: the capacity comparison names each run's table format (it printed the report's format name). Recorded in `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.3.md`.
- Repaired: `src/fixture-dealer.js`, `tools/test-table-035.cjs` (the memory of the simulator fixture when a table window is replaced, found by PC run L of 10 December 2026 on ZIP `2883bf3f...5bd6`: the one-table tournament run failed only the slope of the simulator fixture process, 3.893 MB/min over the second half against the unchanged 2 MB/min). Every new table window's dealer allocated its own frame buffers (about 3.2 MB at 800 px) and the closed window's buffers waited for a full garbage collection. A reopened window's dealer now takes over the closed dealer's buffers (`adoptFrameBuffers`, only from a closed dealer; the frames are byte-identical), and each window's oracle file is closed when the window's process has closed (before, one file stayed open per reopened window). New tests: `tests/fixture-buffers-0370m63.test.cjs` with `tests/stand-in-table-window-0370m63.cjs`, a stand-in window that lets a test run the real fixture process without opening a window (`--exe FILE.cjs`, tests only).
- New: `tools/m63-0370-tests.cjs`, `RUN-0370-MILESTONE6.3-TESTS.cmd` (A-M, T and I as Milestone 6.2; P capacity: 1, 2, 5, 8 and 10 tables in four formats; R endurance: 120 minutes; S one-table memory for 60 minutes; V the 3840 x 2160 / 125 % display check, which plays only on that display), `tools/capacity-0370m63.cjs` (per run: confirmed actions per table per minute, latencies, CPU and memory by process role, errors, the memory judgement; per role, CPU is the % of one core over the run and memory the peak working set at one moment, with the number of processes over the run and the most alive at once - the package committed first for the final run 47904944269 added up the processes of a role that ran one after another, for example 11 table windows of a one-table tournament run as 501 MB), `tools/make-release-0370m63.py`, `release-0370-m63.json`.
- New tests: confirmation journal, memory judgement, raw transport, capture scenarios, the whole-log cross-check (`tests/action-log-0370m63.test.cjs`), the whole dealer record (`tests/dealer-record-0370m63.test.cjs`), the Milestone 6.3 runner, release.
- Test expectation changes: `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.3.md`.

# 0.37.0 Milestone 6.2 - reliability release

Baseline: EightMax Test Workbench 0.37.0 Milestone 6.1 (`EightMax-Test-Workbench-0.37.0-Milestone-6.1.zip`, SHA-256 `3fec6b61...b47c`, branch `workbench-0370-milestone-6.1`, CI run 47720783184). `EightMaxWorkbench.exe` (assembly 0.37.0.8, `0.37.0-m6.2`), `EightMaxInput.exe` (`0.37.0-m6.2`) and `EightMaxTestTable.exe` were rebuilt on Windows (CI build record `evidence/0.37.0-m62/build/m62-build.json`); EightMax 5.1 (`native/mwcli.exe`), the capture helpers, Node.js and `src/engine.js` are unchanged.

- Repaired: `src/hand-state.js`, `src/boundary-trace.js`, `src/simulator-controls.js` (seating contradiction, one-table tournament hand 22 -> 23, 6.1 local report). The rejected reading combined two rendered frames: the status strip of revision 140 over the table of revision 141, read with revision 140's view seat (the capture tear probe `tools/tear-probe-0370m62.cjs` checks for such combined captures on Windows). A reading is now compared with the frame its status strip names: a revision accepted before and now read with other content, or a strip whose 'hand in progress' bit disagrees with the table's hand-over banner, is refused as `frame-mismatch` before any other check, without making the hand untracked (the same content read three times in a row is a stable picture and is checked like any other reading). A refused opening reading no longer abandons the hand at once: the next reading of the same hand is checked as its opening, and a second refusal confirms the contradiction. Genuine contradictions are refused with their codes as before. Replay tool `tools/boundary-replay-0370m62.cjs`; regression `tests/seating-replay-0370m62.test.cjs` (the published event sequence; the combined observation refused, the next valid observation accepted).
- Changed, not resolved: `src/simulator-controls.js`, `tools/gameplay-acceptance-0362m3.cjs`, `tools/lifecycle-acceptance-0362m2.cjs` (one-table memory slope; the final Windows run of release candidate 1, 47787250955, still failed the slope in 3 of its 10 one-table 10-minute runs - see the validation report, section 4). A finished table released its frames only at the end of the run (Milestone 6.1 kept every retired table's frames); the harness kept the two raw evidence frames of every unconfirmed input (1.5 MB each at 800 x 500, 2.4 MB at 1000 x 625) - they are now kept as the lossless PNG the evidence files always held (`tools/evidence-frames-0370m62.cjs`); the diagnostics recorder of a multi-table run keeps 2 000 events in memory (its dump writes the last 1 500). The harness is started with `--min-semi-space-size=16 --max-semi-space-size=16` (`tools/m62-0370-tests.cjs`): after a quiet period (the minimise fault), V8 shrank the young generation and regrew it inside the judged half of a 10-minute run. The limits, the raw samples and the 10-minute judgement are unchanged; every run records the Node flags it had.
- Changed: `tools/resource-sampler-040.cjs` (diagnostic only). The harness's own samples add the committed heap, its spaces, external and array-buffer memory, garbage collections, the memory just after each major collection (`gcFloor`), the sizes of the stores the run keeps, private bytes of every process and the Node flags; `EIGHTMAX_DIAG_HEAP_SNAPSHOTS` (`tools/gameplay-acceptance-0362m3.cjs`) writes heap snapshots for diagnosis: taking one pauses the harness and allocates, so such a run is a diagnosis run and never an acceptance run (its memory figures are still computed and reported).
- Changed, not resolved: `src/action-timeline.js`, `src/simulator-controls.js`, `tools/lifecycle-acceptance-0362m2.cjs`, `tools/resource-sampler-040.cjs`, `tools/gameplay-acceptance-0362m3.cjs` (one-table memory slope, release candidate 2: what a run keeps per action). Heap snapshots of one-table runs showed, per completed action, an object in the action-timeline store and the driver's reply (with its press trace) and the timeline durations as objects in the table log (up to 3 000 entries), an object per host request in the harness's request log, the parsed resource samples, and one more bound function per action (the per-action wrapper of `adapter.submit` was put back as a bound copy of the function it replaced, so every later submission went through one more layer). Now the timeline store keeps one row of numbers per action and the request log one row per request (every summary and check reads the same values), resource samples are written to the work folder as they are taken (the raw samples written at the end are unchanged), all but the newest 20 table-log entries keep the reply and the timeline as JSON text (the diagnostics export writes exactly the same text; about a third less memory per entry) and the wrapper puts back the exact function. Windows development run 47796892409 (the first three changes; 12 one-table 10-minute runs and 2 of 20 minutes beside 4 runs of release candidate 1): the harness's private bytes grew 1.01 MB/min over the judged half on average, against 2.38 for release candidate 1; the judged slope passed 11 of 12 runs at 10 minutes and 2 of 2 at 20 minutes (release candidate 1: 3 of 4). The run that failed (3.22 MB/min) did so through swings of the captured-frame buffers (+2.02 MB/min of array buffers in the judged half; private bytes +0.48), not retained data. The table-log and wrapper changes were verified locally; their first Windows runs are the final run of release candidate 2. The limits, the raw samples and the judgement are unchanged. Tests `tests/memory-compaction-0370m62.test.cjs`, `tests/log-compaction-0370m62.test.cjs`.
- Repaired: `src/input-scheduler.js`, `tools/lifecycle-acceptance-0362m2.cjs`, `tools/gameplay-acceptance-0362m3.cjs`, `tools/test-table-035.cjs`, `desktop/testtable/EightMaxTestTable.cs` (input delivery, window-change family: the 6.1 local lost release at minimise / restore, the 6.1 CI two-table lost release and eight-table misdirected press). A window change made by the harness (restore, reopen, close) holds an exclusive lease: no other table's press is in progress while it happens, and it waits for the window's own "applied" report. `--overlapping-faults` keeps the Milestone 6.1 behaviour as a control.
- Repaired: `desktop/input/Driver.cs`, `desktop/input/Platform.cs`, `src/windows-input-driver.js`, `src/simulator-controls.js`, `tools/lifecycle-acceptance-0362m2.cjs` (input delivery, raise family: the 6.1 CI five-table rejected action). A press right after the driver raised a covered table could reach no window: about 2 ms after the button went down Windows deactivated the target (foreground NULL) in favour of the thread of the window that had covered the point, although `WindowFromPoint` and the press interlock already saw the target on top. Every such press on Windows CI (Milestone 6.1 and 6.2 runs: 8 in 9 840 presses with the Milestone 6.1 raise, 1 in 9 821 with one awaited raise) followed a raise made AT the press point while the pointer rested there since before the raise. Two changes, both on by default: raise mode `await` makes one SetForegroundWindow request and waits until the window is foreground and active (the 6.1 raise added BringWindowToTop and a second request), otherwise refuses the press before any input (`raise-unsettled`); and a covered or inactive target is raised before the pointer moves to the control, so the whole motion lies between the raise and the press (`raiseBeforeMove`). Windows CI (development runs 47751370319, 47759443354, 47769056464): a raise at the press point lost 17 presses in 49 117 five- and eight-table actions across every variant tried (the 6.1 raise, `await`, and each with the pointer re-arriving one pixel aside and back); raising before the motion lost none in 24 924 actions (run 47775072739, ten 30-minute five- and eight-table runs, about 19 900 raised presses; about 8.6 were expected). `fallback` (the 6.1 raise), the Milestone 6.1 order (`--raise-before-move off`), the re-arrival (`--raise-rearrive on`; no free adjacent point: `raise-unsettled`, nothing pressed) and a stability check are kept as options for comparison runs. The driver reports an activation trace (foreground, active and capture windows, thread ids) around every press.
- Repaired: `desktop/input/Driver.cs` (input delivery, press guard: a false manual override after a misdirected press, found by the Windows CI overlapping-faults control run 47751370319). When the target window vanished at the instant of a press (there: minimised), the press reached the window beneath and the guard released it just above or below the control it reached. That move was the driver's own, but its commanded position stayed at the press point; when the control spanned the whole screen (the desktop list view), Windows clamped the move to the bottom row and the next operation, for any table, read the pointer as moved by someone else: every table yielded (`manual-override`) for the rest of the run. The release move is now the commanded position (read back where Windows put the pointer), the press record says whether the release really ended outside the control (`releasedOutsideControl`: true, false or unknown), and the message no longer claims a release off a control that covers the whole screen or whose extent is unknown. The press is still refused as `press-misdirected` and never repeated; a real manual move is still detected.
- Changed: `desktop/DesktopHost.cs`, `tools/host-trace-0370m61.cjs` (host contention under load: the Milestone 6.1 repair, retested; Windows CI run 47769056464). In 2 of the 12 heaviest development runs the host refused 13 requests `host-busy` (all 8 slots taken). The harness had 1-4 requests waiting for reply headers at the time, and the machine was 3-36 % busy. What held the slots was not recorded. A slot was released only after the request-log line was written, under the log lock that appends to the log file every 20 lines and on every error. A slot also covers the reply body, which the harness's trace no longer counts as open once the headers arrive. Now the slot is released before the log line is written. Every slot has a holder record (path; phase: queued, read, route, write or close; age), every busy reply logs the holders it saw, and the log write is timed (`requestLogMsMax`, `requestLogWritesOver100Ms` and `holdersNow` in `GET /api/desktop/requests`). The trace records a host-log read that the host refused as refused (it was recorded as an empty log) and reads the log once more after 1.5 s. It also counts replies whose body the caller has not finished reading (`bodyPending`, `peakOpenWithBodies`; every refusal's snapshot lists them with their age), since the host serves them until the body is read. The real host was run under Mono on Linux with all eight slots held: the ninth request was refused after the 250 ms wait and its log line named the eight holders (Linux only: NOT Windows execution). Whether the log write caused the 13 refusals is not proven; the holder records show what holds the slots if it happens again. The Milestone 6.1 host, retested under the same load (development round 5, run 47775072739): 30 `host-busy` refusals in 4 of 12 heavy runs (192,513 requests), each while the harness had 1-4 requests waiting for headers; every refused input command was refused before any input (nothing sent, nothing repeated). A second cause was then measured with the real host under Mono: request handlers run on the thread pool, whose default minimum is one thread per processor (4 on the hosted CI machines), and a handler waiting for a thread holds its slot. With all eight slots held, the busy reply to a ninth request came after 2,941 ms instead of the 250 ms wait. The pool minimum is now 32 worker and 32 I/O threads (raised only; set before the host accepts connections; written to the request log), and the same measurement gives 257 ms. The time each handler waited for a thread is recorded (`handlerQueueMsMax`, `handlersQueuedOver100Ms`, `poolBusyThreads`, and on every busy line). Unchanged: 8 slots, the busy pool of 8 with its 250 ms wait, a busy request is read but never executed, the client's own limits.
- Changed: `tools/host-contention-probe-0370m61.cjs`. The result is written even when the probe cannot run; a host already answering on port 48713 is reported instead of starting a second one; each level records the machine's CPU use.
- New: `tools/m62-0370-tests.cjs`, `RUN-0370-MILESTONE6.2-TESTS.cmd` (A-M, T, I; L and M: the one-table memory workloads), `tools/make-release-0370m62.py`, `release-0370-m62.json`.
- New tests: seating replay, memory retention, memory compaction, log compaction, tear probe, raise modes, exclusive window changes, host probe, host slots, the Milestone 6.2 runner, release.
- Test expectation changes: `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md`.

# 0.37.0 Milestone 6.1 - reliability release

Baseline: EightMax Test Workbench 0.37.0 Milestone 6 (`EightMax-Test-Workbench-0.37.0-Milestone-6.zip`, SHA-256 `28f366cb...3947`, branch `workbench-0370-milestone-6`, CI run 47435354153). `EightMaxWorkbench.exe` (assembly 0.37.0.7, `0.37.0-m6.1`), `EightMaxInput.exe` (`0.37.0-m6.1`) and `EightMaxTestTable.exe` were rebuilt on Windows (CI run 47716995407, `evidence/0.37.0-m61/build/`). EightMax 5.1, `EightMaxCapture.exe`, `EightMaxWgc.exe` and `src/engine.js` are byte-identical to Milestone 6. No solver is connected. No acceptance limit changed.

- Repaired: `tools/m6-0370-tests.cjs`, `tools/m61-0370-tests.cjs` (option H). Sustained cash runs used `--hands 1000000` without `--full-duration` and stopped at the time limit with the target unmet. They now run `--max-minutes 10 --full-duration` with the Windows CI minimum hand count (4 hands for one table, 8 for two).
- Repaired: `desktop/DesktopHost.cs`. With all 8 connection slots taken, the Milestone 6 host closed the connection without reading the request; the client saw a reset (`fetch failed`, ECONNRESET), which the adapter must treat as possibly delivered. A slot was also held through the 500 ms drain after the reply, so 4 clients could already be refused. Now the slot is released once the reply is sent; a connection that finds no slot waits up to 250 ms for one, otherwise its request is read and answered `503 host-busy` without being executed; listen backlog 32. `GET /api/desktop/requests` (version 2) reports the connection counters. Windows CI probe (run 47716995407): Milestone 6 host, resets at 4 to 12 clients; Milestone 6.1 host, none at 4 to 9 clients.
- New: `tools/host-trace-0370m61.cjs`. Every host request of a gameplay run: timing, open requests at start and end, status, host error code, network cause of a `fetch failed`, occupancy histogram, snapshots around each failure, the host's own request log, and reconciliation of failed input requests with the simulator record. Written as `host-trace-<run>.json`.
- New: `tools/host-contention-probe-0370m61.cjs`. Read-only probe of a host it starts and owns.
- New: a run that ends early is recorded as FAILED with `run-abort` (the event awaited, the table, window and process, the last fixture output, the active fault) and kept in the diagnostic ZIP (`tools/lifecycle-acceptance-0362m2.cjs`, `tools/gameplay-acceptance-0362m3.cjs`).
- New: `src/boundary-trace.js`. Frames, accepted observations and tracker state around every hand boundary; a seating contradiction (for example a seat reported eliminated after a positive settled stack) dumps the window with PNG frames. Released frames are dropped (the fake harness had held about 1 GB).
- Changed: `desktop/input/Driver.cs`, `desktop/input/Platform.cs`, `src/windows-input-driver.js`, `src/execution-adapters.js`, `src/simulator-controls.js`. The driver reports a press trace (cursor, foreground window, window under the cursor at the check and at mouse down / up, timings); it is kept with every unconfirmed press. Candidate repair `raiseSettle` (off unless a run passes `--raise-settle`): after raising a covered simulator window the driver waits until that window has processed the raise and is still foreground and on top at the point; otherwise the press is refused before any input (`raise-unsettled`), never repeated.
- Changed: `desktop/testtable/EightMaxTestTable.cs`, `src/fixture-dealer.js`. Window-message trace (button down / up, click receipt, minimise / restore) for the reconciliation of lost clicks; never counted as a lost click by itself.
- Changed: `tools/resource-sampler-040.cjs`. Every process is labelled by role (desktop host, input driver, simulator window, capture helper, and each Node process by the script it runs: harness, test runner, simulator); raw samples and exact spans are kept; the first sample is at t = 0. Limits unchanged (growth <= 25 % of the first third + 64 MB, slope < 2 MB/min, judged on 10 minutes or more).
- New: `tools/m61-0370-tests.cjs`, `RUN-0370-MILESTONE6.1-TESTS.cmd` (A-K, T, I), `tools/make-release-0370m61.py`, `release-0370-m61.json`.
- New tests: run abort, boundary trace, memory roles, press trace, dealer trace, host trace, the Milestone 6.1 runner, release.
- Test expectation changes: `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.1.md`.

# 0.37.0 Milestone 6 - reliability, safety, performance and sustained simulator validation

Baseline: EightMax Test Workbench 0.37.0 Milestone 5 (`EightMax-Test-Workbench-0.37.0-Milestone-5.zip`, SHA-256 `db524a4b...e829`, branch `workbench-0370-milestone-5`, CI run 47359422143). The application version is now 0.37.0: `EightMaxWorkbench.exe`, `EightMaxInput.exe` and `EightMaxTestTable.exe` were rebuilt on Windows (CI run 47404697392, `evidence/0.37.0-m6/build/`). EightMax 5.1, `EightMaxCapture.exe`, `EightMaxWgc.exe` and the rules of `src/engine.js` (only its VERSION line changed) are unchanged. No solver is connected.

- Changed: `desktop/input/Driver.cs`, `desktop/input/Platform.cs`. Press interlock: immediately before each button press the driver checks again, under the emergency-stop lock, that the cursor is at the checked point and that the window under it is the registered target of the registered process; otherwise nothing is pressed (`press-interlock`, never repeated). Registration accepts only the bundled simulator windows. A failed input operation reports whether any of its input reached Windows (`pressed`), and the reply is sent only after the operation is cleared (the intermittent input-driver-035 emergency-stop failure).
- Changed: `src/windows-input-driver.js`, `src/execution-adapters.js`, `src/input-scheduler.js`. The `pressed` flag is carried to the outcome; a failed revalidation names its reason.
- Changed: `src/simulator-controls.js`. Six outcome classes for every operation (confirmed, rejected, planned interruption, safety refusal, invalid target, unconfirmed; acceptance criteria B); a planned harness stop drains the confirmation already in flight (`confirmAfterStop`, opt-in; an operator stop keeps the Milestone 3.2 behaviour); a minimise during confirmation is an invalid target (safety pause, never repeated).
- Changed: `src/hand-state.js`. Cash seats not dealt in are `not-dealt-in` with `stackKnown: false` (were `eliminated` with stack 0). Tournament eliminations are unchanged.
- Repaired: `src/hand-state.js`. A reading identical to one already accepted in the current hand (an older frame served again) is refused as `late-frame` and no longer counts towards `persistent-contradiction`. With the faster recogniser a burst of late frames had made the hand untracked and stalled the table (no input was sent). Regression test `tests/late-frame-0370m6.test.cjs`.
- Changed: `src/vision-ocr.js`. Exact classification cache (full pixel comparison on every hit, bounded, invalidated with the templates). Offline profile: 28.5 -> 1.6 ms per six-max tournament frame, 49.1 -> 1.7 ms per six-max cash frame; observations identical with the cache on and off.
- Changed: `windows/M31-Lib.ps1`, `windows/M31-HostStart.ps1`, `windows/Test-Milestone31.ps1`. Processes are stopped only after their recorded identity (id and start time) is verified; system processes and other sessions are never stopped.
- Changed: `windows/Configure-Simulator.ps1`. Resume a saved tournament from a file; accessible names on the new controls; Cancel button; messages with a title and the action to take.
- Changed: `tools/gameplay-acceptance-0362m3.cjs`, `tools/lifecycle-acceptance-0362m2.cjs`, `tools/resource-sampler-040.cjs`. Fault injection (close and reopen, move and resize, minimise, focus loss, host outage, emergency stop) with recovery checks; every operation classified; memory growth judged on runs of 10 minutes or more; `--mouse-speed normal|fast|custom`.
- Changed: `tools/gameplay-acceptance-0362m3.cjs` (sustained workloads). `--full-duration` plays a cash session for the whole `--max-minutes` (`--hands` is then the minimum); `--level-seconds` sets time-based levels; `--expect-breaks` requires at least one tournament break checked by the audit; without `--fault-every-s` every requested fault kind is spread over the run. Repaired: the per-tournament audit summary dropped the audit's break count.
- Repaired (found on Windows CI run 47426575611, root cause 20): `src/execution-adapters.js`. A click that the desktop host refused with `host-busy` (all 8 connection slots in use; the host refuses before reading the request) is now a refusal before input, not "possibly delivered". It is not re-sent. `host-error` (for example "fetch failed") is still "possibly delivered". Test: `tests/input-safety-0370m6.test.cjs`.
- Repaired (test tools, found on Windows CI run 47412019320): `tools/cross-check-0370m6.cjs` (the harness's oracle cross-check, moved out): a flagged action in the middle of the log is no longer a missed state transition, and a flagged action of the wrong type is a wrong action. `tools/gameplay-acceptance-0362m3.cjs`: the oracle reconciliation needs the same street and a time after the press; a pause that a fault on another table caused is resumed only when the press lies in that fault's window and the simulator's record agrees; new check, no `rejected` press the simulator applied; close + reopen on one-table `--faults` runs; scheduled tournament breaks (only while the simulator reports one) no longer count toward the stall and fault-recovery limits, and each is recorded; the cross-check judges a flagged entry without a recorded action by its intended action (an emergency stop latched during the press; root cause 18) and type-checks the entries at the end of the log too; every incorrect action is kept in the result with what was sent and what the table applied (`incorrectActionDetails`). `tools/m6-0370-tests.cjs`: the fake cash fault run plays its whole 2 minutes. `windows/Test-Milestone31.ps1`: reads the Milestone 6 release record. `tests/windows/M6-Setup-Dialog.ps1`: reads accessible names through MSAA and the warning box through Win32, and stops the processes it started.
- New: `tools/state-oracle-0370m6.cjs` (hand state against the simulator truth), `tools/profile-0370m6.cjs` (offline per-frame profile), `tools/m6-0370-tests.cjs` and `RUN-0370-MILESTONE6-TESTS.cmd`.
- New tests: input safety, outcome classes, state oracle, late frame, OCR cache, memory growth, release.
- Version: 0.37.0 in `src/engine.js`, the desktop host, the test table, the input driver (0.37.0-m6), `windows/Common.ps1`, `windows/M31-Lib.ps1` and the diagnostics.
- Test expectation changes: `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.md`.

# 0.37.0 Milestone 5 - advanced tournament functionality

Baseline: EightMax Test Workbench 0.37.0 Milestone 4 (`EightMax-Test-Workbench-0.37.0-Milestone-4.zip`, SHA-256 `5f962acb...ab5d`, branch `workbench-0370-milestone-4`, CI run 47262300569). No Windows executable is rebuilt. EightMax 5.1 and the rules engine `src/engine.js` are byte-identical. No solver is connected; ICM is analysis only.

- New: `src/tournament-structure.js`. Blind structures (fixed, by time, by hands), breaks, eight presets (standard, turbo, hyper-turbo, deep; by time and by hands), custom levels, versioned preset files, ante types (none, individual, big-blind), payouts of a simulated prize pool, finishing places with simultaneous eliminations and ties. The rules are in its header and `docs/TOURNAMENT-RULES-0.37.0-M5.md`.
- New: `src/icm.js`. Offline Malmuth-Harville ICM calculator (exact dynamic programme, cross-checked by enumeration and an exact rational reference `tools/icm-reference-0370m5.py`, 12 reference cases in `examples/icm/`). Chip EV and money equity are kept apart. No gameplay, capture, input or decision module uses it.
- New: dashboard section "Tournament structure and ICM" (`src/tournament-ui.js`).
- Changed: `src/sim-tournament.js`. `TournamentTable` (extends the unchanged engine table: stakes between hands, the three ante types, settlement of folded-only contribution levels) and `TournamentSession` (clock, levels, breaks, pause, resume, restart, places, prizes, versioned save / load with CRC-32 and consistency checks).
- Repaired (carried defect, simulator side): a hand in which a small blind folds above two shorter all-in players stopped the table with "Pot has no eligible player" (engine settlement). The tournament table now settles it (dead chips go to the pot below); the independent ledger audit checks it. `src/engine.js` itself is unchanged.
- Changed: `src/sim-audit.js` and `src/hand-ledger.js`. The independent audit checks each hand's level (from the clock or the hand count), breaks, the big-blind ante (blind first, ante dead in the main pot), finishing places and prizes, and continues across a save and load.
- Changed: `src/hand-state.js` and `src/simulator-controls.js`. The Workbench's hand tracker is told the structure (every level's stakes, the ante type) and recognises hands opened at a new level.
- Changed: `src/game-format.js` and `src/engine-compat.js`. The tournament reservations of Milestone 1 (payouts, ICM, blind progression, big-blind ante) are lifted and validated.
- Changed: `src/fixture-dealer.js`, `src/sim-display.js`, `tools/test-table-035.cjs`, `windows/Configure-Simulator.ps1`. The simulator plays tournament sessions with the structure options; the table shows level, time or hands left, players, average stack, stacks in BB, places and prizes; the setup dialog has a "Tournament structure" group; pause, resume, save and restart can be typed in the simulator console; `--resume-from` continues a saved tournament.
- Repaired (found by Windows CI): the Milestone 3.1 runner's cleanup could stop Windows system processes of another session (`csrss`, `winlogon`, `dwm`), because it finds its processes by parent process id and Windows reuses ids. `windows/M31-Lib.ps1` now never counts a system process or a process of another Windows session. The setup-dialog CI helper and the tournament-session tool were also corrected (development report, defects 5 to 8).
- New tests: tournament structure, session, tracking across levels, 1000 complete tournaments per format, ICM, dashboard section, release. `tools/gameplay-acceptance-0362m3.cjs --structure` plays the real-window suites with progressive blinds; `tools/tournament-session-windows-0370m5.cjs` runs a tournament session in a real window.
- New: `RUN-0370-MILESTONE5-TESTS.cmd` and `tools/m5-0370-tests.cjs`. Modes: startup, tournament, icm, campaign, regression, windows and everything.
- Test expectation changes: `docs/TEST-EXPECTATION-CHANGES-0.37.0-M5.md`.

# 0.37.0 Milestone 4 - version-independent solver compatibility and offline strategy validation

Baseline: EightMax Test Workbench 0.37.0 Milestone 3 (`EightMax-Test-Workbench-0.37.0-Milestone-3.zip`, SHA-256 `26241345...ae2a`, branch `workbench-0370-milestone-3`). No Windows executable is rebuilt. EightMax 5.1 is byte-identical. EightMax 5.24 and 5.25 are inspected and described, but not shipped, started or connected. Decision execution stays disabled.

- New: `src/engine-compat.js`. Engine profiles (`engine-profiles/*.json` for 5.25, 5.24 and the embedded 5.1), identity and build verification, capability discovery (engine support kept apart from what the Workbench represents), protocol and strategy-format checks, backward-compatibility statements, replaceable adapters (adapter API 2) and explicit rejection codes. No engine version is hard-coded.
- New: `src/engine-inspector.js`. Static inspection of an engine folder: identity files, build strings in the programs, integrity against `SHA256SUMS.txt`, strategy databases. Nothing is executed.
- New: `src/engine-registry.js`. The engine register: several installations, selection for offline study inspection, imported profiles. Execution flags are always false and are repaired when a stored register claims otherwise.
- New: `src/strategy-import.js` and `src/strategy-validate.js`. Offline reading of EightMax study results, fixtures, native states EMMW4 / EMMC4 (checked row by row against the engine's own node query), native specs, checkpoints, training envelopes and analytics. Availability maps list what a file does not contain. Structural validation reports keep the engine's accuracy statements apart, with `gtoClaim: false`.
- New: `src/solver-interface.js`. The solver interface 1.0 (specification, validators, negotiation, an offline responder that answers only exact matches), with 31 synthetic fixtures in `examples/solver-interface/`.
- New: dashboard section "Engine management" (`src/engine-management-ui.js`) and `tools/engine-tools-0370m4.cjs` (inspect-engine, import-strategies, validate).
- New: `RUN-0370-MILESTONE4-TESTS.cmd` and `tools/m4-0370-tests.cjs`. Modes: startup, engine, strategy, interface, regression, folder and everything.
- Changed: `src/game-format.js` exports five existing constants for the compatibility layer; there is no behaviour change. `dashboard.html` and `tools/build.py` embed the new modules and profiles.
- Changed: `src/engine-registry.js` now saves the repaired execution flag on load. This was found by the isolation test during development.
- Repaired in development (found by validating all 113 strategy databases of the real 5.25 release): ranges are now read in the engine's own notation (pairs, classes, `+` and `-` ranges, `random`, percentages, overwrite semantics, single-precision weights, board-blocked combinations left out). Before, 45 of the databases were wrongly reported structurally invalid. A file written by an engine version that no profile describes is now a warning ("not supported or verified by this Workbench") instead of a failure; a build that belongs to another version still fails. Result: 60 valid, 36 valid with warnings, 17 not validated (EMZ1), 0 invalid.
- Changed: `tools/build.py` refuses to build without engine profiles.

# 0.37.0 Milestone 3 - six-max and eight-max cash games in the simulator

Baseline: EightMax Test Workbench 0.37.0 Milestone 2 (`EightMax-Test-Workbench-0.37.0-Milestone-2.zip`, SHA-256 `ef5db07c...a08`, branch `workbench-0370-milestone-2`, CI run 47181183788). No Windows executable is rebuilt. EightMax 5.1 is byte-identical. EightMax 5.24 is neither shipped nor connected. All amounts are simulated chips.

- **Cash rules** (`src/sim-cash.js`, new): a `CashTable` extends the existing rules engine (`engine.js`, unchanged). There is no second poker engine.
  - Fixed blinds and an optional ante.
  - Individual starting stacks, with empty seats and seats that start sitting out.
  - A buy-in range, checked on every buy-in, rebuy and top-up.
  - Rake: a percentage, rounded down to whole chips, after uncalled bets are returned. The cap, or caps by players, applies once per hand. No-flop-no-drop is optional. The rake is allocated over the main and side pots by largest remainder and tracked separately.
  - A single live UTG straddle of 2 to 10 BB. The rules cover the bet to call, the minimum raise, action after the straddler, the straddler's option, the short-stack and all-in restrictions, at least four players, and the postflop order. Other straddle types are refused as `unsupported-straddle`.
  - `CashSession`: automatic, manual or no rebuys; automatic top-ups; joining, leaving, sitting out and returning, between hands only. There are no eliminations. The session runs until stopped or until fewer than two players can be dealt in. Its accounting must reconcile: chips on the table + rake + chips cashed out = chips bought in.
- **Independent audit of cash hands:**
  - `hand-ledger.js` gains the straddle (forced bet, order, option, minimum raise) and an independent BigInt rake calculation (`rakeDue`). Showdown and settlement are net of rake.
  - `position-map.js` gains `straddleOrder`.
  - `sim-audit.js` gains a cash mode: seat adjustments between hands, straddle and per-pot rake checks, its own rake total and the cash statistics.
- **Defects found and repaired in development**, each by a new test:
  - (1) A folded small blind above a short all-in big blind: the independent engine refunded the folded blind's excess instead of treating it as dead money, so it disagreed with the simulator on the rake (both now treat it as dead money).
  - (2) Two all-ins below the small blind with the small blind folded: the shared settlement threw for a pot level holding only folded money. The cash settlement handles it; the tournament engine is unchanged, a documented pre-existing edge case.
  - (3) The Workbench hand tracker (`hand-state.js`) treated a cash table as a tournament. A player busting heads-up would have ended the "tournament" and stopped automation. It now has an explicit cash mode: seats not dealt in are `not-dealt-in`, busts are `busted`, and there is never a tournament end.
  - (4) The acceptance tool counted cash hands only when a table finished, so a cash run could never reach its hand target. It now counts hands live from the oracle.
- **Found by Windows CI and repaired** (development report, defects 6-8):
  - (6) The cash gameplay suite had the fixed 15-minute outer limit of the other suites; it now gets `--max-minutes` + 10 minutes.
  - (7) A PowerShell lint failure (an apostrophe inside a double-quoted string in `Configure-Simulator.ps1`); the text was reworded, the lint is unchanged.
  - (8) The acceptance tool registered tables with a 1-hour authorization, so runs longer than an hour were (correctly) emergency-stopped when it expired. It now asks for the run's budget plus 15 minutes, in whole hours (1 hour for runs of 45 minutes or less; still at most 8 hours).
- **Simulator windows** (`fixture-dealer.js`, `sim-display.js`, `tools/test-table-035.cjs`):
  - `--format cash-6max|cash-8max` with the options for stakes, buy-ins, straddle, rake, no-flop-no-drop, rebuys, top-ups, sitting out and `--cash-events`.
  - `--check-setup` reports every cash field.
  - Two cash panels on the table: the session (stakes, hand, pot, rake, effective stack, buy-ins, rebuys, top-ups, leaves) and the seats (state, chips, profit and loss). They are drawn outside every region the Workbench reads.
  - Seats not dealt in are drawn as OUT or EMPTY.
  - The oracle gains `cash` state, `cash-events`, `session-waiting` and `session-complete`.
- **Setup dialog** (`windows/Configure-Simulator.ps1`): four formats. A "Cash game" group sits after the tournament fields and is enabled only for cash formats, so the tournament fields, their tab order and their arguments are unchanged.
- **Workbench:**
  - Simulator controls step 1 offers the four formats. A "Cash game" row (blinds, ante, straddle, rake, cap, no-flop-no-drop) is validated as you type and passed to the table controller and hand tracker only for cash formats.
  - The game-format panel marks all four formats as simulator-implemented.
  - `tools/gameplay-acceptance-0362m3.cjs --suite cash --format cash-*` adds checks for hands played, no incorrect action, no reconstruction failure, accounting, straddle and rake, and the audit.
  - The lifecycle acceptance tool accepts the cash formats.
- **Tests:**
  - New suites: `tests/sim-cash-0370m3`, `sim-window-0370m3`, `workbench-cash-0370m3`, `release-0370m3`. They include at least 10,000 audited headless hands per format over ten configurations, a 20,000-hand session per format, mutation tests and determinism.
  - New tools: runner `tools/m3-0370-tests.cjs`, launcher `RUN-0370-MILESTONE3-TESTS.cmd`, release builder `tools/make-release-0370m3.py`, Windows CI helper `tests/windows/M3-Setup-Dialog.ps1` and the Windows CI workflow `windows-0370-m3.yml`.
- **Changed test expectations** (justified in the validation report): in the Milestone 1 tests, a cash ante, rake, straddle and rebuys now validate, and the feature matrix shows four formats; the Milestone 2 window test uses `cash-9max` as its refused format; the release tests accept the Milestone 3 READ-ME-FIRST and changelog headings.
- Not in this milestone: solver integration, rising tournament blinds, big-blind antes, ICM and payouts, other straddle types. The carried Milestone 4.0 known defects are not repaired here (see the validation report).

# 0.37.0 Milestone 2 - six-max and eight-max tournament simulator

Baseline: EightMax Test Workbench 0.37.0 Milestone 1 (`EightMax-Test-Workbench-0.37.0-Milestone-1.zip`, SHA-256 `3db310e0...d8b`, branch `workbench-0370-milestone-1`). No Windows executable is rebuilt; EightMax 5.1 is byte-identical; EightMax 5.24 is neither shipped nor connected.

- **Simulator formats** (`src/sim-tournament.js`): six-max and eight-max tournaments set up from a validated Milestone 1 game-format configuration (seats, stacks with empty seats, small and big blind, individual ante, first button); cash formats refused as `feature-not-implemented`. Deterministic scripted test policy (fold, check, call, min / two-thirds-pot / pot raises, all-in) and headless tournaments for tests. No solver.
- **Independent rules audit** (`src/sim-audit.js`): every simulated hand is replayed in the independent rules engine (`hand-ledger.js`) and the Milestone 1 position service (`position-map.js`): seat count, chip conservation, stack carry-over, moving button over empty / eliminated seats, small and big blind (the big blind is never omitted), forced bets, first actor preflop and on every street, actor, pot and legal actions after every action, showdown payouts with side pots and odd chips, settlement, eliminations, tournament end. Problems are written to the simulator oracle (`audit-problem`).
- **Simulator window side:** position labels (BTN, SB, BB, UTG, UTG+1, MP, HJ, CO) at every seat, placed where they never overlap a region the Workbench reads (`src/sim-display.js`); `tools/test-table-035.cjs --format tournament-6max|tournament-8max`, `--autoplay`, `--stacks` with one value per seat of the format, `--check-setup`; the setup dialog (`START-POKER-SIMULATOR.cmd`) asks for the table format and autoplay and validates the setup before it closes. Without `--format` the table is the unchanged Milestone 4.0 eight-seat table.
- **Workbench:** Simulator controls step 1 "Table format" (six-max / eight-max) sets the seat count read and tracked on every table (`src/simulator-controls.js`, `simulator-controls-ui.js`); `tools/gameplay-acceptance-0362m3.cjs --format` runs the stability, sustained and campaign suites on six-max or eight-max tables and adds the audit check.
- **Repaired in development:** `setupFromOptions` refused every big blind other than 100 chips (the game-format denomination was not set to the big blind), which would have refused most setups chosen in the dialog; found by the new tests, fixed before packaging.
- **Tests:** `tests/sim-tournament-0370m2`, `sim-window-0370m2`, `workbench-6max-0370m2`, `release-0370m2`; runner `tools/m2-0370-tests.cjs`; launcher `RUN-0370-MILESTONE2-TESTS.cmd`; release builder `tools/make-release-0370m2.py`; Windows CI `windows-0370-m2.yml` (launcher, setup dialog through UI Automation, Workbench gameplay with real windows on six-max and eight-max, startup, full acceptance against Milestone 1).
- **Changed test expectations (justified in the validation report):** Milestone 1 asserted that only the eight-max tournament is simulator-implemented, that the controller's seat count is the literal 8, the panel text and the module order in `dashboard.html`, and the READ-ME-FIRST title; the Milestone 4.0 dealer test now renders its reference picture with the same position labels.
- Not in this milestone: cash-game play, sitting-out players, blind levels that rise during a tournament, ICM / payouts, a solver in the simulator, native EightMax 5.24. The Milestone 4.0 known issues are unchanged (not reproduced or repaired here).

# 0.37.0 Milestone 1 - dynamic game-format architecture, configurable player counts, engine-compatibility boundary

Baseline: EightMax Test Workbench 0.36.2 Milestone 4.0 (`EightMax-Test-Workbench-0.36.2-Milestone-4.0.zip`, SHA-256 `ab85ee92...2f0e`, branch `milestone-4.0-0362`). The application version string compiled into the unchanged Windows executables stays `0.36.2-dev`.

- **Game-format model** (`src/game-format.js`): formats `tournament-6max`, `tournament-8max`, `cash-6max`, `cash-8max`; schema version 1; seats (occupied / empty / sitting out / chips), dealer, blinds, ante (`none` or `per-player`), no-limit, moving button, chip denomination, chip-EV payoff, rake / straddle / payouts / rebuys / ICM as disabled structure (enabling any is refused as not implemented); starting pot computed from the players dealt in (8-max 2.3 BB, 6-max 2.1 BB); save / load with an integrity check; refusal of corrupted, unknown-version and invalid files; migration of 0.36.2 settings (eight-max tournament, missing seats as EMPTY seats).
- **Seats** (`src/seat-model.js`): capacity from the format; statuses empty / active / folded / all-in / sitting-out / eliminated; contradictions refused; hand-to-hand transitions (eliminated players never return, no new tournament players, moving button).
- **Positions** (`src/position-map.js`): six-max UTG HJ CO BTN SB BB, eight-max UTG UTG+1 MP HJ CO BTN SB BB, short-handed lists (existing Workbench convention), heads-up (button posts the SB, acts first preflop, last postflop), preflop / postflop and acting order; explicit mapping to EightMax 5.24 position names (they differ at 2, 4, 5 and 7 players) and to the 5.1 study numbering; differentially tested against `hand-ledger.js`.
- **Game state** (`src/game-state.js`): one versioned state for every format (seats, positions, stacks, contributions, pot, actor, legal actions, minimum raise, amount to call, completion, settled stacks), chip accounting, transition checks (stale revisions, invalid hand transitions), serialization; built from the existing rules engine without changing it.
- **Engine boundary** (`src/engine-adapter.js`): version-specific adapters, offline version / build identification, capability profiles (EightMax 5.24 described from its source, connection disabled; EightMax 5.1 legacy, unchanged), compatibility checks, mock adapter; native decision execution disabled and frozen.
- **Dashboard:** "Game format (0.37 preview)" panel (format, dealer, empty seats, positions, order, pot, status badges, engine check, save / load). It changes nothing in the simulator or the simulator controls.
- **Tests:** `tests/game-format-0370m1`, `positions-0370m1`, `game-state-0370m1`, `engine-separation-0370m1`, `release-0370m1`; launcher `RUN-0370-MILESTONE1-TESTS.cmd` and runner `tools/m1-0370-tests.cjs`; release builder `tools/make-release-0370m1.py`.
- Not in this milestone: six-max simulator play, cash-game play (rake, straddles, rebuys), ICM / payouts, native EightMax 5.24 connection. The Milestone 4.0 known issues are unchanged (not reproduced or repaired here).

# 0.36.2-dev - Milestone 4.0: multi-table input performance, recognition at display scaling, input reliability, performance tests

Operator PC (Windows 11 Home, i7-13700F, 3840 x 2160 at 125 %), Milestone 3.2: 142 passed / 0 failed / 1 warning / 5 skipped; eight tables: scheduling delay 4.40 s, action latency 5.43 s, 77 confirmed actions, 2 deadline misses. Everything below is optional per setting or per command: with the input pipeline "Milestone 3.2 compatibility" and the policy edf the Workbench sends exactly the Milestone 3.2 input sequence (the before/after comparisons ran both on the same Windows machines).

- **Profiling:** `src/action-timeline.js` - up to 21 monotonic stages per action (capture, recognition, validation, decision, queue, lease, revalidation, wager, movement, click, driver acknowledgement, settle, confirmation) and 23 intervals, aggregated per table and overall (mean / median / P90 / P95 / P99 / max); the driver reports its own phase times; `tools/resource-sampler-040.cjs` (CPU, memory, GPU 3D engine).
- **Input pipeline `optimized` (dashboard default):** the cursor lease holds only the work that needs the cursor - the 150 ms settle runs after the lease once the driver confirmed the clicked button processed the release; no second window check (the driver's own identity and client-rectangle check remains); the raise of a covered window polls instead of a fixed 30 ms wait; the double-click spacing applies per target process (globally after any click whose processing was not confirmed); revalidation inside the lease and confirmation polls read the status-strip region (every check unchanged; the 4 000 ms confirmation timeout unchanged); a reserved host slot for input-critical requests; every decision records how long before its reading the table had changed (`changeAgeMs`). Experimental option, off everywhere by default (`deadlineAnchor: 'change'`): the decision deadline counts from the request of the last capture that still showed the PREVIOUS status-strip revision, so a late first reading cannot move it past a clock that started with the turn. Measured on Windows CI run 45432528536 as the default of the optimized pipeline and withdrawn: on tables without a clock a refused decision was refused again on every reading of the unchanged table and tables stopped (four refusals in a row pause gameplay), and with an 8 s table clock its refusals paused tables as well; the decision deadline stays the Milestone 3.2 rule.
- **Scheduler:** policies edf (default, the Milestone 3.2 order), fifo, lst, edf-aging, fair-rr, nearest-guarded; bounded bypass (no starvation); fairness, utilisation, queue-depth and wait metrics; deadline check from the planned movement at the configured speed.
- **Input driver (rebuilt on Windows):** capture barrier (a WinForms button raises Click only if, when its window PROCESSES the release, the button is still under the cursor; the control that took the press holds the mouse capture until then, so the click reply - and with it the cursor lease - waits until that capture is released, at most 600 ms; a capture never seen keeps the settle inside the lease and the next click under the global spacing; `BM_GETSTATE` cannot show this for owner-drawn WinForms buttons); press guard (a press that reached another window because its target closed or was covered at that instant is released off that control - no click there - and reported `press-misdirected`; never repeated); phase timings; read-only queries answered during a movement.
- **Mouse speed:** presets Conservative 800 / Normal 1 200 / Fast 2 000 px/s and Custom 400-2 800 px/s; the current speed shown in plain language; presets change speed and acceleration only, only when picked; saved settings load unchanged (an unmatched speed shows as Custom).
- **Recognition at display scaling:** `src/coordinate-spaces.js` (physical / logical / client / capture / normalised); exact-width templates; **Verify Table Recognition** (dashboard, and before automation starts; `src/recognition-check.js`): a safety-critical failure keeps that table's input off; automated play refuses a scaled capture.
- **Tests and tools:** `RUN-M4-PERFORMANCE-TEST.cmd` (A recognition verification, B scheduler benchmark, C extended simulator test, D full acceptance, E package an earlier run; `READ-ME-MILESTONE4-TESTS.txt`); `tools/recognition-validation-040.cjs`, `motion-validation-040.cjs`, `capacity-model-040.cjs`, `make-m40-evidence.cjs`; one-hero-per-table workload in the test fixture (hero timeouts reported apart for hands the Workbench tracked and for hands it never saw from their opening, where it never acts by design); evidence of every unconfirmed input of a multi-table run (the click reply's press-guard, capture and drain fields, the table's own events and every other window's presses and actions around it); the fixture's oracle records a press and release on an enabled button that raised no click (`release-without-action`); tests `tests/scheduler-0362m40`, `input-driver-0362m40`, `paused-window-optimized-0362m40`, `recognition-check-0362m40`, `release-0362m40`, `fixture-dealer-0362m40`, `deadline-anchor-0362m40`.
- **Found by Windows CI and repaired:** a press could reach another table's window when the target window closed at that instant (Milestone 3.2 pipeline, run 45401450070; press guard); option D/E of the runner rewrote a COMPLETED run's report as a recovered one (run 45409782425; a finished run is no longer rewritten); a driver test assumed a fast machine (run 45395967209); a resource-sampler timer outlived the run (run 45395967209); a 4.0 edit of the test fixture's dealer had turned the revision step and the oracle record of the table clock's own action into a comment (found while analysing the one-hero runs; the Milestone 3.2 behaviour is restored and tested); in the one-hero test workload, once the hero seat was eliminated the fixture showed a seat the dealer plays itself WITH action controls drawn (its buttons disabled), so the Workbench - correctly following the screen - pressed a disabled control and the dealer's own move then arrived as an unexpected change (incorrect presses, ambiguous confirmations; runs 45401450070 and 45432528536): the fixture now never draws action controls for a seat it plays; the reference motion plan (`src/input-motion.js`) rounded a step that lands exactly on .5 up while the driver rounds it to the even pixel (.NET `Math.Round`), so the motion validation's commanded-path check failed on 1-5 of 12 moves per speed (run 45432528536) - the plan now rounds as the driver does (the driver is unchanged).
- EightMax 5.1 (`native/mwcli.exe`, build 7d08acc7eb4577ee) byte-identical; no strategy, GTO or decision-policy change; scripted practice decisions remain labelled non-GTO.

# 0.36.2-dev - Milestone 3.2: input confirmation reliability, paused-window monitoring, target-loss recovery, multi-table isolation

Operator PC (Windows 11 Home, 3840 x 2160 at 125 %, 2026-11-24), Milestone 3.1 full acceptance: 140 passed / 1 failed / 1 warning / 5 skipped. The failure, T5: `table 2 TARGET_LOST after its window closed ("ACTIVE"); the scheduler blocks only table 2 ([])`.

- **Root cause (established in the code, reproduced deterministically on the Milestone 3.1 tree with `tools/repro-paused-target-lost-0362m32.cjs`):** table 2's Call click was delivered but its table showed no change for the 4 000 ms confirmation window; the executor classified it rejected and paused the table's GAMEPLAY while its window lifecycle stayed ACTIVE. Every later `SimulatorTable._step()` returned "paused" before the periodic identity check (which also ran only in ACTIVE), and `run()` slept without any host request. When T5 closed the window, nothing ever probed it: the lifecycle stayed ACTIVE and `InputScheduler.invalidateTable()` was never called. The host request log from the operator PC confirms it: no identity probe and no `capture/close` for table 2 after its pause.
- **`WindowHealthMonitor` (`src/window-lifecycle.js`):** verifies the original registered identity (window-info: handle, process id, process start time, class) on its own timer in every non-terminal state - gameplay paused, SAFETY_PAUSED, STOPPED, REGISTERED, TEMPORARILY_UNAVAILABLE, RECOVERY_PENDING, ACTIVE (backstop) - about once a second while paused or recovering, every 5 s once a table is stopped or its tournament finished (nothing can resume those without the operator); reports only a confirmed loss (closed window, reused handle); never resumes gameplay, never authorises input; single-flight, shares evidence with the table's own probes, backs off on unknown answers, discards late answers after a loss, stops for good at TARGET_LOST.
- **Terminal path from any state:** `targetLost()` records the state it interrupted, stops the monitor, revokes capture and the driver authorisation, invalidates the scheduler registration (queued input rejected, running input cancelled), discards pending decisions. A capture failure is judged only by a probe that started after the failure was known (a probe answer taken just before a close no longer turns a loss into "temporarily unavailable").
- **Scheduler (`src/input-scheduler.js`):** explicit registrations (`registerTable`); invalidation revokes a registration for good and is idempotent; `unavailableTables` lists exactly the tables whose current registration is lost; a re-registered table is available again; a pause set by an older registration no longer blocks its replacement (latent: the replacement window of a safety-paused table could never act); per-table scheduling metrics.
- **Input confirmation:** one input status per attempt (confirmed / rejected before input / rejected without a state change / uncertain / timed out / cancelled); an action delivered but not applied is now a SAFETY_PAUSE (`input-rejected`, "Action not applied") instead of a gameplay pause behind an ACTIVE lifecycle; never retried automatically. Every input that was sent but not confirmed leaves an evidence record (table, registration, handle and identity fingerprint, action, control region, click point, display scaling, client rectangle, foreground state, driver result, scheduler lease, confirmation trace with status-strip revisions, frames before/after); no session key or desktop content outside the window.
- **T5 strengthened, T5P added (`tools/gameplay-acceptance-0362m3.cjs`):** numbered event-based assertions 1-9 with bounded waits and an event timeline; T5P reproduces the operator condition on real Windows (the fixture dealer ignores one click on purpose: `drop-next-action`); input-confirmation reported separately as a WARNING with evidence. Suite `t5 --repeat N`.
- **Standalone `RUN-M3.2-T5-TEST.cmd`** (runner mode `-Mode T5`): environment, integrity, components, the Milestone 3.2 regression tests, host + input driver, T5/T5P x3, cleanup (port 48713); results `Milestone3.2-T5-<date>-<time>-t5-test\milestone3-results.zip` and `T5-SUMMARY.txt`.
- **Tests:** `tests/paused-window-0362m32.test.cjs` (scenarios A-R of the brief and unit tests of the monitor and scheduler), `tests/release-0362m32.test.cjs`. Multi-table measurements in the stability report (scheduling delay, cursor travel, input operation, confirmation, action latency, deadline misses, rejected / uncertain actions, window-loss response).
- No executable rebuilt; EightMax 5.1 (`native/mwcli.exe`, build 7d08acc7eb4577ee) byte-identical.

# 0.36.2-dev - Milestone 3.1: Windows test-runner repair, startup diagnostics, crash recovery, reliable reports

Operator PC (Windows 11 Home, 2026-11-23), two Milestone 3 runs: 114 passed / 1 failed / 1 skipped regression tests, then the host-start phase showed nothing and no report was produced. Causes found and repaired:

- **Release-checksum test failed on the runner's own logs (reproduced byte for byte):** `tests/release-0362m3.test.cjs` (and `release-033`) walked the whole application folder and required every file to be listed in `SHA256SUMS.txt`, while `windows\Test-Milestone3-0362.ps1` wrote `test-results\Milestone3-<date>\` into that folder before the unit phase (run 1 failed on its own `mwcli-build-id.err.txt`, run 2 on run 1's `host-prebuilt host launch.err.txt`; CI passed only because it used `-OutDir` elsewhere). New `release-integrity-policy.json` defines the immutable payload; `tools/release-integrity.cjs` and `windows/M31-Integrity.ps1` verify every listed file's SHA-256, fail on missing or changed files and on any unlisted executable or script, never count runtime output (`test-results\`), and report other unlisted files by name.
- **No report after an interrupted run:** the Milestone 3 runner kept results in memory and wrote phase state, report and ZIP only after the last phase. `windows/Test-Milestone31.ps1` (+ `M31-Lib.ps1`) writes `run-status.json` (atomically), `console.log`, `errors.log`, `checks.jsonl`, `operations.jsonl` and `phases\*.json` continuously, finalises the report and ZIP after exceptions, time-outs and Ctrl+C, and packages a run whose process was killed (window closed, shutdown) on the next start or with option D - marked INTERRUPTED, nothing invented.
- **host-start stopped responding (reproduced on Windows):** `Start-Desktop.ps1` launched the host with a plain `Start-Process` (Windows shell). On files extracted from a downloaded ZIP (Mark of the Web) the shell opens "Open File - Security Warning" and waits - and because the runner started the script hidden, that dialog was invisible (`#32770`, visible 0, owned by the hidden PowerShell), so it could never be answered; the runner waited up to 900 s per case with no output. The same script on unmarked files finishes in about 2 s. Headless (test) launches now use CreateProcess with the host's stdout/stderr captured, every Start-Desktop step is traced, and the twelve host-start operations each have a time limit, progress output, and on a time-out the process tree, prompt windows (SmartScreen / security warning), port owner and Mark of the Web are recorded before only this session's processes are stopped (Windows job object).
- **New launchers:** `RUN-0362-MILESTONE3.1-TESTS.cmd` (A quick, B startup diagnostics, C full acceptance, D package an earlier run, L results folder) and `RUN-M3-HOST-DIAGNOSTIC-3.1.cmd` (standalone): CRLF/ASCII, checked application folder, 64-bit PowerShell even from a 32-bit console, PowerShell proven before the test, stderr captured, a diagnostic file and ZIP even when PowerShell or the runner cannot start, exit codes 0-6, File Explorer opens at the ZIP. Results default to `%LOCALAPPDATA%\EightMax-Test-Workbench\TestResults\`. `RUN-0362-MILESTONE3-TESTS.cmd` now starts option C.
- **Regression suite in a folder with a non-ASCII character (found by the Windows CI full acceptance):** `tests/release-consistency.test.cjs` copied the sources with `fs.cpSync`, which made the bundled Node.js 22 stop (exit 0xC0000409) when the application folder path contains a character such as an accented letter; the test now copies with plain directory reads. The runner names a test file that stops without reporting its tests together with its exit code.
- **Unchanged:** EightMax 5.1 (`native/mwcli.exe`, build 7d08acc7eb4577ee), every executable (no C# source changed), the simulator, gameplay, hand tracking and input-driver safety.

# 0.36.2-dev — Milestone 3: tournament hand tracking, simulator stability, test automation, Windows hardening

Root cause of the elimination stall (found in Milestone 2, pre-existing since 0.36.1): the bundled simulator shows an eliminated (zero-chip) tournament player with the folded marker from the first frame of every later hand; `HandStateEngine._track()` treated any folded seat in a hand's first frame as a missed hand start (`missed-hand-start`, then `untracked-hand` for the whole hand), the ledger charged every seat an ante and placed the blinds at fixed offsets from the button, and `_build()` expected the eight-handed 2.3 BB opening pot. Every hand after the first elimination was refused and the controlled table, which only advances when its player to act acts, waited forever.

- **`src/hand-ledger.js`:** explicit participation per seat (`inHand`, `outReason`: eliminated / sitting-out; `folded` means folded in this hand only); antes only from players dealt in (short stacks post what they have); moving button; blinds skip seats that are not dealt in; heads-up button posts the small blind; a short big blind does not lower the amount to call (simulator rule); `forcedBets()`; settlement checks that a seat not dealt in neither pays nor wins; serialization version 1 unchanged for full tables, version 2 with eliminated seats; old version-1 data still restores. Differentially tested against the simulator over 40 complete tournaments.
- **`src/hand-state.js`:** seat statuses active / folded / all-in / eliminated / sitting-out / unknown; opening reconstruction checks hand number, participation, button, blind positions, antes, stacks, opening pot, first actor and board, each with a specific reason; a seat shown folded WITH chips is still a missed action; a tournament seating model (eliminations, heads-up, settled stacks, previous button, completion) with tournament rules `auto` / `strict` / `off`; explicit untracked-hand status, reason, observed hand, expected recovery, last valid hand and recovery counter; a persistent contradiction becomes an explicit untracked hand; checkpoint version 2 (version 1 still restores). Also fixed (pre-existing since 0.35): a reading with NO controls shown while the viewer is to act (think-time hold, one seat acting on two streets) was refused, which made the Workbench's own action unconfirmable and paused the table.
- **`src/simulator-controls.js` / dashboard:** gameplay conditions (waiting for a valid hand, reconstruction failure, player eliminated, invalid chip accounting, strategy unavailable, capture unavailable, target lost, emergency stop, manual override, input confirmation failure, tournament finished, ...) shown separately and written to the diagnostics only on change; no decision until fresh readings agree after a recovery (`verifying`); a finished tournament ends `run()` normally (lifecycle STOPPED, cause `tournament-complete`, "Tournament finished. Automated gameplay has stopped normally."); strict tournament rules for the bundled fixture.
- **`windows/Start-Desktop.ps1`:** the fallback compile includes `desktop/InputBroker.cs` (it could never compile before); cache folder named after a fingerprint of format, options, references, runtime and every source; a cache manifest is checked before reuse; invalid caches are rebuilt; `-Headless` is kept on the fallback path; `-CacheRoot` / `-StatusFile` for tests.
- **Test runners:** cancellable timeouts and per-scenario resource scopes in `tools/lifecycle-acceptance-0362m2.cjs` (the Milestone 2 runner stayed alive up to 8 minutes after writing its report); same repair in the stress, benchmark and repro tools and in three tests; `tools/exit-audit-0362m3.cjs` measures report-to-exit time and exit codes. `tests/ui.test.cjs` no longer writes screenshots into the shipped tree.
- **Fixture:** optional action clock (`--action-timeout`, `--action-timeout-until-hand`), per-seat `--stacks`, `act` / `clock` test commands, full oracle summaries.
- **Tests and tools (new):** `tests/tournament-0362m3`, `recovery-0362m3`, `negative-0362m3`, `start-desktop-0362m3`, `simulator-ui-0362m3`, `release-0362m3`; `tools/gameplay-acceptance-0362m3.cjs` (acceptance T1–T6, multi-table stability 1/2/5/8, long campaign; real windows or `--fake`), `tools/repro-elimination-stall-0362m3.cjs`, `tools/build-check-0362m3.py`; `RUN-0362-MILESTONE3-TESTS.cmd`, `windows/Test-Milestone3-0362.ps1`, `.github/workflows/windows-0362-m3.yml`. The Milestone 3 Windows runner writes plain dictionaries only (the Milestone 2 runner crashed while writing its results on Windows PowerShell 5.1).
- **Found by the first real-Windows run of these tests (GitHub Actions run 45203097931) and fixed:**
  - *Card recognition at 800 px (pre-existing since 0.24, reproduced on the Milestone 2 code):* card templates were calibrated from the first board slot only; the other slots sit at other sub-pixel offsets, and at 800 px four cards drawn in the turn slot (5h, 6c, 8s, Td) read with confidence 0.883–0.892, under the 0.9 threshold. A table showing one of them on the turn could not be read for the rest of the hand, so the Workbench paused ("no reliable reading", or "hand changed with no record of the action" when the result screen could not be read). `src/sim-display.js` now calibrates from every board and hero slot (each card drawn once per width): every card in every slot at every calibrated width reads at 1.0, uncalibrated widths improve (cards under 0.9: 66 → 13 of 1,820), reading is faster (22 vs 34 ms per frame).
  - *Unreadable frames escalated (introduced in Milestone 3):* 25 consecutive low-confidence readings turned the hand untracked ("persistent contradiction"). Unreadable frames (`UNREADABLE_CODES`: low confidence, missing or impossible fields) are still refused and still block input, but no longer end the tracking of a hand that resumes as soon as the screen reads reliably.
  - *Readings refused while confirming an action were silent:* they are now recorded in the diagnostics (coalesced) and counted as refused readings.
  - *Input driver (pre-existing since 0.35):* after an operation of its own that stopped part-way (window closed or moved, cancelled), `EightMaxInput.exe` did not update the cursor position it remembers, so the NEXT operation — for any table — failed as "the cursor was moved by someone else" (two-table stability run). The remembered position now follows the driver's own last point when the cursor is still exactly there (a person's movement is still detected; never after a manual override or an emergency stop). `desktop/input/Driver.cs` changed, so **`EightMaxInput.exe` was rebuilt on Windows** (GitHub Actions run 45216843075, `windows\Build-Executables.ps1 -SkipWgc`, .NET Framework 4.x compiler; record in `evidence/build-evidence.json` and `evidence/0.36.2-m3/driver-build/`). Every other executable is the unchanged Milestone 1 binary.
  - *Strategy library on Windows (pre-existing):* a lock file another worker thread had just removed can be "delete pending"; creating it failed with EPERM instead of EEXIST (intermittent regression-test failure on the runner). EPERM / EACCES / EBUSY now mean "lock busy" on Windows and are retried within the same time limit; releasing the lock retries the same way.
  - *Test fixture:* a hand in which nobody has to act (everyone all-in from the forced bets) kept the previous hand's view — possibly an eliminated seat holding no cards — so the final screen of a tournament could not be read; the table now always shows a seat dealt in to the hand. A window that had already exited crashed the fixture at shutdown (asynchronous EPIPE, exit code 1). A reopened table (each new tournament of the campaign and stability runs) dealt with the same seed as the table it replaced, so every replacement tournament replayed the first one hand for hand; each generation now deals its own hands.
  - *Windows runner and tools:* check names with a colon were used as file names (NTFS alternate data stream: the two invalid-cache start cases failed); the cleanup audit sampled a closing child-process handle as a leak; a failed scenario now leaves a diagnostics dump (`diag-*.json`: tracking status, lifecycle, last recorder events); the Linux `--fake` self-checks now use the Windows fixture's table size (800 px) and dealer seeds, so they deal the hands the Windows run deals (with 960 px they had missed the card defect).
- **Unchanged:** EightMax 5.1 (`native/mwcli.exe`, build 7d08acc7eb4577ee), every Windows executable except `EightMaxInput.exe` (byte-identical to Milestone 1), solver mathematics and interfaces, strategy coverage, mouse-movement algorithms, Milestone 2 lifecycle safety.

# 0.36.2-dev — Milestone 2: simulator window lifecycle, safe recovery, bounded diagnostics

Root cause of the operator's repeated `target-lost` report (592 of 592 table frames rejected, 801 capture events, 0 actions): `SimulatorTable.look()` turned every capture failure into "no reading yet" and `run()` (started by the dashboard with `run(Infinity)`, `stopOnPause:false`) retried every `idlePollMs` (120 ms) forever, without asking whether the window still existed; the dashboard also started automation for a registration whose window was already gone, and every failed frame was logged individually.

- **`src/window-lifecycle.js` (new):** explicit per-window state machine REGISTERED / ACTIVE / TEMPORARILY_UNAVAILABLE / RECOVERY_PENDING / TARGET_LOST / STOPPED / SAFETY_PAUSED with a documented transition table, generation tokens (late async results are dropped), operator-only exits from STOPPED and SAFETY_PAUSED, absorbing TARGET_LOST; capture-failure classification; driver identity probe (handle, process id, process start time, class, executable, SHA-256); bounded exponential backoff (250 ms … 4 s, attempt and time budget); replacement-candidate search.
- **`src/simulator-controls.js`:** every capture failure is confirmed with the input driver; confirmed loss revokes capture locally, cancels the table's queued and running input through the scheduler, revokes the driver authorisation, ends `run()`; temporary failures back off and return to ACTIVE only through RECOVERY_PENDING after identity verification and fresh readings; every decision carries a lifecycle token checked in the lease, by a guard immediately before the click, and by the driver identity check; an action that may have been delivered before a loss is recorded `uncertain` with `reviewRequired`, never re-sent; periodic identity check of healthy tables; strategy-unavailable is its own diagnostic family.
- **`src/input-scheduler.js`:** `invalidateTable(table, reason, registrationId)` / `reinstateTable`; registration-scoped refusal (`target-lost`); re-check after revalidation.
- **`src/execution-adapters.js`:** lease and lifecycle guard checked before typing and before clicking; new clean refusal codes; `DiagnosticsRecorder` coalesces identical consecutive failures (first event + one `repeat-summary`), keeps exact `counts` and `failureTotals`, `flush()`, `success()`; export fields are additive.
- **`src/windows-input-driver.js`:** identity re-check from `window-info` and lifecycle guard right before every click / wager; driver cancellations reported "before button-down" map to `cancelled-before-input`.
- **Dashboard (`src/simulator-controls-ui.js`, `dashboard.html`, `START.html`):** lifecycle column with plain-language messages, last successful capture, failure reason, whether the original window exists, automation state, cancelled queued action, recovery availability, re-registration requirement; Refresh registered windows, Review replacement window, Re-register (three confirmations + dialog, fresh authorisation, SHA-256, profile binding, calibration check, dry run when geometry or scaling changed), Remove lost registration, Enable automation for this table, Export diagnostic report (registrations, retired registrations, lifecycle events, failure summary). Start checks every registration first and never captures a lost one. Emergency stop puts every registration into SAFETY_PAUSED and replacement registration is refused while it is latched.
- **Tests:** `tests/lifecycle-0362m2.test.cjs` (Tests A–J + state machine), `tests/simulator-ui-0362m2.test.cjs` (dashboard recovery in Chromium), `tests/lifecycle-host-fixture.cjs`; fake hosts now report the identity fields the real driver reports; `tests/windows-025.test.cjs` component versions corrected (host 0.36.2).
- **Windows:** `RUN-0362-MILESTONE2-TESTS.cmd`, `windows/Test-Milestone2-0362.ps1`, `tools/lifecycle-acceptance-0362m2.cjs` (real windows, scenarios A–K), `READ-ME-MILESTONE2-TESTS.txt`; `tools/test-table-035.cjs` gains `reopen` and `--keep-alive`.
- **Unchanged:** every Windows executable (byte-identical to Milestone 1), EightMax 5.1 (`native/mwcli.exe`, build 7d08acc7eb4577ee), solver mathematics, strategy coverage, native interfaces, mouse-movement algorithms.

# 0.36.2-dev — Milestone 1: Windows compilation and executable verification

Rebuilds EightMaxWorkbench.exe, EightMaxInput.exe and EightMaxTestTable.exe from the unchanged 0.36.1 application sources on Windows (assembly/file version 0.36.2.0, application version 0.36.2-dev). EightMaxCapture.exe is recompiled from its unchanged 0.35.0 source by the same build script; the EightMaxWgc.exe helper, the EightMax 5.1 engine (build 7d08acc7eb4577ee) and the Node runtime are carried over byte-for-byte. One Windows startup defect found by the Milestone 1 tests is repaired in DesktopHost.cs: the host's listening socket (and each accepted connection) is now non-inheritable, because the dashboard browser the window host opens inherited it and kept port 48713 bound after the host exited, so the next host start failed with "port already in use". No solver, strategy, simulator or mouse-movement changes. Adds a focused Windows verification script (windows/Test-Milestone1-0362.ps1). See REPORT-0.36.2-Milestone-1.md for the exact results.

# 0.36.1-dev — Integration candidate, acceptance incomplete

Signed and bounded mouse curves, seeded direction and magnitude, input diagnostics and cancellation repairs, strict postflop library routing, persistent tournament stacks, elimination, and a guided dashboard setup flow.

Windows source changes require new binaries. The carried-over binaries are identified separately in COMPONENT-VERSIONS.json; historical Windows results are not validation of this release. See REPORT-0.36.1.md for exact checks and remaining work.

# 0.35.0 — Simulator Controls

Real Windows mouse and keyboard automation for the operator's OWN simulator (or the bundled test table), from Workbench 0.33.0.
EightMax 5.1 unchanged (build 7d08acc7eb4577ee, `native/mwcli.exe` identical). **Not 1.0.** Not related to the 0.34 EightMax 5.4
integration branch. Guide: docs/SIMULATOR-CONTROLS.md. Final report: docs/0.35-validation-report.md.

- **EightMaxInput.exe** (`desktop/input/*.cs`): SendInput mouse and keyboard; minimum-jerk cursor movement at ~60 updates/s bounded by
  speed, acceleration and a minimum time (never sped up for a deadline); window identity (handle, pid, process start time, class),
  client-rectangle guard, hit test before every press, double-click guard; exact wager entry (click field, verify focus, clear,
  type key by key, read back with WM_GETTEXT / UI Automation); cancel, emergency-stop hotkey (RegisterHotKey, default
  Ctrl+Alt+F12), manual override via Raw Input (no hooks), manual mode; executable-hash-bound authorisation (max 8 h); bounded
  queue; parent watchdog; always releases buttons/keys. Self-test: `--selftest`. Virtual desktop backend for automated tests.
- **Desktop host input broker** (`desktop/InputBroker.cs`, `/api/input/*`): the host owns the one driver process (job object),
  forwards whitelisted commands, never restarts a crashed driver silently.
- **Screen-to-action controller** (`src/simulator-controls.js`): capture → recognise → state → decision → executor → scheduler lease →
  in-lease revalidation by fresh capture → input → capture → confirmAction (confirmed / rejected / ambiguous / timed-out / cancelled).
- **Centralised input scheduler** (`src/input-scheduler.js`): one cursor owner, earliest deadline first, refuses rather than rushes.
- **Calibration** (`src/simulator-profiles.js`, dashboard wizard): drag regions on a screenshot or take UI Automation suggestions;
  preview with click points, DPI and confidence; dry run; profiles in the existing checksummed platform-profile format, bound to the
  simulator's executable; raise-to / raise-by conventions, chip unit, optional All-in.
- **Controlled Windows test table** (`desktop/testtable`, `src/fixture-dealer.js`, `tools/test-table-035.cjs`): real buttons and wager
  field, resizable, status strip, independent oracle used only for grading.
- **Dashboard**: "Simulator controls" panel (connect, calibrate, preview, test click, test bet entry, start/pause/stop, emergency stop,
  manual mode, settings, diagnostics export).
- **Tools/launchers**: RUN-INPUT-SELFTEST, RUN-INPUT-ACCEPTANCE, RUN-SIMULATOR-BENCHMARK, START-TEST-TABLES, RUN-035-ACCEPTANCE;
  COLLECT-TEST-RESULTS also collects Acceptance-0.35.
- **Fixed** (found while building/testing 0.35): UI adapter could send a slow click twice on an executor retry; visible input is no
  longer retried; scheduler race allowed overlapping input; a clean pre-input refusal consumed the state slot; two single clicks on
  one spot became a Windows double-click (found on Windows); state reconstruction rejected every frame in which another player is to
  act with the controls off (normal client behaviour), delaying confirmation and making hand-ending actions ambiguous.
- Version 0.35.0 in launchers, scripts and C# sources; every executable rebuilt on Windows.

# 0.33.0

Compact preflop research, exact restricted flop solving, independent multiway evaluation, Windows-built executables. **Not 1.0.**
EightMax 5.1 engine unchanged (build 7d08acc7eb4577ee; the compact modes are game definitions). Final report:
docs/0.33-validation-report.md. Design: docs/PREFLOP-MODES.md, docs/FLOP-SOLVER.md, docs/MULTIWAY-VALIDATION.md.

- **Preflop solver modes** (`src/preflop-compact.js`, `tools/preflop-modes-033.cjs`, RUN-PREFLOP-MODES.cmd): A full linked (0.32,
  unchanged identity), B check-down continuation, B169 check-down with 169 hand-class keys (lossless for that game), C one flop betting
  round; Mode D comparison (memory, speed, checkpoints, rows per street, coverage per position, first-in deviation gains, seed noise vs
  model difference). All approximate modes are labelled approximate. B169: 904 MiB at 2M updates (A: 2,864 MiB) and 8M updates in
  1,415 MiB.
- **State anatomy** (`tools/state-anatomy-033.cjs`): rows, bytes and contexts per street; found 99.98 % of postflop rows alone in their
  (state, board) context.
- **Reach-weighted preflop coverage for both layouts** (`tools/preflop-reach-coverage-033.cjs`).
- **Class-keyed shared preflop snapshot** (format version 2, `buildClassSnapshot`): compact studies drive simulations through the same
  shared-memory path, labelled approximate (`tools/solver-factory.cjs`, `--preflopSnapshotFile` in tools/benchmark-032.cjs).
- **Check-down calibration** (`tools/checkdown-calibration-033.cjs`): exact flop equilibria vs check-down values (mean error 12.3 % of
  the pot; out-of-position realisation 68 %, in-position 120 %).
- **Restricted heads-up flop CFR+** (`src/flop-solver.js`, worker `src/flop-solver-worker.js`, `tools/flop-solver-benchmark-033.cjs`,
  RUN-FLOP-SOLVER-CHECK.cmd): flat per-street tables, exact chance enumeration and card removal, all-in runout equity, deterministic
  turn-card partitioning over worker threads, checksummed checkpoints (bit-identical resume), cancellation, memory limits; complete
  linked continuations (0 unvisited rows); evaluated by the independent `src/fast-multistreet.js` and cross-checked by
  `src/independent-eval.js` (agreement 1e-15).
- **Independent N-player evaluator** (`src/independent-eval.js`, `tools/multiway-validation-033.cjs`, RUN-MULTIWAY-VALIDATION.cmd): own
  rules, side pots, evaluator, state reader and best response; analytic references (Kuhn 2/3-player, passive hold'em), equals the
  engine's exact best response at every training length (60.75 / 27.66 / 13.73 / 7.52 % NashConv). Multiway linked records now get an
  exact independent NashConv when they carry their rules (0.33 exports store them).
- **Windows**: executables built and smoke-tested on a GitHub-hosted Windows runner (`windows/Build-Executables.ps1`, workbench-ci/);
  evidence-generated component statuses; the validation stage runs the release ZIP on Windows (see windows-ci/README.md).
- **Dashboard**: "Solver research 0.33" panel (preflop modes, positions, gains, distances, calibration, flop solver, multiway, coverage,
  performance) with launch buttons; host allow-list extended; RUN-033-ACCEPTANCE.cmd for the target PC.
- **Fixes**: native state verification accepted only the exact-row layout (class-keyed states are now CRC-verified); PowerShell
  argument construction in the Windows build script.
- **Tests**: tests/preflop-033, flop-033, multiway-033, release-033 (new); 0.31/0.32 tests changed only where they assert the current
  version or the Windows-execution status (now evidence-based).

# 0.32.0

Preflop research, linked flop-to-river studies, exact turn solving, shared preflop memory. **Not 1.0.** EightMax 5.1 engine
unchanged (build 7d08acc7eb4577ee). Final report: docs/0.32-validation-report.md. Design: docs/PREFLOP-RESEARCH.md,
docs/LINKED-STUDIES.md, docs/TURN-SOLVER.md, docs/SHARED-PREFLOP-MEMORY.md, docs/ABSTRACTION.md (0.32 section).

- **Preflop research** (`src/preflop-research.js`, `tools/preflop-research-032.cjs`, RUN-PREFLOP-RESEARCH.cmd): exact information-set
  counts per preflop state, sampled reach and reach-weighted coverage per position, missing branches, the 0.31 range-support
  measurement (reproduced: 5.03 % / 53.66 %), per-position first-in deviation gains with 95 % intervals (lower-bound estimates via the
  native engine), seed stability, training modes Fast / Standard / High-Accuracy (targets met only by measurement), continuation from a
  shorter study (bit-identical to an uninterrupted run), research sampler variants. Full eight-handed exploitability is reported as
  unavailable, never as zero.
- **Linked multi-street records** (`src/linked-study.js`, `.emlk`): every later-street strategy of a trained study, lossless, lazily
  inflated per board, checksummed, bound to its street record by a bit-for-bit continuity check. `StrategyLibrary.putLinked/getLinked`.
  0.31 records keep working (unverified without a linked record).
- **Exact multi-street evaluation and CFR+** (`src/fast-multistreet.js`): heads-up flop/turn/river games with every card enumerated,
  equal to an independent brute-force enumeration to 1e-9. Flop/turn records with a linked record are evaluated exactly; incomplete
  continuations are never validated.
- **On-demand heads-up turn solver** (opt-in, bounded, labelled `solved-on-demand`); quality-targeted turn training stores validated
  turn records with complete river continuations.
- **Shared preflop memory** (`src/preflop-snapshot.js`): one SharedArrayBuffer snapshot read by every worker. Ten tables, identical
  workload: peak RSS 4,463 MB -> 938 MB with identical decisions.
- **Validated approximations at run time** (`src/approximate-lookup.js`): chip-scale and pot-bucket-10pct, off by default, labelled,
  legality re-checked, re-validated on independent examples (p95 0.052 % / 0.73 % of the pot).
- **Benchmarks:** `tools/benchmark-032.cjs` (shared preflop, deep stacks 15-100 bb, per-street accounting, workloads F/G),
  `tools/coverage-032.cjs`, `tools/turn-solver-benchmark-032.cjs`, `tools/abstraction-validation-032.cjs`, `tools/memory-check-032.cjs`.
- **Dashboard:** Research panel (preflop analysis, multi-street studies, coverage, turn solver, memory) with host route
  `/api/research/summary` and four new launchers; RUN-032-ACCEPTANCE.cmd for the target PC.
- **Defect fixed (present since 0.30):** worker threads opening a NEW strategy library at the same time could fail with ENOENT
  (`LIBRARY.json` was written outside the write lock while another thread's recovery removed temp files): 28 of 240 concurrent opens
  failed with 0.31 code, 0 with 0.32 (regression test in tests/release-032).
- **Windows:** host, capture tool and WGC helper rebuilt as 0.32.0 (cross-compiled; NOT run on Windows). Windows CI prepared for 0.32 but
  not run: this session could not push to the repository.

# 0.31.0

Strategy-quality, opponent-range and retrieval release. **Not 1.0.** EightMax 5.1 engine unchanged (build 7d08acc7eb4577ee).
Final report: docs/0.31-validation-report.md. Design: docs/STRATEGY-QUALITY.md, docs/OPPONENT-RANGES.md, docs/ABSTRACTION.md.

- **Quality gates** (`src/strategy-quality.js`): five classifications (validated / estimated / restricted-evaluation / unverified /
  failed-quality-check), policies `strict` / `research` (default) / `exploratory` / `off`, heads-up exploitability and multiway
  NashConv thresholds kept separate, quality ledger bound to each record's exact bytes, decision-time gate (`code: 'quality-gate'`),
  every decision reports its quality status. Nothing is promoted automatically.
- **Exact evaluation, 100x faster** (`src/fast-river.js`): vectorised heads-up river best response and full-width CFR+, equal to the
  independent 0.30 evaluator to 4e-11 bb.
- **Quality-targeted training** (`src/adaptive-training.js`): train, measure the stored bytes, continue in checkpointed doubling blocks
  until the target, a limit or a stall. Heads-up rivers use the exact full-width CFR+. Measured: the 0.30 default (20,000 updates)
  failed the research target on every tested river (any-two-cards 1.72 bb = 28.7 % of the pot); the 0.31 trainers validated them
  (0.48 % of the pot in 0.44 s). Continue Training refines stored studies. Trainer-variant study: the 0.30 MCCFR variant is the best
  of EightMax's four, so it is unchanged.
- **Opponent ranges** (`src/range-engine.js`, `src/range-model.js`): 1,326-combo weighted ranges, exact Bayesian action
  conditioning on the stored preflop strategy, flop -> turn -> river continuity using the stored street strategies, card removal,
  multiway, provenance on every range, unsupported combos reported (never invented), labelled fallback. Default preflop study for
  derived ranges: 2,000,000 updates (range support 5.0 % -> 53.7 % of flops vs 500,000).
- **Abstraction validation** (`src/strategy-abstraction.js`): seven mappings defined and measured by exact EV loss; chip scale and
  10 % pot bucketing accepted, stack/SPR bucketing and river-blank substitution rejected. None enabled for decisions.
- **Coverage**: in-sample vs out-of-sample report (`tools/coverage-031.cjs`), exact / abstracted / solved-on-demand / unavailable
  kept apart; optional exact on-demand solving of heads-up rivers in the decision path.
- **Shared strategy service v2**: dedicated thread, synchronous replies (Atomics.wait + receiveMessageOnPort), lock-free shared
  directory for misses; 0.30 host kept for comparison.
- **Precompute**: quality-targeted jobs, refinement jobs, quality stored per job.
- **Fixed**: study adapter refused per-combination postflop ranges longer than 2,000 characters (found by the 0.31 benchmark);
  adaptive resume did not load a checkpoint that already covered the first block (found by a test);
  `PrecomputeQueue.drain()` never resolved when the queue was paused with jobs left (0.30 defect: `--minutes=N` budgets and
  Ctrl+C could end the process silently without the final status) - found by the 0.31 coverage run.
- **Windows**: host 0.31.0 with `GET /api/library/quality`, `GET /api/ranges/latest` and six new launch tools; capture tool and WGC
  helper rebuilt as 0.31.0 (no Windows execution yet: see COMPONENT-VERSIONS.json); new launchers VALIDATE-STRATEGIES,
  CONTINUE-TRAINING, PRECOMPUTE-COMMON-HANDS, VIEW-OPPONENT-RANGES, RUN-SELF-TEST, RUN-LONG-ACCEPTANCE; long-duration acceptance
  script `windows/Test-LongDuration.ps1`; collector includes it.
- **Dashboard**: Strategy quality and Opponent ranges panels (with an offline range calculator), Strategy research buttons,
  library panel shows quality and range-model counts.

# 0.30.0

Precomputed strategy library and measurement release. **Not 1.0.** EightMax 5.1 engine unchanged (build 7d08acc7eb4577ee).
Final report: docs/0.30-validation-report.md. Design: docs/STRATEGY-LIBRARY.md.

- **Strategy library**: exact-identity (SHA-256) persistent store of trained postflop street studies, compact bit-exact snapshots,
  checksums, transactional writes, crash recovery, quarantine, LRU cache with byte budget, import/export bundles, shared-memory
  cache across table threads, suit isomorphism (exact) as the only transformation.
- **Decision path**: lookup first. Decision Mode never trains; a miss is `unavailable`/`library-miss` with the missing configuration,
  logged for training. Deadline and Study modes are explicit options. 10-table worst-table P95 on the 0.29 workload: 1,557 ms (0.29,
  re-run) → 221 ms (library on disk) / 244 ms (pre-loaded).
- **Precomputation**: persistent priority queue from simulation miss frequencies or a full flop catalogue, checkpointed resumable
  native training, cancellation, memory and workload throttling, worker threads.
- **Mathematical validation**: independent evaluator, exact best response / exploitability / NashConv, independent CFR+ reference,
  convergence curves over 5 seeds, sampled-CI coverage check, exact evaluation of stored library records (heads-up rivers: up to
  20 % of the pot exploitable with the default settings).
- **Fixed**: native training result lost under concurrency (`exit` vs `close`); multi-MB queue rewrites per job.
- **Changed model**: library range model any-two-cards (0.29 added the hero's hand, making studies unusable twice); compact action
  trees for 4–6 player pots; 20,000 updates per postflop study.
- **Windows**: host gains `GET /api/library/status` and six library launch tools; all three C#/.NET executables rebuilt (0.30.0);
  `desktop/COMPONENT-VERSIONS.json` generated from build and CI evidence (0.29's "never executed on Windows" flags were out of date).
- **Dashboard**: Strategy library panel; decision lines show strategy source, cache hit/miss, lookup latency and accuracy status.

# 0.29.0

Consolidated release: a deliberate three-way merge of 0.27.0 and 0.28.0 (common ancestor 0.26.0; docs/CONSOLIDATION-0.29.md),
plus fixes found by running the release on **real Windows** (GitHub-hosted Windows Server 2025 runners; docs/WINDOWS-CI.md).
**Not 1.0.** It has still not run on the target PC (Windows 11 Home, 3840×2160 @ 150 %, RTX 4060 Ti).
EightMax 5.1 engine unchanged (build 7d08acc7eb4577ee); 5.3 still evaluated, not adopted (docs/ENGINE-5.3-EVALUATION.md).

- **Consolidation**: 0.27's 2–8 seat image reading, layouts, multi-seat tests, solver-in-the-loop benchmark D, multi-seed 240-hand
  reports, PNG writer and runtime docs restored on top of 0.28's Windows repairs. 33 conflicts resolved and logged; every file either
  side added is kept or listed as replaced (`docs/CONSOLIDATION-INVENTORY-0.29.json`, `tests/consolidation-029.test.cjs`).
- **HTTP 400 root cause (target PC, 0.26)**: the host was compiled with Mono against Mono's class library; `text.Split(' ')` bound to
  `String.Split(char, StringSplitOptions)`, which .NET Framework lacks, so every request threw `MissingMethodException` → HTTP 400
  (health and shutdown alike). Seen on a Windows runner; 0.26, 0.27 and 0.28 binaries all contain it. All executables are now compiled
  against the .NET Framework 4.8 reference assemblies; IL guard `tests/netfx-029.test.cjs`.
- **Windows Server 2025 runner, candidate ci9: RUN-RELEASE-ACCEPTANCE passed, 81/81 checks** (see docs/0.29-validation-report.md for the exact
  checks): capture self-test 8/8, WGC self-test 13/13, desktop API, native solver jobs / cancel / resume / history / batches,
  graceful shutdown, no orphans, install / uninstall (rollback only as its single-release refusal), Node suite on Windows.
- **Further Windows-only defects found and fixed**: hidden test window (first ShowWindow), installer `$uninstall`/`[switch]$Uninstall`
  clash, `-isnot [pscustomobject]` in the native runner, `[IO.File]::Replace(...,$null)`, `@(List)` "Argument types do not match",
  timeout killing only the top process, Python line endings in `build.py` (docs/WINDOWS-CI.md; lint tests `tests/powershell-029.test.cjs`).
- **Desktop protocol**: RFC 7230 absolute-form targets accepted for the host's own loopback authority only (local proxies); request
  corpus of Windows PowerShell / proxy / security-product formats replayed against the 0.26 and 0.29 hosts; first-request diagnosis in
  `Test-Desktop.ps1` (raw socket vs system proxy vs no proxy).
- **Continuous capture**: the host keeps ONE persistent Windows Graphics Capture session per window (helper `--session --emit-png`)
  instead of a new session per frame; newest frame, duplicate marking, close / target-loss / shutdown clean-up; window-move and
  DPI-change handling in the capture session. 0.27's manual-only rule for WGC kept.
- **Seat states**: vacant / sitting-out / in-hand per position, departed via `SeatTracker`, inconsistent pictures rejected; the
  8-handed strategy restriction kept (docs/SEAT-COUNTS.md).
- **Solver in the loop**: 0.27's ten-table P95 (~1.6 s) investigated: it is the cost of training fresh postflop studies in the decision
  path, not contention (a cross-worker solve cap did not lower it) and not duplication across workers; concurrent requests for a study
  that is still training now share it. Decisions also carry actor and legal actions.
- **Fixed 0.27 regression**: `variableStacks(rng, seats)` was called with the hand number as seat count (variable-stack runs stopped).
- **Node.js v22.23.5** (from 0.27, re-verified) chosen over 0.28's v22.23.4; `RUN-TOOL.cmd` + `RUN-NODE-TOOL.cmd`.
- **Collector**: skips files shipped with the release; CI-verified.

# 0.28.0

Windows repair release driven by real results from the target PC (EightMax-Windows-Test-Results-20261118-084905.zip, produced with
0.26.0). **Not 1.0. Nothing in 0.28.0 has been executed on Windows** — every Windows component was built on Linux and every repair is
confirmed only by Linux evidence (Mono runtime, PowerShell 7, .NET 8 cross-compilation) until RUN-RELEASE-ACCEPTANCE.cmd passes on
the target PC. **Baseline note:** the archive supplied as the starting point was 0.26.0, not 0.27.0 (see docs/0.28-baseline-verification.md).
The bundled EightMax 5.1 engine files and `native/mwcli.exe` are unchanged (build 7d08acc7eb4577ee).

- **Capture self-test crash fixed** (`desktop/capture/EightMaxCapture.cs`): after closing its test form the 0.26 tool read
  `Form.Handle` of the disposed form → `ObjectDisposedException`; the run died right after "minimised window correctly reported".
  The handle is now captured once while the window is alive; every stage (create, capture, verify, resize, capture, verify,
  minimise, restore, close → target-lost) is recorded with its name in `selftest-result.json`; exit codes 0/1/4, never a crash.
- **Capture harness fixed** (`windows/Test-Capture.ps1`): native stderr was piped through PowerShell with `ErrorActionPreference=Stop`,
  so the first stderr line aborted the script and the report said `acceptance-run` with an **empty** detail. Tools now run with output
  redirected to files and a timeout; each stage is its own check; no failure has an empty message.
- **Desktop HTTP 400 fixed at a confirmed cause** (`desktop/DesktopHost.cs`): Windows PowerShell 5.1 POSTs carry
  `Expect: 100-continue`, which 0.26 refused as "Invalid local request framing/host" — no job could be submitted from PowerShell.
  The host now answers `100 Continue`. The first GET also failed with 400 on the target PC; that part could NOT be reproduced, so every
  refusal now returns a structured code, method, route, step and request id, framing refusals list header names, a host-side
  request log is kept (`Logs\desktop-requests.log`, no tokens), and the acceptance test records each request and runs raw-socket probes.
- **Graceful shutdown repaired**: shutdown refuses new work, stops native job objects, closes the listener, flushes logs and ends the
  message loop through an invoker control (WM_QUIT kept as fallback), with a logged 10 s watchdog. Connections are served concurrently
  (an idle connection no longer stalls shutdown). The test harness always attempts an authenticated shutdown, waits 20 s, and records
  forced termination only as a last resort; owned `mwcli.exe` processes are checked.
- **Windows Graphics Capture helper compiled for the first time** (`desktop/bin/EightMaxWgc.exe`, .NET 8 self-contained): 0.26 source had
  two compile errors (fixed). New persistent session mode with frame sequence numbers, timestamps, configurable frequency, bounded
  queue, resize detection (frame-pool recreate), stall/timeout detection, clean stop; own-window self-test with 13 stages. The host
  advertises and runs it only when selected and never substitutes another backend. **Not run on Windows.**
- **Diagnostics**: shared structured reporting (`windows/Common.ps1`): name, stage, start/end time, pass/fail/skip, error class
  (application, harness, missing dependency/executable, timeout, unsupported environment, configuration), error code, message, files,
  executable and app versions; every run in its own folder.
- **One-click results collection**: `COLLECT-TEST-RESULTS.cmd` (`windows/Collect-TestResults.ps1`) — finds EightMax reports, redacts
  tokens/secrets/user and computer names, never modifies originals, writes `collect-summary.json` + `README-RESULTS.txt`, saves one
  ZIP (portable forward-slash paths) on the Desktop. `RUN-RELEASE-ACCEPTANCE.cmd` now ends by creating it, and maps results onto the
  12 critical acceptance criteria (`critical-acceptance.json`).
- **Dashboard**: *Test results & checks* panel — last test date/status, passed/failed/skipped, plain-language failure explanations with
  technical detail, report location, and buttons for simulation/study control, capture/WGC/Windows/hardware checks, results collection,
  results folder and diagnostics export. Desktop client errors keep the host's error code.
- **Ten-table scheduling**: memory pressure now includes system free memory (other programs), not only this process; new
  `nativeConcurrency()` planner (on the target PC's 5.17 GiB free: two 1 GiB native jobs, a 4 GiB job refused as insufficient memory).
  Fixed a race (also in 0.26): a table paused for memory while waiting for the solver ran its scripted fallback on the paused table
  and the error was counted as a worker crash; it now defers.
- **Bundled Node.js** v22.23.4 win-x64 (`runtime/node/node.exe`, checksum-verified official binary) + `RUN-NODE-TOOL.cmd`. FFmpeg is still
  not bundled (size/licence; user-supplied path unchanged).
- **Versions**: every Windows executable carries a 0.28.0 version resource; `desktop/COMPONENT-VERSIONS.json` lists hashes, compilers
  and `executedOnWindows:false`.
- Tests: see docs/0.28-test-results.txt and docs/0.28-validation-report.md. Updated pre-existing assertions are listed there.
# 0.27.0

Windows-capture, seat-count and runtime release. **Not 1.0. Still nothing has run on Windows.** Built on the attached 0.26.0 (see docs/0.27-baseline-verification.md: the upload was already 0.26.0).
The bundled EightMax 5.1 engine files are unchanged (build 7d08acc7eb4577ee); the supplied 5.3 engine was evaluated, not adopted (docs/ENGINE-5.3-EVALUATION.md).

- **Windows Graphics Capture compiled and shipped** (`desktop/wgc`, `desktop/bin/EightMaxWgc.exe`, docs/WINDOWS-GRAPHICS-CAPTURE.md): first compile with the .NET 8 SDK (cross-targeting) found and fixed real errors in the 0.26 source; `System.Drawing` replaced by an own PNG writer whose output is verified bit-exact. The host has a WGC route (identity checks first, 8-second limit, no silent fallback) and the dashboard a *Capture method* selector. Manual-only; **never run on Windows**.
- **Host and capture tool rebuilt from source** with Mono mcs (they were the stale 0.25.0 binaries); component versions all 0.27.0 (`desktop/COMPONENT-VERSIONS.json`).
- **2–8 seats in the image reader, hand-state engine and pipeline** (docs/SEAT-COUNTS.md): conflict-free generated layouts (8-seat geometry byte-identical to 0.26.0), seat-count-aware profile selection with an explicit `ambiguous-layout`, `HandStateEngine({seats})`, complete hands from pixels at every seat count. Other seat counts get `player-count-unsupported` instead of an 8-handed strategy.
- **Node.js v22.23.5 bundled** (`runtime/node`, `RUN-TOOL.cmd`, docs/RUNTIME-AND-TOOLS.md) so the QA tools need no installation. Not run on Windows.
- **Benchmark D: complete simulation with the real solver in the loop** (`tools/multitable-benchmark-027.cjs`, `reports/0.27-benchmark-D-solver-in-loop-linux-simulated.json`), kept apart from lookup, pipeline-only and isolated-solving numbers; the 0.26 log line that printed `undefined` fixed.
- **Multi-seed 240-hand solver coverage** (`reports/0.27-scenario240-seed*.json`, docs/0.27-validation-report.md).
- Tests: 621 → see docs/0.27-test-results.txt (new: wgc-027 replacing wgc-026, seats-027; several 0.25/0.26 assertions updated on purpose: WGC catalogue status and host/executable versions).

# 0.26.0

Strategy-memory, coverage and replay release. **Not 1.0. Nothing was run on Windows.** The build environment had no C# compiler, no .NET SDK, no PowerShell and no GPU (docs/RELEASE-STATUS-0.26.md).
The bundled EightMax 5.1 engine files are unchanged (build 7d08acc7eb4577ee).

- **Strategy-memory bottleneck fixed at its causes** (docs/STRATEGY-MEMORY.md): a native run that filled its budget stopped early with exit status 0 and was accepted as complete; the budget was a hard-coded 256; a native state was copied whole into the Node heap (1.1 GB for 183 MiB). New `src/strategy-budget.js` (planner + honest run classification), `src/strategy-store.js` (streaming, CRC-checked, bounded lazy reader, identical to a full import on 9,600 lookups), `tools/native-training.cjs` (budgeted, resumable, atomic, cancellable), `trainStudyLazy`. Resume across a memory-limited stop is byte-identical to an uninterrupted run.
- **Solver coverage** (same 240-hand reference path and 30-hand seeds 2024/7/99): 0.25 baseline 90.1 % → **92.1 %** at 250,000 preflop updates → **99.0 %** at 1,000,000 updates (see docs/0.26-validation-report.md). Missing strategy rows are still reported as unavailable and still fall back only in labelled Simulation mode.
- **Video replay** (`src/video-replay.js`, docs/VIDEO-REPLAY.md): FFmpeg-backed probe, interval sampling, pause/resume, seek, truncation errors, scoring in a new `video-replay` metrics domain. FFmpeg is not bundled.
- **Windows Graphics Capture: source only** (`desktop/wgc`, `windows/Build-WgcCapture.ps1`, `windows/Test-Wgc.ps1`, `BUILD-WGC.cmd`, `RUN-WGC-CHECK.cmd`). Never compiled, never run; unselectable; catalogue status `source-only-unbuilt`. See docs/WINDOWS-GRAPHICS-CAPTURE.md.
- **Adapter**: JavaScript strategy budget limited to the engine's real 8–256 MiB; new `nativeMemoryMiB` (64–16384, default 256 = 0.25 behaviour) in native jobs.
- **Dashboard**: Platform workspace → Performance → *Strategy memory* panel (budget planner).
- **GPU finding** (docs/RELEASE-STATUS-0.26.md): the native CUDA path scores showdown tables / equity only; training traversal is CPU. Scoring is <0.5 % of training time here, so GPU offload could save at most that. Unverified on a GPU.
- **Versions**: application, scripts, dashboard 0.26.0. `desktop/DesktopHost.cs`, `CaptureService.cs`, `EightMaxCapture.cs` and the two executables are the **unchanged 0.25.0 components** (declared in `desktop/COMPONENT-VERSIONS.json`).
- Tests: 594 → see docs/0.26-test-results.txt (new: strategy-memory-026, video-replay-026, wgc-026). Two existing assertions were updated on purpose (catalogue status of WGC; script/host version rule).

# 0.25.0

Platform-independent testing foundation. **Not 1.0.** Built and tested on Linux only; **nothing was run on Windows** (see docs/RELEASE-STATUS-0.25.md).
No external poker site was chosen, inspected or integrated. The bundled EightMax 5.1 engine files are unchanged.

- **Resource accounting repaired** (`src/resource-monitor.js`, `tools/pipeline-worker.cjs`, `tools/multitable-benchmark-024.cjs`, `src/multitable.js`): 0.24 summed process-wide CPU and RSS over worker threads
  (2 workers reported "4.0 cores busy"). Process CPU/RSS are now measured once by the owning thread; workers report only their own heap and an event-loop busy-time estimate; every figure has units and a
  source; a validator rejects impossible / double-counted / stale / negative / incomplete samples. GPU stays `supported:false, measured:false`. See docs/RESOURCE-ACCOUNTING.md.
- **Platform profiles** (`src/platform-profile.js`, `examples/profiles/`): data-only description of layout, capture methods, scaling, OCR settings, structure (players, blinds, antes, stacks, betting) and the
  authorised execution interface; validation, SHA-256 integrity on save/load, region editing, template for a new platform. Shipped profiles cover **only the application's own controlled renderer**.
- **Capture manager** (`src/capture-manager.js`): honest backend catalogue (Windows Graphics Capture listed as *not implemented*), profile-driven backend selection with fallback, run-time switching, bounded
  frame queue, capture-health roll-up, window-identity validation, `ObservationGate` (last check before an observation may be used), labelled non-optical structured feed.
- **Calibration** (`src/calibration.js`, dashboard *Platform workspace*): advisory table-boundary / card-rectangle detection, region editor, labelled-sample learning, held-out evaluation, template export/import,
  `variantLayout` for unseen-layout tests. `sim-display.renderTable` accepts a layout so unseen layouts can be tested.
- **Solver coverage** (`src/solver-tree.js`, `src/full-hand.js`): structured *unavailable* results (`code`, `missingCapability`, `executable:false`), every decision stamped with `decidedAt`, `inputFingerprint`,
  `solverVersion`, `coverage`; optional off-tree wager **translation** (nearest tree size, bounded, always reported as an approximate state); scripted fallbacks stay on the tree menu so later decisions remain
  answerable (fixes the cascade of off-tree "bet-facing-a-wager" failures).
- **Execution/acknowledgment/diagnostics adapters** (`src/execution-adapters.js`): adapter contract, profile-selected adapter, generic UI-automation adapter (profile regions only; mock-driver tested), pure
  `confirmAction` (confirmed / rejected / ambiguous), bounded `DiagnosticsRecorder`.
- **Dashboard**: new *Platform workspace* (Capture, Calibration, Solver, Execution, Performance). External QA mode stays disabled.
- **Defect fixed**: `tests/multitable.test.cjs` "memory budget" was flaky in 0.24 (4 of 6 runs failed): the governor first ran on a 20 ms timer that a short run could outlive; it now runs once before the first decision (8/8 stable).
- **Windows**: `windows/Test-Release.ps1` + `RUN-RELEASE-ACCEPTANCE.cmd` (integrity, parse, capture self-test, desktop checks, optional install/rollback/uninstall); host and capture tool rebuilt with Mono (x64) for 0.25.0.
- **Tests**: 589 → see docs/0.25-test-results.txt (new: resource-monitor, platform-profile, capture-manager, calibration, execution-adapters, solver-coverage-025, windows-025, platform-ui in Chromium).

Unchanged and still true: no Windows run, no GPU path, no external client, Windows Graphics Capture not implemented, real-client recognition accuracy not measured, strategies are sampled and "unproven".

# 0.24.0

One controlled table, end to end: **screen capture -> image recognition -> hand-state reconstruction -> EightMax decision -> validated action -> acknowledgement
from the next screen reading**. **It is not 1.0.** Nothing in this release has been run on Windows; see docs/RELEASE-STATUS-0.24.md and docs/0.24-validation-report.md.

- **Screen capture** (`src/screen-capture.js`, `desktop/CaptureService.cs`, `desktop/capture/EightMaxCapture.cs`, `windows/Test-Capture.ps1`, `RUN-CAPTURE-CHECK.cmd`): window / region
  sources, user-controlled start/stop, configurable frequency, frame sequencing and monotonic timestamps, stale / lost / minimised / covered / resized / identity-change detection,
  interruption and recovery, bounded debug recording, multi-monitor and DPI geometry. Windows uses PrintWindow + BitBlt + DWM (documented APIs); Windows Graphics Capture is **not** implemented.
  Host routes `/api/capture/*` need the session token and explicit consent.
- **Vision** (`src/vision-ocr.js`, `src/sim-display.js`, `src/vision-track.js`, `src/vision-metrics.js`, `src/image-codec.js`): layout v2 (hand id, all-in markers, hand-over banner,
  action controls, call amount, minimum raise), eight hero-seat views, alignment tolerance, split rank/suit card reader, operator calibration from labelled screenshots, animation / stability
  gate and reading consensus, PNG/BMP codec, per-category accuracy metrics with separate synthetic / browser-render / real-client domains. Template matching is 5x faster.
- **Hand state** (`src/hand-ledger.js`, `src/hand-state.js`): independent rules ledger (min-raise, reopening, side pots, uncalled refunds, split pots, settlement feasibility) verified against the
  simulator on 4,000+ randomized hands; frame-to-frame tracking derives history/contributions/legal actions from screens and rejects ambiguity; configurable stakes; checkpoint/restart.
- **Solver mapping** (`src/solver-tree.js`, `src/solver-service.js`): linked preflop tree and on-demand flop/turn/river studies built from the reconstructed state; strict node validation
  (history walk, pot, chips, live flags, legality); per-action EV when exposed; pooled suit-equivalent preflop hands; explicit `unavailable` reasons; no fabricated strategies.
- **Executor** (`src/test-executor.js`): bet vs raise, labelled scripted path (Simulation only), acknowledgement hook, latency statistics. `src/qa-client.js` + `tools/qa-test-server.cjs`:
  authorized QA protocol over HTTP (token, idempotency, revision binding).
- **Pipeline** (`src/full-hand.js`): `SingleTablePipeline`, `OfflineClient`; strict vs labelled-fallback modes; exact solver/scripted attribution; stale, timeout, stop, restart handling.
- **Multi-table** (`src/solver-pool.js`, `src/solver-worker.js`, `tools/*-024.cjs`): worker-thread solver pool (parallel decisions; runaway/crashed/stale jobs terminated and replaced);
  benchmarks keep lookup, pipeline and solving separate.
- **Dashboard**: *Capture & one-table run* panel (source selector, capture start/stop, live preview with calibration overlay, confidence, reconstructed hand, decision, execution, emergency stop,
  hand history/replay, diagnostics export).
- **Engine/adapter**: `Table.setNextStacks`, optional strategy-budget parameter in the study adapter; EightMax 5.1 files are unchanged.
- Tests: 440 baseline tests preserved (one assertion kept byte-identical behaviour); see docs/0.24-test-results.txt for the new total.

# 0.23.0

Integration release covering the planned 0.19 to 0.23 work. **It is not 1.0**: nothing in
this release has been run on Windows, and the installer, prebuilt host and PowerShell
scripts are unexecuted. See docs/RELEASE-STATUS-0.23.md for what is and is not verified.

- 0.19 Windows reliability: host reports a port conflict in plain words, writes a bounded
  `Logs\desktop-host.log` on startup failure, ships a prebuilt x64 host (`desktop/bin`,
  built with Mono `mcs`, unverified on Windows) that START-DESKTOP prefers, with automatic
  fallback to compiling the shipped source; new `ROLLBACK-WINDOWS.cmd` re-verifies and
  re-activates the previous installed release; every .ps1 parse-checked with PowerShell 7.4.
- 0.20 Observation and hand state: `src/hand-state.js` reconstructs the eight-seat table
  from observations or a structured feed with confidence gates and explicit rejection
  (layout, cards, pot/stack accounting, continuity, history); never invents data and pauses
  the table. `src/vision-ocr.js` adds glyph OCR, layout profiles, marker reading, an image
  observer, precision/recall reporting and recorded-observation replay (synthetic simulator
  renderings only; no real client screenshots were available).
- 0.21 Solver integration: `src/solver-service.js` engine identification, capability
  negotiation, request validation, a decision source mapping the eight-seat 25 BB preflop
  push/fold study (the only verified mapping), bounded priority queue, exact-input cache with
  byte budget, timeouts, cancellation and stale-decision discard. Results carry updates,
  convergence verdict (default "unproven"), warnings and `certification: none`.
- 0.22 Test executor: `src/test-executor.js` with Study (default), Simulation and
  Authorized QA modes, QA authorization record, stale/duplicate/age/legal checks, retries
  with idempotency keys, per-table pause, global emergency stop, replayable log.
- 0.23 Multi-table: `src/multitable.js` ten isolated cooperative workers sharing one
  solver service, resource budgets, fault isolation and recovery, checkpoint/restore,
  latency/deadline/CPU/memory metrics. Benchmarks and an acceptance run are in docs/.
- Dashboard: new "Ten-table solver run" panel (ten table cards, global controls, monitor,
  diagnostics export, self-test, hardware view) and a standalone hardware validation utility
  (`RUN-HARDWARE-CHECK.cmd`, `windows/Test-Hardware.ps1`, `src/hardware-report.js`).
- Tests: 438 Node cases (was 367) run against a Linux build of the supplied engine source.
  Engine files and the Windows mwcli.exe are unchanged. Older workspaces/checkpoints open
  unchanged; no stored format was altered.

# 0.18.0

- Added convergence checks for native studies using the unmodified engine's own
  response-gain query (`mwcli --gain`): exact best response, with automatic fallback
  to restricted and sampled lower bounds when a tree is too large or slow.
- New native controls: method, check every N checkpoints (curve), per-check time
  limit and a target in % of the starting pot. Checks pause the training clock and
  never fail a study.
- Results show a verdict (within target / keep training / not proven / unavailable),
  per-seat gains in BB and % of pot, heads-up exploitability, a trend line and a
  curve. Summaries are validated against the job, checkpoint counters and seat count,
  and kept in workspace backups.
- Raised limits: native updates to 10,000,000 (engine maximum), strategy memory to
  16,384 MiB with a RAM check, total training time to 7 days, checkpoint interval
  to 1,000,000 updates. Restore/query budgets scale with memory. Browser time
  budget raised to 10 minutes.
- Earlier jobs, results and workspaces remain readable. Missing settings use defaults.
- Added 11 tests (8 using the Linux native engine) and updated 2 bound tests. Total:
  364 Node cases plus 20 core simulation cases (384), and the original UI handler check.
- PowerShell runner and C# host changes are not executed here. Engine files unchanged.

# 0.17.0

- Added persistent native job records/summaries with atomic record replacement,
  bounded history browsing, explicit prior-folder import and version-checked opening.
- Reopen completed results or interrupted checkpoint references after host restart
  without training. Restore the original slot/proof through existing result checks;
  compatibility remains checked by the original engine on explicit Resume.
- Added 1–10-slot native draft batches with zero-training preparation, separate JSON
  Save/Open, fresh bindings and a 1-MB combined request bound.
- Added a host-owned sequential batch pump, per-study result archives, duplicate-
  delivery refusal/reuse, cancellation-before-delivery fencing and fail-fast partial/
  failure handling. Closing the dashboard does not stop an accepted host batch.
- Keep batch metadata across restart with queued work stopped. Unfinished snapshots
  can be copied into a fresh draft; existing checkpoints continue individually.
- Add host history/queue controls, background progress reads, stale reply protection,
  resource exclusion and runtime/credential-free workspace separation.
- Extended the actual Windows acceptance script with host restart, archive open/
  resume/stale-record and sequential batch/delivery checks; these remain unexecuted.
- Added 28 tests, including two Linux native-engine integrations. Total: 353 Node
  cases plus 20 core simulation cases (373), and the original UI handler check.
- No C#/PowerShell/Windows/installer/browser visual execution or signed installer
  is claimed. The original EightMax 5.1 libraries, C++ and Windows binary are unchanged.

# 0.16.0

- Added shared in-page compute ownership and an activity panel for running/queued
  study slots, native preparation/recovery, capacity tests, diagnostics and images.
- Prevent conflicting workflows before worker allocation, keep the one-worker study
  queue, and protect newer work from a cancelled operation's late cleanup.
- Added read-only desktop-idle preflight for browser CPU studies, checkpoint opening,
  capacity testing, image validation and diagnostics, including after dashboard reload.
  Unreachable/active hosts block startup; stopped preflights cannot start late work.
- Preserve explicit preemption of ordinary studies for capacity/image checks and of
  study/capacity/image workflows for browser diagnostics. Native work stays explicit.
- Native Stop also cancels browser job preparation. Ownership remains transient and
  absent from workspace backups; no cross-window scheduler or RAM/VRAM meter is claimed.
- Fixed Windows runner restore status to keep the original cumulative update target
  and validate counters before promoting a restored checkpoint. Extended the supplied
  Windows acceptance polling checks; those Windows paths remain unexecuted here.
- Added 22 ownership/protocol/in-memory UI cases. Total: 325 Node cases plus 20 core
  simulation regressions (345), with the original UI handler check separately.
- Engine libraries, C++ source and the supplied EightMax 5.1 Windows binary unchanged.

# 0.15.0

- Added read-only Find and explicit Recover controls for the live host's current
  native job after reload, including original slot/config/proof restoration, result
  collection and interrupted checkpoint adoption without starting training.
- Added canonical bound-job submission deduplication, changed/older-binding refusal
  and a bounded per-session submission/cancellation ledger with no silent eviction.
- Added attempt revisions, conditional Cancel/Resume and idempotent duplicate resume.
  Pre-acknowledgment cancellation fences both initial jobs and intended resumes.
- Keep unconfirmed native submissions busy, exclude new runs/capacity tests and
  confirm cancellation before resolving uncertainty through recovery. Stale recovery
  previews and late replies cannot overwrite changed drafts. Blocked session storage
  no longer prevents a valid private launch fragment from opening the session.
- Expanded the provided Windows acceptance script for actual host recovery,
  deduplication, stale cancellation and cancellation-before-delivery/resume checks.
- Added 29 protocol-model/in-memory UI cases. Total: 303 Node cases plus 20 core
  simulation regressions (323), and the original UI handler check separately.
- C# compilation, Windows/Win32/PowerShell execution, install/update/uninstall and
  browser visuals remain unexecuted here. The original EightMax 5.1 engine is unchanged.

# 0.14.0

- Added Windows C# desktop-host source and a first-launch x64 build through built-in
  Windows PowerShell/.NET components; no additional runtime download is used.
- Added per-user versioned install/update/uninstall scripts and Start menu/registry
  registration, with release verification, manager locks and user-data preservation.
- Added direct dashboard Run/Stop/Resume controls over a session-bound loopback API,
  retaining exact prepared job bindings and existing native result validation.
- Added suspended native-manager creation in a kill-on-close Windows Job Object,
  headless runner mode, completed-checkpoint resume and owned process cancellation.
- Added stale/in-flight submission cancellation, global emergency hooks and refusal
  of capacity testing while a managed native request remains active/unconfirmed.
- Added RUN-DESKTOP-CHECKS.cmd for actual Windows compilation/protocol/native/cancel/
  resume acceptance and an importable diagnostic report without session credentials.
- Added 20 protocol/UI/package tests using mock transport/in-memory DOM/source checks.
  Total: 274 Node cases plus 20 core simulation regressions (294).
- C# compilation, Windows/Win32/PowerShell execution, installer behavior and visual
  browser checks remain UNEXECUTED here. No prebuilt/signed installer was produced.
  Engine libraries, C++ and supplied native Windows executable remain unchanged.

# 0.13.0

- Added separate binary CPU checkpoints with Save/Open/Continue controls for
  portable root and captured reviewed studies; no training starts on opening.
- Continue toward a cumulative target with exact normalized settings/proof and
  preserve the prior retained state on cancellation, failures and stale responses.
- Bound retained state bytes across slots, validate container/native checksums,
  identity/counters/parser allocations/path depth, and report eviction/failure.
- Preserve typed bytes through the queue without JSON expansion or ownership loss.
- Keep training bytes out of result files, caches and workspace recovery; workspace
  v3 remains compatible, and reports record added-versus-prior update counts.
- Added 22 checkpoint/UI/native cases, 2 queue cases and 4 generated-worker cases.
  Total: 254 Node cases plus 20 core simulation regressions (274).
- Resumed final states matched uninterrupted examples byte-for-byte; the independent
  Linux CLI also resumed exported state to matching policies. Engine files unchanged.
- Actual Windows, visual browser/file-dialog behavior, target-PC memory/speed,
  installer, GPU scheduling and live-client integration remain unverified/pending.

# 0.12.0

- Added native CPU export for exact matched reviewed positions without browser
  training, reusing the unchanged EightMax 5.1 CLI and existing resource controls.
- Added version-2 native jobs/results with captured path/card queries and separate
  root/target queries from one completed checkpoint in the Windows manager.
- Validate latest slot/token/job, full histories, public ledgers/menus, ordered
  ranges, blocker flags, probabilities and consistent completed counters on import.
- Keep unavailable/zero-average native rows unavailable, preserve original input
  weights and discard native reach/aggregate estimates from displayed policies.
- Added workspace version 3 for bound reviewed native exports/results, with v1/v2
  migration, target/draft consistency checks and paused restoration.
- Preserve version-1 root exchange; reject non-root queries disguised as v1 roots.
- Added 21 native exchange/UI/continuation cases and 2 generated-worker cases.
  Total: 226 Node cases plus 20 core simulation regressions (246).
- Linux CLI and in-memory UI validation passed. Windows PowerShell/PE execution,
  visual browser testing, target-PC speed and live integration remain unverified.

# 0.11.0

- Added captured reviewed-position drafts and exact menu/path matching before
  portable training, including preflop-to-postflop and combined action/card steps.
- Query the actual acting seat's stored hand policies at the matched node; preserve
  missing rows and distinguish root input weights from posterior probabilities.
- Added explicit original/current-street anchor selection and selected-step study
  preparation from completed-hand inspection without importing future evidence.
- Added slot-bound links, reviewed draft/report exchange, hero labeling, native-root
  restrictions and exclusion of mapped results from the root-only cache.
- Added workspace version 2 with reviewed links/reports and version-1 migration.
- Added 21 mapping/UI/native-comparison tests and 2 generated-worker cases.
  Total: 203 Node cases plus 20 core simulation regressions (223).
- EightMax 5.1 libraries/C++/Windows binary remain unchanged. Windows/browser visual
  execution, real recognition and live client integration remain unverified/pending.

# 0.10.0

- Added whole-workspace backups with optional embedded source screenshots, pending
  form edits, results, calibration, labels, review progress and diagnostics.
- Added separate automatic metadata recovery, validated/paused restore, rollback,
  stale-import suppression and image reattachment reporting.
- Added Windows launch/check scripts and browser diagnostics with report exchange.
- Added bounded native CPU controls, per-slot export bindings and status imports.
- Replaced the Windows runner with a progress/cancel manager using alternating
  checkpoints and compatible resume toward a total target, including query-only
  recovery when a checkpoint is already complete.
- Added 26 tests: 18 workspace/diagnostic cases and 8 native-management cases.
  Total: 180 Node cases plus 20 core simulation regressions (200).
- Native continuation/refusal checks ran on Linux; Windows PowerShell/Forms/launcher
  execution remains unverified. EightMax 5.1 source/executable are unchanged.

# 0.9.0

- Added labeled recorded-image evaluation, guided expected-field creation/editing,
  local image preview and manifest/report export without editing JSON.
- Added per-table/field outcomes, confusion counts, wrong labels, false accepts,
  known-field coverage, explicit missing-evidence accounting and null denominators.
- Flag exact normalized reference-crop overlap and report a separate scored subset;
  no holdout independence or real-client accuracy claim is made.
- Added bounded sequential image decoding, cancellation/stale-result suppression,
  calibration-change invalidation and browser CPU-work exclusion/emergency stopping.
- Added six synthetic PNG examples, manifest and calibration with deliberate errors.
- Added 28 tests. Total: 154 Node cases plus 20 core simulation regressions (174).
- Preserved EightMax 5.1 solver/native files and 0.8 review-format compatibility.

# 0.8.0

- Added resumable observation-review files containing original frames, cursor,
  supported settings and an ordered frame/reset journal.
- Rebuild reviews by re-auditing the processed prefix; preserve candidates, pauses,
  reset boundaries, refunds and completed records without advancing remaining frames.
- Added separate automatic review recovery, manual reopening, clear controls and
  storage-failure feedback. Startup never processes an earlier review automatically.
- Added a completed-hand selector and accepted-snapshot inspector with original
  frame indices, bounded history, partial-anchor labels and report export.
- Added bounded UTF-8 file validation, journal/rules checks, atomic imports and
  cancellation of stale asynchronous imports; render batches once per click.
- Added a saved-progress synthetic example and 23 continuation/recovery tests.
  Total: 127 Node cases plus 20 core simulation regressions (147).

# 0.7.0

- Added explicit refund, showdown and settled accounting phases.
- Added uncalled current-street bet refunds, main/side pots and exposed-card ranking.
- Added split-pot integer rounding, merged eligible layers and a fixed odd-chip policy.
- Added exact award/refund/stack checks, with missing/contradictory evidence pauses.
- Added bounded completed-hand records with initial snapshots, retained transitions,
  gross awards, cumulative refunds, final balances and partial-anchor/truncation labels.
- Added guarded automatic next-hand admission after verified payouts only.
- Added summary rendering to avoid cloning full archives on every frame.
- Added synthetic accounting demos and completed-hand export.
- Added 20 tests, including 100 seeded comparisons against EightMax pot layers/ranking
  and a 105-hand retention scenario. Total: 104 Node cases plus 20 core regressions.

# 0.6.0

- Added explicit full-post preflop anchors with verified dealer/SB/BB positions,
  dealt-seat count and 0.1 BB individual antes; heads-up order handled separately.
- Connected preflop round completion to correctly ordered flop reconstruction.
- Added initial-preflop study handoff with restored pre-post stacks and canonical
  action-order mapping, preventing doubled blinds/antes.
- Added 2/6/8-seat synthetic sequences, import inventory and readable action timeline.
- Added ten tests including 100 seeded preflop simulator comparisons and actual
  EightMax spec pot checks; 104 total test cases including simulator regressions.

# 0.5.0

- Added an explicitly anchored postflop betting-round reconstruction model.
- Added checks, action order, minimum raises, short all-in reopening and round closure.
- Added transactionally checked combined final-action / next-street transitions.
- Retained conservative legacy auditing when position/history evidence is absent.
- Added manual reviewed street-start study preparation with explicit ranges,
  chip/BB conversion, prior/folded contribution preservation and original seat mapping.
- Added a new synthetic walkthrough and ten tests, including 100 seeded comparisons
  against the independent scripted simulator's betting rules.
- Expanded validation to 74 Node cases plus 20 simulator regressions (94 total).

# 0.4.0

- Added a ten-table read-only temporal observation audit and review workspace.
- Requires distinct stable frames and thresholds before accepting snapshot evidence.
- Added visible-card, pot/contribution, per-seat conservation and continuity checks.
- Added conservative call/fold movement audit; ambiguous bets/raises and turn changes pause.
- Added per-table fault isolation, explicit review resets and bounded audit export.
- Connected raw template results to review without inventing missing game-state fields.
- Added a synthetic walkthrough, sequence schema and 11 new regression cases.
- All audit output retains decisionReady=false; no client action path was added.

# 0.3.0

- Added guided study settings with validation and preservation of advanced inputs.
- Added deterministic controlled study play using real EightMax policy rows,
  source-engine betting paths, replay frames and pot settlement; missing rows stop play.
- Added exact-settings LRU caching for completed portable studies, with labeled hits.
- Added a bounded two-worker pool, end-to-end deadlines and queue timing.
- Added fresh-study burst benchmarks for 1/2/5/10 slots and separate cache probes.
- Added exportable reports without a live-capacity certification or GPU claim.
- Added import checks for contradictory strategy rows and invalid study metadata.
- Preserved completed benchmark reports when no active test is being stopped.
- Expanded validation to 53 Node test cases plus 20 simulator regressions.

# 0.2.0

- Integrated the unmodified EightMax 5.1 reference engine into disposable workers.
- Added configurable root studies, explicit missing strategies, paginated hand
  frequencies, source identity, CPU resource limits and result export/import.
- Added a serialized ten-slot study queue with cancellation and stale-UI protection.
- Included the user's unmodified native mwcli.exe and a bounded Windows job runner.
- Added validated simulation checkpoints and paused automatic/local recovery.
- Added experimental recorded-image ROI calibration and labeled-template matching,
  with rejection of ambiguous, low-similarity, blank, mismatched-layout and duplicate-card fields.
- Preserved the independent scripted simulator and its original 20 regression cases.
- Added 29 tests and actual native/reference comparisons from supplied source.

# 0.1.0

Initial offline ten-table simulation dashboard, independent table state, betting,
showdown evaluation, side pots, stop/pause controls and read-only replay.
