# 0.37.0 Milestone 6.6 - test expectation changes

This lists every expectation of an earlier test that changed in Milestone 6.6, why it changed, and what still holds. No test was
disabled, skipped or removed, and no acceptance threshold changed. Every changed line carries the comment
`// 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)`.

Milestone 6.6 changes no gameplay, capture, recognition, input, simulator or desktop-host module and rebuilds no executable.

## Package W1 item 2 (the timeout race of the engine manager test)

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/engine-manager-0370m65.test.cjs` (helper `alive`) | a pid is alive when `kill(pid, 0)` succeeds and `/proc/<pid>/stat` does not show `Z`; a failed `/proc` read counted as alive | the same, except that a `/proc` read failing with `ENOENT` after a successful `kill(pid, 0)` means gone, and state `X` (dead) counts like `Z` | Technical: the pid was reaped between the two calls (a SIGKILLed child is reaped by Node, a re-parented grandchild by init), so its `/proc` entry vanished. The 6.5 helper reported such a process **alive**, a false positive. A process that is really running still has its `/proc` entry and is still reported alive. Other errors of the read (none expected) still count as alive. |
| `tests/engine-manager-0370m65.test.cjs` ("M6.5 timeout: a hanging engine and its child are killed ...") | every pid written by `hang.sh` is not alive at the moment the manager answers | (a) NEW, stricter: the manager's answer carries `run.leftoverPids` = `[]`, i.e. the bridge itself saw every killed process terminate before it answered (product fix, design 5.2); (b) then every pid is not alive at that moment, with no wait (review fix pass n1: the first version kept the 2 s bounded wait of the 6.5 proposed test patch; the product now guarantees termination, so the strict 6.5 check applies again, with the corrected `alive`) | Technical: SIGKILL is delivered asynchronously. The kernel closes a dying process's files (which ends the bridge's wait for the pipes' `close`) before the process becomes a zombie, so a check in that window saw a live state (2 of 4 6.5 CI suite runs). The product now waits for termination (`killTree` returns a promise, `runProcess` awaits it), and the test checks at answer time, as 6.5 did. A process that survives SIGKILL still fails both (a) and (b). |

Evidence (all produced on the development machine, Node 22.23.5, 4 CPUs; files in `evidence/0.37.0-m66/timeout-stress/`):

- The engine-manager timeout test, 360 runs at 24-way parallel: 360 of 360 pass with the 6.6 bridge and test
  (`em-timeout-test-new-exits.txt`). The unchanged 6.5 bridge and test also passed 360 of 360 here
  (`em-timeout-test-old-exits.txt`): this test alone does not reproduce the CI failure on this machine, as in 6.5 (0 of 360).
- The new bridge test `tests/mwcli-bridge-0370m66.test.cjs` (timeout and cancel of a tree whose second child does not hold the
  output pipes, strict checks without waiting), 360 runs at 24-way parallel: with the 6.5 bridge (`killTree` not awaited; the test copy without its two `leftoverPids` assertions, which the 6.5 bridge does
  not report) 64 of 360
  runs FAIL (68 failed tests: 23 timeout, 45 cancel; `bridge-m66-tests-old-bridge-failures.txt`, messages "pid N has terminated when the bridge
  answers"); with the 6.6 bridge 360 of 360 pass (`bridge-m66-tests-new-bridge-exits.txt`). This reproduces the race class
  and shows the product fix removes it.
- The stress scripts are `run-em-timeout-test.sh.txt` and `run-bridge-m66-tests.sh.txt` (stored as text; `$SCRATCH` is a scratch
  folder with a copy of the 6.5 tree for the "old" runs, `$WORKBENCH` this tree). An earlier run of the bridge test, with the fake engine
  as a fixture file instead of written at run time (same script), gave 43 of 360 failing runs on the 6.5 bridge and 360 of 360 passing
  on the 6.6 bridge; the files here are from the final test.

## Package W1 item 4 (version 0.37.0-m6.6)

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/linked-analysis-0370m65.test.cjs` ("... analyze-hand tool ..." `createdBy`) | a linked result made by `tools/analyze-hand-0370m65.cjs` names `createdBy.workbench` = `R.WORKBENCH_65` (`0.37.0-m6.5`) | it names `R.WORKBENCH_CURRENT`, which is `0.37.0-m6.6` | Technical: the result is made by the Milestone 6.6 Workbench, so it carries the 6.6 release identity (design 5.4). The result format (version 2) is unchanged, and the validator now accepts the set {`0.37.0-m6.5`, `0.37.0-m6.6`} instead of equality with `0.37.0-m6.5`, so saved 6.5 results stay valid; any other value is still refused (`tests/version-0370m66.test.cjs`). |

## Package W1 (release chain): the Milestone 6.5 payload is frozen

Milestone 6.6 changes Milestone 6.5 files, so the tests that checked the Milestone 6.5 release on the working tree now read the
Milestone 6.5 payload from the frozen manifest `evidence/0.37.0-m66/milestone-6.5-SHA256SUMS.txt` (SHA-256 `0fcf91a8...c960`: the
`SHA256SUMS.txt` inside `EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip`, SHA-256 `441582d5...4a65`; extracted from that ZIP and
compared with the file of the 6.5 tree, identical). The working tree is checked against it with the HAND-WRITTEN list
`tests/fixtures/m66/allowed-changes-0370m66.cjs` (every changed 6.5 file with its reason; a changed test must be named here and carry
the marker; no 6.5 file removed; gameplay, capture, input, simulator and desktop-host files never; the 535 translation and the three
bundled engine manifests byte-identical). This is the treatment Milestone 6.5 gave `tests/release-0370m64.test.cjs`.

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/release-0370m65.test.cjs` ("every Milestone 6.4 file is present and unchanged ...") | the WORKING TREE: every 6.4 file present and unchanged or named by the 6.5 record; the record's changed files = the tree's difference to 6.4; every file of the tree's `SHA256SUMS.txt` that is new since 6.4 is named by the record | the same checks on the FROZEN 6.5 payload (the 6.5 release against 6.4, unchanged rules), PLUS the working tree against the frozen 6.5 payload and the hand-written 6.6 list (stricter than before: the tree is now judged twice) | Technical: the working tree is Milestone 6.6; the 6.5 record describes the 6.5 ZIP and must not be regenerated for 6.6 changes. Without this, any 6.6 change of a file reads as an unrecorded 6.5 change. |
| `tests/release-0370m64.test.cjs` ("every Milestone 6.3 file is present and unchanged ..." - working-tree part) | a 6.3 file of the tree that differs from 6.4 must be on the 6.5 hand-written list | a difference made in 6.5 (frozen 6.5 manifest vs 6.4) is judged by the 6.5 list as before; a difference made since 6.5 (tree vs frozen 6.5 manifest) by the 6.6 list | Technical: `READ-ME-FIRST.txt` and `docs/CHANGELOG.md` (6.3 files) change in 6.6 (design 5.3); the 6.5 list cannot name 6.6 changes. |
| `tests/release-0370m64.test.cjs` ("versions: ... first READ-ME-FIRST / CHANGELOG entry is Milestone 6.4 ...") | the FIRST entry of `READ-ME-FIRST.txt` and `docs/CHANGELOG.md` is Milestone 6.4 | the Milestone 6.4 entries are present (now below the 6.6 and 6.5 entries) and the 6.4 README entry still says that gameplay does not use the solver | Design 5.3: these files named Milestone 6.4 as the current release (6.5 left them unchanged). `tests/version-0370m66.test.cjs` checks that the first entry is Milestone 6.6. |

The package manifest `SHA256SUMS.txt` of the tree is regenerated with `python3 -I tools/make-release-0370m65.py manifest` (it lists
the payload files of the tree with their SHA-256; the 6.5 tool's rule, unchanged). The Milestone 6.6 release record and its release
tool are package R work (design section 7), not part of W1.

## Package W1 review fix pass

Changes made after the adversarial review of package W1. Only the first row changes an expectation of a Milestone 6.5 test; the rest
are new checks in Milestone 6.6 test files.

| Test | Change | Why |
|---|---|---|
| `tests/engine-manager-0370m65.test.cjs` ("M6.5 timeout ...") | the 2 s bounded wait (`goneWithin`) is removed; every pid must be not alive when the manager answers (the 6.5 check, with the corrected `alive`) | Stricter (review n1). The product awaits the kill, so the bounded wait is no longer needed. |
| `tests/mwcli-bridge-0370m66.test.cjs` (new tests) | (1) a JavaScript fake engine with two node children, timeout and cancel, no process left: runs on Linux AND on Windows, where it exercises the Windows branch of `killTree`; (2) `descendantsFromTable` parses the Windows process list; (3) the engine ends with 0 while a grandchild holds its output, a timeout then kills the grandchild and the bridge answers before the 3 s grace, result `ok`, `killedFor` null, `leftoverPids` []; (4) `taggedProcesses` finds exactly the processes with the run tag | Review m1 and m2. Test (3) fails on the bridge of commit 735cac6 (answered at 3007.58 ms, after the 3 s grace, the grandchild still running; scratch run of this test against `735cac6:analysis/mwcli-bridge.cjs`) and passes now. |
| `tests/no-engine-0370m66.test.cjs` (new) | with an engine manager whose selected engine is rejected: analyzer identity and an analyze refusal carry `kind: 'no-engine'`, no version, the manager's code and message; the service status carries them; the panel shows `none usable (engine-selected-rejected)` and the reason | Review m6: these paths were untested. The panel's identity row now names the reason (it said only "NOT verified"). |
| `tests/version-0370m66.test.cjs` (new test) | the group headings of `docs/SKIPPED-TESTS-0.37.0-M6.6.md` equal the sums of their tables and add up to the stated total and equation | Review M1: the doc said 49 for the `EIGHTMAX_TEST_CLI` group; its own table and the TAP give 44. |
| `tests/launcher-0370m66.test.cjs` (new assertions) | `analyze` and `verify` print the engine choice on stderr; `verify` with the engine manager names `RUN-SOLVER-ANALYSIS.cmd 5.35 verify FILE.json --recompute` | Review n2 and m5. |

Product changes of the fix pass:

- `analysis/mwcli-bridge.cjs`, Windows (review m1): `killTree` lists the process tree first (one `Win32_Process` listing through
  Windows PowerShell, at most 3 s; a Windows process keeps its ParentProcessId after its parent died), then runs `taskkill /PID /T /F`,
  then polls every listed pid (not only mwcli) and SIGKILLs (TerminateProcess) any still running, cap 2 s; `leftoverPids` lists the
  rest. **NOT RUN on Windows here**; the Windows CI job runs `tests/mwcli-bridge-0370m66.test.cjs`, whose node fake-engine test covers it.
- `analysis/mwcli-bridge.cjs`, run tag (review m2): every engine process gets `EIGHTMAX_BRIDGE_RUN=<pid>-<n>-<random>` in its
  environment (no `EM_` hook; no effect on the engine). If the engine has already ended but its output is still held open (a
  re-parented grandchild) when a timeout or cancel fires, the processes carrying the tag are found in `/proc/<n>/environ`, killed, and
  the answer waits for them (cap 2 s). The engine's own result stands (it was not killed). Node's stdio pipes are socketpairs, so the
  holders cannot be found by pipe inode. Limits: Linux only (Windows: not handled, as before); a helper that clears its environment
  is not found; a grandchild still running after the 3 s grace with no timeout or cancel is not killed (unchanged from 6.5).
- `tools/engine-manifest-0370m65.cjs` (review m7): new option `--workbench VERSION` (API: `o.workbench`) sets
  `createdBy.workbench`; the package that writes the 5.37 manifest passes `--workbench 0.37.0-m6.6`. The default stays `0.37.0-m6.5`:
  a first version of this fix stamped `R.WORKBENCH_CURRENT` by default, and `tests/engine-manager-0370m65.test.cjs` ("M6.5 shipped
  engines: ... regenerated by the tool") then failed, because it regenerates the three bundled manifests with the tool and compares
  them byte for byte (they carry `0.37.0-m6.5`, and `allowed-changes-0370m66.cjs` keeps them UNCHANGED). Checked by a new test in
  `tests/version-0370m66.test.cjs`.
- `RUN-SOLVER-ANALYSIS.cmd` (review n2, m5): see the launcher row above.
- `evidence/0.37.0-m66/timeout-stress/old-bridge-run-test-copy.test.cjs.txt` and `old-bridge-run-test-copy.diff.txt` (review m3): the
  test copy the old-bridge stress runs used, and its diff against the committed test (only the three `leftoverPids` assertions removed),
  with the SHA-256 of the old tree's bridge (equal to `199bf55:analysis/mwcli-bridge.cjs`).

Stress of the fix pass (Node `/opt/node22/bin/node`, 360 runs each, 24 at a time, files in `evidence/0.37.0-m66/timeout-stress/`
named `fixpass-*`; scripts `fixpass-run-bridge-all-tests.sh.txt` and `fixpass-run-em-timeout.sh.txt`):

- Run 1, the whole `tests/mwcli-bridge-0370m66.test.cjs` (all 8 tests, the new m1/m2 tests included) at commit `f050891`: 352 of 360
  runs passed. The 8 failing runs all failed in ONE test, "terminated() ... a zombie counts as terminated" (W1's own fixture, not
  stressed before: the first stress ran only the timeout and cancel tests): the `sleep 0` child of `sh -c 'sleep 0 & ...; exec sleep 3'`
  was gone within 100 ms instead of a zombie (`fixpass-bridge-all-tests-run1-failures.txt`). The timeout, cancel, node fake-engine and
  pipe-holder tests passed in all 360 runs. Fix (test fixture only): `sleep 1 & ...; exec sleep 30`, wait up to 5 s for the Z state.
- Run 2, the same file after that fix (the product code unchanged since `f050891`; the same script, output folder `stress2`): 360 of
  360 runs passed (`fixpass-bridge-all-tests-run2-exits.txt`).
- The engine-manager "M6.5 timeout" test with the strict check at answer time (n1), at `f050891`: 360 of 360 runs passed
  (`fixpass-em-timeout-strict-exits.txt`).

## Package Q (design 3.2: two-stage EV, EV policy, value stability, fallback by action)

In 6.6 the linked analyzer (and so the analysis service and the panel) makes the EV in two stages by default
(`docs/EV-AND-FALLBACK-0.37.0-M6.6.md`): when the first EV run fails `ev-ci95`, an INDEPENDENT second run with the needed samples is
made if they fit the cap, and that run alone is judged. The `ev-ci95` threshold (2 % of the pot) is unchanged. Two real-engine tests
asserted that a 20,000-deal preflop-rooted result fails `ev-ci95` with 2,000 EV samples; that is now true of the FIRST run only.
Both tests need real engines: Q-2 a Linux 5.36 mwcli (`EIGHTMAX_M65_MWCLI` + `EIGHTMAX_M65_MWCLI_SHA256`), Q-1 also the pinned Linux
5.35 mwcli (`EIGHTMAX_M64_MWCLI`) and Playwright. They are skipped in the full local suite run without those variables. They were run
separately in the review fix pass with the 5.36 Linux release build `7f8469d8a33cab7f` (`<work>/em536/src/build/linux/mwcli`,
SHA-256 `66869303...3a34`, a scratch copy) and the pinned 5.35 build `2e68f567199245a4` (SHA-256 `28c32ebe...6e58`); results under
"Review fix pass" below. The behaviour with two-stage on was measured with 5.37 (`evidence/0.37.0-m66/ev-two-stage/`, see below).

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/linked-quality-0370m65.test.cjs` ("REAL 5.36 preflop at 20,000 deals ...") (Q-2) | the request had no `evTwoStage`; `ev-ci95` FAIL (the one-run 6.5 EV) | the request passes `evTwoStage: false`; the same assertions (`ev-ci95` FAIL, record keeps `approximate`, enforce and the default withhold) | Technical: this test is about the quality gate on a failed one-run check. With two-stage on, the needed 1,369,540 samples fit the 2,000,000 cap of 5.36 and the second run passed (0.0421 bb vs 0.046 bb, policy average, `real537-first-in-CO-4-average.json`), so the test would no longer test the gate. `evTwoStage: false` is the documented 6.5 behaviour, kept as an option. The two-stage path has its own tests (`tests/ev-two-stage-0370m66.test.cjs`). |
| `tests/solver-analysis-ui-0370m65.test.cjs` (REAL panel run, preflop-rooted 20,000 deals; and its store hit) (Q-1) | the failing checks are exactly `ev-ci95` and `continuation-fallback`; the class line, the refusal text and the error message name both | the failing checks are `continuation-fallback` plus `ev-ci95` exactly when the JUDGED EV run (`coverage.quality.evRuns`, `judged: true`) did not pass it; the test also asserts that the two-stage EV acted (decision `secondRun`, `capped` or `secondFailed`, because stage 1 fails at 2,000 samples); the class, refusal and message regexes follow the same rule | Technical: the service cannot switch two-stage off (it uses the linked analyzer's default), so the panel shows the 6.6 behaviour. Measured with the 5.37 build: the second run passed `ev-ci95` (0.0422 bb vs 0.046 bb, 1,329,320 samples) and `continuation-fallback` still failed (0.452 vs 0.25), so the result stays `insufficiently-trained` and nothing is shown as a recommendation; Review m5: because the expected set is derived from the judged run, the test also checks the judged run against the gate: `ev-ci95` is PASS exactly when the judged run's half width is within its threshold, the check's measured value and threshold equal the judged run's, its status equals the run's `evCi95`, and a FAIL message names that measured value. Every other assertion of the step (withheld figures, no recommendation, gate `enforce`, `insufficiently-trained`) is unchanged. |

| `tests/solver-analysis-ui-0370m65.test.cjs` (the same REAL panel test: `waitRunState` default wait and the test timeout) (Q-1b, review fix pass) | `waitRunState` waited at most 120,000 ms by default; test timeout 900,000 ms | 300,000 ms (the default of `runAndWait` in the same file); test timeout 1,800,000 ms | Technical (time only, no assertion changed): every preflop-rooted run of the panel now includes the two-stage EV. Measured with 5.36 `7f8469d8a33cab7f` at 1 thread: the second EV run (714,856 samples, seed 8, hand 585) took 116.1 s, the waits for the four preflop-rooted runs 117.5 / 120.5 / 120.8 / 138.8 s, and the whole test 1,114.5 s (the heads-up run 600.5 s of it, as in 6.5). The first run after package Q failed at the 120 s wait with the second EV still running (state `running`, phase `ev`). |

Review fix pass (2026-12-16, scratch copies of the engines, outputs not committed): Q-2 with the 5.36 build `7f8469d8a33cab7f`
(`EIGHTMAX_M65_MWCLI` + `EIGHTMAX_M65_MWCLI_SHA256`): pass (3.2 s). Q-1 with 5.35 `2e68f567199245a4` + 5.36 `7f8469d8a33cab7f`,
Playwright, 1 thread: the first run with the old 120 s wait FAILED (timeout, second EV still running; that is Q-1b); a run of a
diagnostic copy with long waits passed (1,114.5 s) and gave the timings of Q-1b; the committed test (commit `a8c1703`) then passed
(1,135.8 s). In the diagnostic run the panel's first preflop-rooted result made a second EV run that PASSED `ev-ci95` (0.04189 bb vs 0.046 bb,
714,856 samples), so the expected failing set was `continuation-fallback` alone; the Q-1 checks of the judged run held in both passing runs.

New tests (no earlier expectation changed): `tests/ev-two-stage-0370m66.test.cjs` (sizing, seeds, time cap, capabilities and policy,
every two-stage decision with a stub engine, the linked analyzer with the fake engine `tests/fixtures/m65/fake-engines/fake-ev-537.sh`
in a 5.37 and a 5.36 profile, a stable result independent of run times, fallback by action in the result, the report HTML and the
panel rows, and a REAL 5.37 check skipped without `EIGHTMAX_M66_MWCLI_537`) and `tests/stability-0370m66.test.cjs` (the
`value-stability` check, never gating, and `tools/stability-0370m66.cjs` with a stub analyzer).

Product changes that an existing test could notice, all without a changed expectation: `analysis/quality.cjs` adds the check
`value-stability` (in `REPORTED_CHECKS`; `classify` never counts it; `THRESHOLDS` unchanged), so the linked analyzer's one-run check
list has one more entry (NOT RUN: it needs several seeds); `src/solver-analysis-result.js` adds four warning codes (the fourth, `ev-second-seed-shared`, in the review fix pass) and leaves the EV
run times and EV output hashes out of the stable canonical form (they are measurements); `tools/solver-coverage-0370m65.cjs` and
`tools/decisions62-0370m65.cjs` keep the 6.5 one-run EV with policy average unless `--ev-two-stage` / `--ev-policy` is given (baseline
B0 must be measured at 6.5 settings).

Real check with the 5.37 build `2c03b20574616669` (`<em537>` commit `f1f6370`, built after it; the working tree
differs only in `.md` files; SHA-256 `c5c38e392da87ea5b902446fe8e7e00193066fbb9a8e4d2aa8536ee0f0b82490`, a scratch copy; its
`--capabilities` list `evPolicies` [average, current, averageThenCurrent] and `features.evMaxSamples` 64,000,000). The first run of
this check used the uncommitted work-in-progress build `a60dd121cc04c9f3` (SHA-256 `89e00ce7...9d32`); the re-run on the committed
build gave the same numbers in every cell of the table: scenario `first-in-CO`,
2 threads, 2,048 MiB, 20,000 deals per stage, 2,000 first-stage samples, seed 7, time budget 120 s. Files
`evidence/0.37.0-m66/ev-two-stage/real537-first-in-CO-<action>-<policy>.json`, script `real537.cjs.txt`:

| decision | policy | stage 1 half width (bb) | threshold (bb) | needed N2 | stage 2 (seed 8) half width (bb) | judged ev-ci95 | largest fallback share (stage 1 / 2) | largest current share (stage 1 / 2) | quality class |
|---|---|---:|---:|---:|---:|---|---|---|---|
| action 8 (flop, 3-way) | auto = averageThenCurrent | 0.99779 | 0.166 | 86,711 | 0.15181 | PASS | 0.165 / 0.1727 | 0.040 / 0.0395 | approximate |
| action 8 (flop, 3-way) | average | 1.00113 | 0.166 | 87,292 | 0.15083 | PASS | 0.2025 / 0.2134 | - | approximate |
| action 4 (preflop) | auto = averageThenCurrent | 1.08260 | 0.046 | 1,329,320 | 0.04217 | PASS | 0.4535 / 0.4518 | 0.038 / 0.0391 | insufficiently-trained (continuation-fallback) |
| action 4 (preflop) | average | 1.09885 | 0.046 | 1,369,540 | 0.04209 | PASS | 0.484 / 0.4906 | - | insufficiently-trained (continuation-fallback) |

The policy-average first runs reproduce the 6.5 numbers of 5.36 exactly (1.0011278663484662 bb: the recorded chain
`tests/fixtures/m65/mw-chain`; 1.099 bb: the comment of the linked-quality test).

## Package H (design 4 items 4 and 6: resource-aware DCFR time limit, labelled abstraction; P1 leftovers)

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/linked-analysis-0370m65.test.cjs` ("exports, thresholds, defaults, option checks": `R.RESULT_CLASSES`) | the result classes are exactly `exact, approximate, precomputed, insufficiently-trained, unsupported, error` | the same six in the same order, then `approximate-abstracted` | Design 4 item 4: a native result solved on (or with ranges propagated through) an explicitly abstracted heads-up tree must carry its own class, never `approximate`, so that it can be counted SEPARATELY in every coverage table. The class is only produced with the opt-in settings (`abstractUpstreamWhenOverMemory` / `abstractLaterStreetsWhenOverMemory`, both off by default); with the defaults no result changes class. Every other assertion of the test is unchanged (`DEFAULTS.hu` is still compared whole: the new settings sit beside it). |

Nothing else changed in an earlier test. The new behaviour is covered by new test files:

- `tests/hu-limits-0370m66.test.cjs`: the time-limit options; the prediction and the speed-up rule; floor / ceiling / fixed / no
  estimate; the committed model `analysis/hu-time-model-0370m66.json` equals the fit of the committed evidence
  (`evidence/0.37.0-m66/hu-time-model/`) and, IN-SAMPLE, is never below one of the fitted runs (every predicted / measured ratio >= 1;
  true by construction, not a bound for other runs or larger trees); the bridge accepts
  a `--hu-solve` limit up to 14,400,000 ms and refuses 14,400,001 (other verbs keep 7,200,000); the analyzer with the STUB engine
  `tests/fixtures/m65/fake-engines/fake-hu-time.sh`: the limit recorded in the stage and passed to the bridge (3,600 s at the floor,
  14,400 s at the ceiling with `exempt`, 900 s in fixed mode), and the deadline rule (`cap`, the default: the same request is cut to
  the remaining analysis time and refused, a 4 h limit is recorded but the applied one is the remaining time, the warning names the
  computed limit only; `exempt`, the labelled opt-in: a 3 s solve completes under `limits.timeoutMs` 2,500); `--hu-time-exempt` of the
  two coverage tools.
- `tests/abstraction-0370m66.test.cjs`: settings default off; the ladders; the mappings; the STUB engine
  `tests/fixtures/m65/fake-engines/fake-hu-abs.sh` (logic in `tests/fixtures/m66/fake-engines/fake-hu-abs.cjs`): off -> `hu-memory-refused`
  as in 6.5; on -> level U2 sent to the engine with every mapping and attempt listed; on with nothing fitting -> `hu-memory-refused`
  listing every attempt, the EXACT tree sent; a fitting level refused by a lower engine guard (message names the level sent); the
  success path with the fake answering the abstracted tree from the recorded exact-tree solve (class `approximate-abstracted`, label,
  propagation, CLI exit 4); the result rules of `approximate-abstracted`; the report rows and HTML; a REAL 5.37 run gated on
  `EIGHTMAX_M66_MWCLI_537`.
- `tests/engine-manifest-537-0370m66.test.cjs`: the 5.37 manifests made with `--workbench 0.37.0-m6.6` (evidence
  `evidence/0.37.0-m66/engine-manifest-537/`), and a byte-for-byte regeneration from a REAL Linux 5.37 mwcli when
  `EIGHTMAX_M66_MWCLI_537` is set (skipped otherwise).

Product changes an existing test could notice, without a changed expectation: the DCFR solve limit is no longer a fixed 3,600 s
(`docs/RESOURCE-LIMITS-AND-ABSTRACTION-0.37.0-M6.6.md`); as in 6.5 the solve is charged to `limits.timeoutMs` by default
(`analysisDeadline: 'cap'`; `exempt` is a labelled opt-in, `--hu-time-exempt` in the coverage tools; `{mode: 'fixed', fixedSeconds:
3600}` is the 6.5 limit); the hand CLI exits 4 (was 1) for the new class `approximate-abstracted`, which only the opt-in settings
produce; every heads-up stage has a
`timeLimit` record and the warning `hu-time-limit`; `tools/solver-coverage-0370m65.cjs` and `tools/decisions62-0370m65.cjs` add
separate abstracted counts (`P.abstracted`, `tallyAbstracted`; the existing `total`, `tally`, `perStreet` keys are unchanged except
that `perStreet` rows gain `usableAbstracted` only when such a result exists) and a table column; six measurement tools name the
running Workbench version in `createdBy.workbench` and their titles (were the literal `0.37.0-m6.5`).

### Package H review fix pass (adversarial review, findings 1-9)

Only package H's OWN new tests changed; no earlier test and no threshold changed.

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/hu-limits-0370m66.test.cjs` (options) | `HT.DEFAULTS.analysisDeadline` is `exempt` | `cap` | Review finding 1: `exempt` as the default silently lifted `limits.timeoutMs` (service default and operator maximum, coverage-tool cell budgets) from every DCFR solve; the design asked only to replace the fixed 3,600 s bridge limit. |
| same file (limit recorded / passed) | runs with the analyzer default `limits.timeoutMs` (900,000 ms) and expects the bridge to get 3,600,000 / 14,400,000 / 900,000 ms | the floor and fixed runs give `limits.timeoutMs` 7,200,000 (so the remaining time does not cut them); the 4 h ceiling run uses the opt-in `exempt`; a new check: under `cap` the 4 h limit is recorded and the applied one is the remaining time | follows from the default `cap`; the expected numbers are unchanged |
| same file (deadline rule) | "exempt (default) ... cap does" | "cap (default) ... exempt (labelled opt-in) does not" | the same two runs with the default swapped |
| same file (warning) | the warning matched `3600 s` | also matches `analysisDeadline cap`; under `cap` it names the computed limit and never the applied, wall-clock dependent value | review finding 5: warnings are part of the stable form |
| same file (model) | "never predicts less than a measured run" | "in-sample it never predicts less than a measured run (the fitted runs only)"; the same assertion | review finding 2: wording; the assertion is unchanged |
| `tests/abstraction-0370m66.test.cjs` | - | new tests (success path, engine guard message, real 5.37 gated) | review findings 3, 4, 6 |
| `tests/engine-manifest-537-0370m66.test.cjs` | - | the Windows manifest records `buildEmbeddedCheck`; a new test of `--check-embedded-build` | review finding 8 |

## Package U (design 8.3: the Solver analysis panel, strategy database page, explanations, offline report)

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/isolation-0370m65.test.cjs` (the pages load no Node-only module) | `dashboard.html` and `START.html` contain none of the strings `engine-manager`, `ENGINE-MANIFEST`, `TRUSTED-ENGINES`, `engine-selection` anywhere (substring) | the same substring rule, after the one whitelisted string `engine-selection-write-failed` is taken out of the page text | The one table of plain-language explanations (`src/solver-explain-0370m66.js`, design 7 and 8.3) must explain every code the analysis emits, including the engine manager's reason code `engine-selection-write-failed`. That code is a reason code, not the selection file. Review fix: the first version of this change loosened the check to whole tokens for every name (so `engine-selection-backup.json` would no longer have been caught); it now whitelists exactly that one code and keeps the substring rule for everything else. |
| `tests/solver-analysis-ui-0370m66.test.cjs` (heads-up ETA) | "predicts at most ... s", "at most about N s (an upper bound ...)" | "estimate from the measured time model ... (not a bound; it can be exceeded; the time limit is the safety net)", "about N s (estimate ...)"; at or past the prediction no ETA (`etaSeconds` null) and "longer than predicted: ..." | Review major 1: the time model is not an upper bound (`analysis/hu-time-limit-0370m66.cjs`: a machine slower than every measured one can exceed it; the limit has a safety factor and a floor for that reason). The old text clamped the ETA to 0 and showed "at most about 0 s" while the solve was still running. |
| same file (durations) | `dur` rounds to whole seconds | a time below one second keeps two decimals (`0.47 s`); whole seconds from 1 s on, as before | Review minor 7: a 0.47 s stage was shown as "0 s". |
| same file (store endpoints) | with no active engine `store/import` imports every build (200, `engineJudged` null) | with no active engine `store/import` is refused (409 `engine-none-usable`) unless `all` is true; with `all` it imports every build (200, `engineJudged` null) | Review minor 3: the panel's checkbox "also states the active engine cannot reuse" was ignored with no active engine. |
| same file (store endpoints, new checks) | - | compare changes no `lastUsed` and removes no failing state (it reports it); a store change makes the service busy (a second change meanwhile is 409 `busy`, "(a strategy database verify) is running") | Review minors 2 and 1. |
| same file (browser evidence) | one `ui-run-0370m66.json` written in `finally` for all four shots, no outcome | `ui-stub-0370m66.json` (stub engine, shots 01 and 02) and `ui-run-0370m66.json` (real 5.37, shots 03 and 04); every shot names its test and engine; `outcome` is PASS only when set after the test's last assertion; local paths are masked (`<tmp>`, `<workbench>`, `<home>`) while a picture is taken, and the test asserts none is left | Review majors 2 and 3. |
| `tests/solver-explain-0370m66.test.cjs` | codes of `analysis/`, the CODES objects, result / translators / validator / quality, `src/solver-analysis-ui-0370m65.js` | also the code-position literals of `src/solver-analysis-ui.js` (`translation-error`) and the default validation problem of `src/solver-analysis-result.js` (`not-validated`); the claim is narrowed in the header: the field-level shape problems of the result-file check and the translators' internal self-check codes are NOT covered (shown as "no plain-language explanation") | Review minor 5. |

New tests (no earlier expectation): `tests/solver-explain-0370m66.test.cjs` (every code emitted anywhere in `analysis/` and the panel has
an entry; every entry is a real code; plain ASCII, no GTO claim) and `tests/solver-analysis-ui-0370m66.test.cjs` (view helpers, report
sections, the strategy database endpoints, the heads-up progress detail of the linked analyzer, the 3840 x 2160 at 125 % layout of the
6.6 parts with a stub engine, and a REAL 5.37 browser run gated on `EIGHTMAX_M66_MWCLI_537`).

Product changes an existing test could notice, without a changed expectation: section 7.9 "Strategy database" is new in the panel and
the status line of section 7 now follows it (it was the last element of 7.8); the progress event `hu-solve` of the linked analyzer gains
a second event with `detail.hu` right before the DCFR solve (other events carry no `detail`); the job view's `progress` gains `hu`
(null unless a heads-up solve runs); the offline report gains the sections "Active solver", "Measured speed per stage", "Convergence
summary" and "What the codes mean" and the fields `engineInEffect`, `evJudged`, `convergenceSummary`, `stageRates`, `explanations`
(the report format version stays 1); the service answers `POST api/analysis/store/{verify,prune,export,import,compare}`.

## Package E (design 8.2: endurance, the PC launcher of the 8-hour run)

Design 8.2 keeps the 8-hour endurance run a PC test (GitHub-hosted jobs stop at 6 h) and asks for a launcher. Package E adds ONE new
launcher, `RUN-ENDURANCE-0370M66.cmd`. Two earlier isolation tests list the new `.cmd` files exactly; each now takes this one launcher out
of its list by name. The lists stay exact: any other new `.cmd` still fails them. No other expectation and no threshold changed.

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/isolation-0370m64.test.cjs` ("the bundled EightMax 5.35 program is exactly the pinned one; no other new program or script type ships ...") | the new `.cmd` files except `ENGINES.cmd` and `RUN-0370-MILESTONE6.5-TESTS.cmd` are exactly `RUN-0370-MILESTONE6.4-TESTS.cmd`, `RUN-SOLVER-ANALYSIS.cmd`, `STANDALONE-SOLVER-CHECK.cmd` | the same list, `RUN-ENDURANCE-0370M66.cmd` also taken out by name | the Milestone 6.6 endurance launcher (package E) |
| `tests/isolation-0370m65.test.cjs` ("M6.5 isolation: new browser modules are pure; ... one new launcher") | the new `.cmd` files since 6.4 are exactly `ENGINES.cmd`, `RUN-0370-MILESTONE6.5-TESTS.cmd` | the same list, `RUN-ENDURANCE-0370M66.cmd` taken out by name | the same |

What still holds for the new launcher (`tests/endurance-0370m66.test.cjs`, "M6.6 endurance CI draft and PC launcher"): ASCII with CRLF
line ends; what it runs (comments and printed texts removed) names exactly two files, the bundled `runtime\node\node.exe` and
`tools\endurance-0370m65.cjs`; no PowerShell, `start`, `call` or `cmd /c`; the profile 1h / 4h / 8h, threads 2 and memory 1024 MiB; the
result lines PASS / FAIL / BLOCKED / NOT RUN (NOT JUDGED is never a pass); "8 h is BLOCKED on CI". The tool it runs starts processes only
through `analysis/mwcli-bridge.cjs` (6.5 rule, unchanged).

## Package I (integration of the final 5.37 build 7f6da16c6019e6a4)

The 5.37 manifests of `evidence/0.37.0-m66/engine-manifest-537/` were made again from temporary copies of the final 5.37 build
(`docs/RESOURCE-LIMITS-AND-ABSTRACTION-0.37.0-M6.6.md` section 3). That program prints a different build id, API version and
`resultCompatibleWith` list than the build package H used, so the test that checks the committed manifests follows what the program
prints. No threshold or tolerance changed; one assertion was added.

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/engine-manifest-537-0370m66.test.cjs` ("the 5.37 manifests of the evidence are valid and stamped 0.37.0-m6.6") | `build` `94e4ca4f56a7eba9`, `apiVersion` `1.1.0`, `resultCompatibleWith` `['2e68f567199245a4']`; Windows `buildEmbeddedCheck` names `EightMaxBuild=94e4ca4f56a7eba9` | `build` `7f6da16c6019e6a4`, `apiVersion` `1.2.0`, `resultCompatibleWith` `['7f8469d8a33cab7f', '2e68f567199245a4']`; `EightMaxBuild=7f6da16c6019e6a4`; NEW: the program SHA-256 of each manifest is the final build's (Linux `f2ba4d20...6ec3`, Windows `15082670...8f96`) | technical: these are the values `--build-id` / `--capabilities` of the final Linux program print (API 1.2.0 since package S3; the 5.36 release build added to the list by package T, proved by its compatibility suite 70/70 on Linux) and the build string embedded in the final `mwcli.exe`; the manifests describe that program |
| same file ("--workbench is parsed ..." and "review finding 8: --check-embedded-build ...", stub programs that are not run) | the stub options and the embedded stub string use build `94e4ca4f56a7eba9`, API `1.1.0`, list `['2e68f567199245a4']` | the same checks with build `7f6da16c6019e6a4`, API `1.2.0`, list `['7f8469d8a33cab7f', '2e68f567199245a4']`; the mismatch cases (`9b2a6872974ce265`, two ids, none) are unchanged | the stubs mirror the real manifest options; the checked behaviour (accepted, `build-mismatch`, `build-not-embedded`) is the same |

The REAL test of that file ("a REAL 5.37 Linux mwcli (temporary copy) gives the committed Linux manifest byte for byte") RAN with the
final build and passed (it skips, with its reason, for any other binary; a skip is not a pass).

`tests/hu-limits-0370m66.test.cjs` is unchanged: it checks that the committed model `analysis/hu-time-model-0370m66.json` is the fit of
the committed evidence and in-sample never below a fitted run; the evidence and the model were re-measured on the final build (model
`m66-i-1`, was `m66-h-1`; coefficients in the resource-limits document section 1) and the test passes on them unchanged.

Left unchanged on purpose: synthetic build strings in test inputs that do not name the engine the Workbench uses
(`tests/bench-0370m66.test.cjs`: `5.37:94e4ca4f56a7eba9` as a report label and a matrix fixture build; `tests/solver-analysis-ui-0370m66.test.cjs`:
`e8192df0b53af998` in the active-solver text helper) and recorded results (`tests/fixtures/m66/abstraction-result-base.json`, which
records the `m66-h-1` model reference of the run it was taken from).

## Package SP (P1: the solver-pool failure and hang under load; `docs/SOLVER-POOL-TIMEOUT-0.37.0-M6.6.md`)

No assertion, timeout, wall-clock bound or skip condition changed. The changes only guarantee that a test that fails releases what it
started (worker threads, driver processes), so a failure is reported at once instead of hanging the file until the runner's timeout.

| Test | Old | New | Why |
|---|---|---|---|
| `tests/solver-pool.test.cjs` ("a factory that fails to initialise is reported, not hidden") | `await assert.rejects(p.ready(), /failed to initialise/); await p.close();` | the same assertion; `p.close()` in `finally` | Technical: when the assertion failed (the pool race, `docs/SOLVER-POOL-TIMEOUT-0.37.0-M6.6.md` section 1.1), `close()` never ran and the 6.5 pool respawned the failing worker forever: the file hung 1,800,000 ms. |
| `tests/solver-pool.test.cjs` (the other six pool tests) | `await p.ready()` before the `try` whose `finally` closes the pool | `await p.ready()` as the first statement inside that `try` | Technical: a rejected `ready()` left the pool open. The timing measurements start after `ready()` as before (`t0` unchanged). |
| `tests/input-driver-035.test.cjs` ("driver: wrong token is refused ...") | no cleanup | the same requests and assertions inside `try`, `finally closeDriver(s, t)` | Technical: a first request that timed out (8,000 ms, unchanged) left the driver running; its pipes kept the file alive (CI round 3: 8 s, then 1800 s). |
| `tests/input-driver-035.test.cjs`, `tests/input-driver-0362m40.test.cjs`, `tests/input-safety-0370m6.test.cjs`, `tests/press-trace-0370m61.test.cjs`, `tests/raise-modes-0370m62.test.cjs` (`open()` and every `close`) | `open()` awaited `hello` / `arm` / `register-target` with no cleanup on failure; `close` = `DriverSession.close()` | a failed setup calls `closeDriver(s, t)` and rethrows; `close` = `closeDriver(s, t)` (`tests/driver-close-0370m66.cjs`: `DriverSession.close()`, then SIGKILL if the process has not ended after 2 s) | Technical: `DriverSession.close()` ends only stdin; a driver that does not end on EOF stayed alive. `src/windows-input-driver.js` (an input module) is not changed. |

Review fix pass (package SP): `tests/solver-pool-race-0370m66.test.cjs` is new in this milestone (no existing expectation). Its test 3
gained the assertions `crashes` 0, `initFailures` 1, `alive` 0 (stricter, review finding 2) and tests 7-9 were added (review finding 1:
a replacement worker that fails before it is ready is respawned a bounded number of times). No existing test changed in the fix pass.

## Package R-W1 (Workbench: EightMax 5.37 bundled; `docs/ENGINES-0.37.0-M6.6.md`)

EightMax 5.37 (build `7f6da16c6019e6a4`) is bundled as `solvers/eightmax-5.37/` with status supported, as Milestone 6.5 bundled 5.36.
The default rule of the engine manager is unchanged (newest usable supported engine, m65-design 2.3); with two supported engines the
default becomes 5.37. No threshold, timeout or skip condition changed; no assertion was removed.

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/fixtures/m65/pinned-engines-0370m65.cjs` (the engine pins of the tests) | pins `eightmax-5.36`, `eightmax-5.35`, `eightmax-5.1-rollback` | the same three pins unchanged, plus `eightmax-5.37`: manifest SHA-256 `963ead82...b3dd`, program `solvers/eightmax-5.37/mwcli.exe`, program SHA-256 `15082670...8f96`, status supported | Technical: the file itself says that adding an engine to the package is a reviewed test change that adds its pin. The pinned program SHA-256 is the one of the final 5.37 build (build/windows/mwcli.exe, reproduced byte for byte by the pinned-toolchain Windows CI round 4, run 49815438673), not taken from the trust store. |
| `tests/engine-manager-0370m65.test.cjs` ("M6.5 shipped engines: trust store, ...") | the trust store has exactly the ids 5.1-rollback, 5.35, 5.36; exactly ONE supported engine ("5.36 is the default") | the ids 5.1-rollback, 5.35, 5.36, 5.37; the supported engines are exactly 5.36 and 5.37 and the newest supported one is 5.37 | Technical: a second supported engine is added on purpose. The rule the old assertion stood for (the default is the newest supported engine, design 2.3) is still asserted, now with two supported engines; every other check of the test (manifests pinned by the trust entries, each manifest valid and agreeing with its entry, the 5.36/5.35/5.1 manifests regenerated byte for byte) is unchanged and now also covers the 5.37 entry. |
| `tests/engine-manager-0370m65.test.cjs` ("M6.5 shipped engines on this computer: ...") | not Windows: 5.35, 5.1, 5.36 are `engine-platform-mismatch` with files verified and never started; Windows: those three usable and the default is 5.36 | the same for 5.37 too (listed; on Linux `engine-platform-mismatch`, files verified, never started); Windows: all four usable and the default is 5.37 | Technical: the newest supported engine is now 5.37. On Linux the outcome (no usable shipped engine, `engine-none-usable`) is unchanged. The Windows branch is NOT RUN here (Windows CI). |

New or extended Milestone 6.6 tests (no earlier expectation):

- `tests/engines-537-0370m66.test.cjs` (new): the bundled folder (files, program SHA-256, manifest = the evidence manifest's program entry
  and engine fields, regenerated by the tool byte for byte, trust entry = pins = bundled bytes, the 6.5 engines unchanged, identity
  record with the SHA-256 of all four Windows programs of the 5.37 build); path and size limits: the 11 files of this package within
  120 characters under the 6.6 top folder `EightMax-Test-Workbench-0.37.0-Milestone-6.6/` and under 100 MiB, and every file of
  `SHA256SUMS.txt` under 100 MiB and within 120 characters under the 6.5 top folder `EightMax-Test-Workbench/` (the count of files
  longer than 120 characters under the 6.6 top folder is only printed as a diagnostic, not judged: the top folder of the 6.6 ZIP is
  an open release decision, `docs/ENGINES-0.37.0-M6.6.md` section 4); 5.37 covers every 5.36 capability; `averageThenCurrent` refused `engine-feature-missing` on 5.36 and on
  the 5.35 / 5.1 built-in legacy profiles (auto falls back to the labelled 6.5 policy), `huSolver` refused on 5.35 / 5.1; selection with
  fake engines (default 5.37, select 5.36 / 5.35 / 5.1, rollback, a rejected 5.37 falls back to 5.36); the launcher identity text names
  EightMax 5.37 build `7f6da16c6019e6a4` as the default and 5.36 when selected; REAL Linux 5.36 + 5.37 builds (default 5.37 verified by
  `--build-id` and `--capabilities`, the Linux evidence manifest regenerated byte for byte, 5.36 selected refuses `averageThenCurrent`
  before training); REAL Windows (bundled 5.37 verifies, is the default, the launcher names it; NOT RUN here, Windows CI only).
- `tests/strategy-store-0370m66.test.cjs` ("M6.6 P REAL Windows: the bundled ... engines"): the bundled 5.37 is proved too (chunked,
  paused + resumed, store-continued, killed + recovered equal to uninterrupted), besides 5.36, 5.35 and 5.1. Windows only: NOT RUN here.


Fix pass of package R-W1 (adversarial review). No threshold, timeout or skip condition changed; no assertion was removed or loosened.

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/engines-537-0370m66.test.cjs` ("5.37 covers every 5.36 capability ...") | `features`, `huSolver`, `protocols` and `verbs` of 5.36 are covered by 5.37 | the same, plus every entry of `limits` (each is a maximum: 5.37's must be at least 5.36's) | Stricter: the engines document claimed the limits were compared, and they were not (review MINOR-5). Today both are equal. |
| `tests/engines-537-0370m66.test.cjs` (new test "every abbreviated SHA-256 in the texts of this package matches a known full SHA-256") | none | every `xxxxxxxx...yyyy` in the package's texts expands to exactly one known full SHA-256 | New check (review MINOR-2 / MINOR-3): two wrong abbreviations had been written. A deliberately wrong one makes it fail. |
| `tests/fixtures/m65/pinned-engines-0370m65.cjs` (pin of `eightmax-5.37`) | manifest SHA-256 `1e92c0d9` (first 8) | manifest SHA-256 `963ead8247efd1b6aa179f45bc6c2494d663b3b49b6332273f5635bef30db3dd` | Technical: the compatibility text of `IDENTITY.json`, `README.txt` and the manifest's `source.releaseTree.resultCompatibility` now names which program each result was measured on (review MINOR-1); the manifest (it lists the two records) was regenerated by the tool, the trust entry merged again; program SHA-256 unchanged. |
| `tests/solver-analysis-ui-0370m66.test.cjs` (package U, "M6.6 U browser (3840 x 2160 ...)", database page after a confirmed remove) | counts the rows of `#sa66-db-table` right after the result text appears | waits until the table shows 2 rows (the page's default timeout), then asserts exactly 2 rows as before | Race in the test, not in the page (review MINOR-7): `dbPrune` writes the result text before `dbRefresh` redraws the table, so an immediate count could see the old table (the intermittent `3 !== 2` of the R-W1 full run 2). The expected count is unchanged; a table that never shows 2 rows still fails. |
## Package R-W2 (Workbench 6.6 release tooling and the final-package CI)

Two new tests, and the changes to existing tests in the table below; no threshold, timeout or skip condition changed, and no assertion
was removed or loosened (the isolation exceptions name single files, each with its own check).

- `tests/release-0370m66.test.cjs` (new): the release record `release-0370-m66.json` (all seven executables byte-identical to
  Milestone 6.5, `src/engine.js` unchanged, the four bundled programs = the pins, 5.37 the default), the change list against the frozen
  6.5 manifest, the evidence-beside split, the ZIP limits of the manifest, the 6.6 launcher and READ-ME, the PC runner
  `tools/m66-0370-tests.cjs`, and the release tool `tools/make-release-0370m66.py`: refusals on small trees, the ZIP built twice
  (byte-identical), every limit, the identity file against the ZIP bytes, `verify`, the combined package and its refusals (a missing
  5.37 document, a build identity of another build, a local path, no `--solver-docs`). The tool tests need Python 3: without it they
  are SKIPPED with that reason (never a pass); in an extracted release ZIP the build tests are SKIPPED (the beside files are not there).
- `tests/ci-drafts-0370m66.test.cjs` (new): static checks of `ci-drafts/windows-0370-m66.yml` and the judges of
  `tools/ci-verdict-0370m66.cjs` on fixtures (cancelled is never PASS, a missing file is NOT RUN, the step timer gives TIMED OUT, the
  5.1 rollback cell accepts only an `engine-*` refusal with exit 1).

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/fixtures/m66/allowed-changes-0370m66.cjs` (`treeProblems`, used by the 6.6 manifest and release tests) | every Milestone 6.5 file is present in the tree (a missing one is a problem) | the same, except a 6.5 file that matches the evidence-beside rule `^evidence/0\.37\.0-m6[56]/.+\.(png\|gz)$`, is named in `evidenceBeside` of `release-0370-m66.json` with its 6.5 SHA-256, and is not listed by the tree's `SHA256SUMS.txt` | One ZIP of the whole payload is 108,883,161 bytes (measured by `tools/make-release-0370m66.py fullsize --commit 492c86b`, Python zlib 1.3; `evidence/0.37.0-m66/release-full-payload-size.json`), over the 100 MiB file limit of GitHub. The 55 screenshots and compressed logs of the 6.5 / 6.6 evidence (14,529,511 bytes; read by no program, test or tool: checked by `tests/release-0370m66.test.cjs`) ship in the separate archive `EightMax-Test-Workbench-0.37.0-Milestone-6.6-evidence-beside.zip` beside the ZIP, with their SHA-256 in `EVIDENCE-BESIDE-SHA256SUMS.txt`; it is extracted into its own folder, never over the Workbench folder. In the development tree nothing changes (every file is present). Any other missing 6.5 file is still a problem. |
| `tests/isolation-0370m65.test.cjs` ("no Milestone 6.4 application file ... refers to the analysis", fake-engine names) | no file outside `tests/`, `docs/`, `evidence/` and `release-0370-m65.json` names the fake engines | the same, and `release-0370-m66.json` is excepted too | The 6.6 release record lists every new file by name (the 6.6 test fixtures included), exactly as the 6.5 record does; only the release tool and the release tests read it. Every other file is still checked. |
| `tests/isolation-0370m65.test.cjs` ("only analysis/mwcli-bridge.cjs starts a process ...") | every new tool except the 6.5 runner starts no process | the same, except the 6.6 PC runner `tools/m66-0370-tests.cjs`, which must pass its own pinned check `runner66ProcessProblems`: `child_process` required once as `cp`, exactly two `cp.spawnSync` calls (`argv[0]` in `runToFiles` and `process.execPath`), every `runToFiles` child is `process.execPath` or `%SystemRoot%\System32\cmd.exe`, no line that names `mwcli` starts anything, no `exec` and no `shell: true` | The 6.6 runner behind `RUN-0370-MILESTONE6.6-TESTS.cmd` runs test suites with the bundled Node.js and, for the compatibility cells, the launchers `ENGINES.cmd` and `RUN-SOLVER-ANALYSIS.cmd` through `cmd.exe /d /c` with fixed arguments (that is what those cells test). A probe confirmed the check rejects `cp.execSync`, a third spawn, `shell: true`, a solver program in `runToFiles`, an alias of `cp` and a destructured `spawn`. Every other new tool must still start no process. |
| `tests/isolation-0370m65.test.cjs` ("... one new launcher") | the new `.cmd` files are `ENGINES.cmd` and `RUN-0370-MILESTONE6.5-TESTS.cmd` (plus `RUN-ENDURANCE-0370M66.cmd`, package E) | the same, plus `RUN-0370-MILESTONE6.6-TESTS.cmd` | The Milestone 6.6 PC test launcher (package R-W2). `tests/release-0370m66.test.cjs` checks it: CRLF, the bundled Node.js only, the 5.37 pin of choice S. |
| `tests/isolation-0370m64.test.cjs` ("the bundled EightMax 5.35 program is exactly the pinned one; no other new program or script type ships ...") | the new `.cmd` files (after the named exceptions) are exactly the three 6.4 launchers; the new `.py` files are the two 6.4 and two 6.5 tools | the same lists, `RUN-0370-MILESTONE6.6-TESTS.cmd` taken out by name and `tools/make-release-0370m66.py` added | The Milestone 6.6 PC test launcher and the 6.6 release tool (package R-W2; the tool runs on the build machine and in CI only, never from a launcher). Found by the R-W2 full run on `a6917ac` (1 failure). |

The top folder of the 6.6 ZIP stays `EightMax-Test-Workbench/` (the 6.5 top folder): with it every entry is at most 120 characters
(the longest is exactly 120); `release-0370-m66.json` `zipLimits.entryPrefix` names it.

### Package R-W2 review fixes

The adversarial review of R-W2 found 1 MAJOR, 4 MINOR and 4 NIT items. The test changes of the fixes; each makes a check stricter or
adds one, none removes or loosens an assertion:

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/release-0370m66.test.cjs` (small-tree refusals, the well-formed tree) | `o.ok` matches `/record\|executables\|solver\|accepted/` | `o.ok` is exactly `accepted` | NIT-6: the old pattern also matched most refusal texts, so a refusal of the well-formed tree could pass. |
| `tests/release-0370m66.test.cjs` (the ZIP twice from this tree) | `verify` of the ZIP and its identity | the same, plus `verify-beside` of the evidence-beside archive: exactly the recorded files and SHA-256s, none in the ZIP, ZIP manifest + beside files = the tree manifest; it must fail on an archive without one file and on an identity with another tree manifest | MINOR-4: nothing checked that the two archives together are the tree. |
| `tests/release-0370m66.test.cjs` (the combined package) | `verify` checks the names of the 5.37 documents | the same, plus each document's SHA-256 against the identity (`identity.solverDocuments`), and a changed SHA-256 in the identity must fail; the READ-ME says to extract the beside archive into its own folder | NIT-8, MAJOR-1. |
| `tests/release-0370m66.test.cjs` (new: "extracted into its own folder ...; the size behind the split is measured") | none | no text of the record, the tool or the 6.6 READ-ME tells users to extract the beside archive over the Workbench folder; `evidence/0.37.0-m66/release-full-payload-size.json` exists, is 100 MiB or more and is the size this document cites | MAJOR-1: extracting it over the Workbench folder makes 55 unlisted files there, so `manifest-0370m66` #1 and the "listed or absent" checks of this file FAIL (by design: the ZIP manifest lists exactly the ZIP). The texts now say to extract it into its own folder. MINOR-5: the size stated before (108,853,976) came from no file and was not that of the committed tree (the review measured 108,878,612 on 5b22011; `fullsize --commit 5b22011` here gives the same 108,878,612). |
| `tests/ci-drafts-0370m66.test.cjs` (the verdict) | a matrix cell file that says PASS is PASS whatever the job result | a matrix cell PASS needs the leg's own end marker `job-end.json` with `cellStep` `success`; `cancelled` there is CANCELLED, another outcome or no marker is FAIL (CANCELLED when the job was cancelled); the fixture writes the marker for the PASS cells | MINOR-2: "a cancelled or timed-out job is never PASS". The matrix job's result is that of all legs (one failed cell makes it `failure`), so each leg is judged by its own marker. |
| `tests/ci-drafts-0370m66.test.cjs` (the suite) | a gate line without `tests.tap` gave NOT RUN | a gate line is a FAIL with its text whether or not a TAP exists | MINOR-3: the reason ("the folder is not clean: ...", "native\\mwcli.exe is not the shipped 5.1 CLI") was lost from the table. |
| `tests/ci-drafts-0370m66.test.cjs` (static) | the package job builds twice and runs `verify` | also `verify-beside` (its failure fails the package item) and `fullsize`; each matrix leg writes `job-end.json` with `judgeExit` before its artifact upload | MINOR-4, MINOR-5, MINOR-2. |

## Release CI round r2 (run 49925284770): `release-consistency` on a machine without Python 3

`tests/release-consistency.test.cjs`, "standalone START.html is exactly what tools/build.py produces from the sources": the
expectation is unchanged (the rebuilt START.html must equal the shipped one byte for byte). Only the environment rule changed:
without Python 3 the test is SKIPPED with "NOT RUN: no Python 3 on this machine" instead of failing with `ENOENT`; with
Python 3 it also accepts the command `python`. Reason: the release CI's clean folder has no Python by design (it checks that the
package needs none), and `tools/build.py` is a build-machine tool, not part of what the package runs (docs/SKIPPED-TESTS-0.37.0-M6.6.md).

## Endurance round e3 (run 49928377328): orphan rule on Windows and process-id reuse

`tests/endurance-0370m65.test.cjs` gains one test (no existing assertion changed). The Windows 1 h run of round e3 ended FAIL on
"no orphan process" with 228 findings, every one a `sleep.exe` of the CI progress heartbeat (Git Bash `sleep 300`): its parent, an
MSYS process that had already exited, held a process id that Windows had earlier given to a console host of the run, and the
harness still listed that id as part of the run's tree. Fix in `tools/endurance-0370m65.cjs` (`winTree`): the time a seen
process of the tree is first found gone is recorded (the time the sample was in hand, so at or after its end); a process created
after that moment is not counted as its child. A real orphan of the run is created while its parent is alive and is still
found (the new test checks both, and fails without the fix). The judged rule itself ("no orphan process after every job and at
the end") is unchanged.

