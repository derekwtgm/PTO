# EightMax 5.36: changed expectations of older tests

Rule (design m65 0.3.5): an older test changes only where 5.36 legitimately adds to a list, and every change is listed
here with its reason. No test, threshold or check was removed, skipped or loosened otherwise.

## The version list (20 files: 19 version lists and one equality)

`source/VERSION` is `5.36`. Each of these tests asserts that the version is one of a fixed list of releases that keep
its behaviour; 5.36 keeps all of it (5.36 changes the engine's table storage and adds three verbs; every format,
state, node output, EV and gain of a training 5.35 completes is byte for byte that of 5.35, proved by the
compatibility suite `source/tests/compat/` and the small-budget tests of `tests/v536.test.js`). The only change in each line is `'5.36'` appended to the list:

- `source/tests/v510.test.js`
- `source/tests/v511.test.js`
- `source/tests/v512.test.js`
- `source/tests/v513.test.js`
- `source/tests/v514.test.js`
- `source/tests/v515.test.js`
- `source/tests/v516.test.js`
- `source/tests/v517.test.js`
- `source/tests/v518.test.js`
- `source/tests/v519.test.js`
- `source/tests/v524.test.js`
- `source/tests/v525.test.js`
- `source/tests/v529.test.js`
- `source/tests/v530.test.js`
- `source/tests/v531.test.js`
- `source/tests/v532.test.js`
- `source/tests/v533.test.js`
- `source/tests/v534.test.js`
- `source/tests/v59.test.js`

One test asserted equality rather than a list:

- `source/tests/v535.test.js` line 39: `assert.equal(VERSION, '5.35')` became
  `assert.ok(['5.35', '5.36'].includes(VERSION))` (comment "5.36: the version is 5.36"). The other assertions of
  that test (the plan of 5.35, its rules, its preconditions) are unchanged.

## Not changed (and therefore a known limitation)

- `source/tests/v520_win.test.js` looks for `validate_windows535.ps1` and falls back to `'535'`: unchanged; 5.36 adds
  no Windows validation script (Windows CI belongs to the release package).
- `source/tests/v525.test.js` line 110 reads `tools/kit525/common.ps1`, whose accepted versions end at 5.35: the kit
  is shipped unchanged, so the 5.25 PC kit does not accept a 5.36 build. The test is unchanged and keeps checking the
  kit's bytes.

## `source/tests/v523.test.js`: the stop of a memory-limited training (2 tests)

The four studies of measurement B (`tools/kit523/specs`) train with `--memory523 memory=48` until the budget stops
them, and `validation/5.23/windows/data523.json` records the state each stop leaves. In 5.35 the stop came when a
table's vector had to hold its old and new block at once. 5.36's reserved tables grow without that copy, so three of
the four studies train further before the budget stops them (this run: turn8-all-rbes 17 -> 35 updates,
river8-all-default 17,145 -> 34,894, river8-all-rbes 30 -> 60; turn8-all-default stays at 9,833 with the recorded
state). Design 2.1 names this as the only allowed difference from 5.35.

* `5.23 G1`: each study now runs twice. With `EIGHTMAX_RESERVED_TABLES=0` (the 5.35 vector tables) the saved state,
  its update count and the `--monitor` state are checked against `data523.json` byte for byte, exactly as before.
  With the default reserved tables the run must stop at the memory budget (`stop.reason`, `limitReached`) after at
  least the recorded number of updates; its state must be the state of a `--memory523` run of exactly that many
  updates at 1024 MiB that the budget does not stop (vector tables: the allowed difference of design 2.1, review
  finding S-R3); and `--monitor` must write the same state as `--memory523`.
* `5.23 the studies of measurement B ... the reference file holds the Linux states`: `tools/windows523_data.js
  --check` runs with `EIGHTMAX_RESERVED_TABLES=0`, so it still checks that `data523.json` holds what the Linux mwcli
  writes with the vector tables. The tool and the data file are unchanged.

Checked before the change (`validation/5.36/S/regression/m523-compare.txt`): 5.36 with `EIGHTMAX_RESERVED_TABLES=0` and
5.35 both write the four recorded states with the recorded update counts.

Limitation: the 5.23 PC kit (`tools/kit523`, Windows section "5.23") compares a 5.36 run in the default mode with
`data523.json` and would see the three new states. The kit is unchanged; it is not a 5.36 measurement.

## `source/tests/v536.test.js`: `--hardware` (package S3, 1 test)

The test "5.36 --hardware" (renamed from "the heuristic of SOLVER-API-1.0.md" to "the measured rule v2 of
SOLVER-API-1.0.md") checks the recommendation against the numbers `--hardware` reports. The product changed: review
finding S-R4 of package S (the heuristic was provisional, with no measurement behind it) is closed by the measured rule v2
of the Workbench's package M (SOLVER-API-1.0.md 3.2).

* Old expectation: `recommended` = `{threadsShared: 1, threadsDeal: min(L, 8), batchDeals: 8, memoryMiB:
  floor(min(A * 0.5, 16384))}`; `basis` matches `Heuristic only, never applied by the engine` and `The Workbench decides`.
* New expectation: `recommended` = `{threadsShared: 1, threadsDeal: min(L, 2), batchDeals: 8, memoryMiB:
  floor(min(A * 0.5, 16384))}` (only `threadsDeal` changed) with its keys in the same order; `basis` begins with
  `Measured rule v2 (EightMax Test Workbench 0.37.0 M6.5 package M), advice only, never applied by the engine: `, names
  the shared-stream rule, both measured points with machine, engine, deals, runs and load evidence (`2 threads 1.641x
  (i7-13700F PC ...`, `2 threads 1.523x (Xeon development machine ...`), the result `threadsDeal = min(2,
  logicalProcessors); batchDeals 8; memoryMiB min(availableMemoryMiB * 0.5, 16384).`, the provisional status (`Provisional
  until the PC thread sweep (RUN-0370-MILESTONE6.5-TESTS.cmd choice T: ...`), ends with `The Workbench decides the budgets
  it uses.` and no longer contains `Heuristic only`.
* Why: 2 threads is the only measured useful thread count for the deal stream (PC 1.641x, Linux 1.523x; 4 requested
  threads ran on 2 under the engine's automatic choice); the rule recommends no count that was never measured.
* Unchanged: the format, the six top-level keys and their order, the processor and memory checks against the operating
  system. The line is marked in the test with the comment "5.36 S3 (review finding S-R4; TEST-EXPECTATION-CHANGES-5.36.md)".

## `source/tests/v510.test.js`: the processing-modes test with rbes and the CUDA test double (package S4, 1 test)

The test "5.10 processing modes: rbes beside the CUDA scoring route (simulated driver): CPU Only, Automatic, Hybrid and
GPU-Preferred write one state; the driver is opened when it is for the default trainer and nothing leaks" trains the
same spec with the default trainer (external sampling) and with rbes, each in its own mwcli process, in the four
processing modes, with the simulated CUDA driver of `tests/cuda_driver_fixture.cpp`. Only the scheduling-decision
check changed; everything else of the test (one state per mode, rbes's state differs from the default trainer's, the
driver loaded for rbes exactly when for the default trainer, one `cuInit`, nothing leaked, Automatic not opening CUDA
for a small job, Hybrid and GPU-Preferred opening it) is unchanged.

* Old expectation (5.10 to 5.36 build `d8f1e24abf9235f4`, line 264): in every mode the two trainers report the same
  `scheduling.decision`.
* New expectation: CPU Only and Automatic: the same decision for both trainers, as before (these decisions are not
  measured: "CPU Only requested", and Automatic's projected scoring time is far below its 0.5 s threshold).
  Hybrid and GPU-Preferred, for each trainer separately (`measuredDecision`): exactly one calibration with the reason
  "first measurement in this job"; positive measured `cpuScoreProbeSeconds` and `bestDeviceScoreSeconds`; the decision
  is the device route ("Hybrid" resp. "CUDA") or "CPU after measuring CUDA"; the reason text has the calibration
  format; and the decision is the one the scheduler's rule gives for that process's OWN measured values (a device route
  exactly when it needs under 0.9 of the CPU time; not decided inside +-1e-7 s of the crossover, because the values are
  printed with 7 decimals). Between the trainers: equal `calibrationsThisCall`, `batchesScored`, `batchUnitsMin`,
  `batchUnitsMax`, `calibrationReusesThisCall` and `cudaOpenedThisCall`. And the trainer equality where the costs
  decide it: both trainers run Hybrid and GPU-Preferred again with the test-only costs of `v51` (`EM_TEST_CPU_SCORE_NS
  = 50000`, 50 us per scored deal on the CPU: both must choose "Hybrid" / "CUDA"; `EM_FIXTURE_LAUNCH_US = 20000`, 20 ms
  per device launch: both must choose "CPU after measuring CUDA"); each of these runs also passes `measuredDecision`
  and writes the CPU Only state.
* Why: the Hybrid / GPU-Preferred decision is a measurement (`native/score_schedule.hpp`: one CPU sample of the first
  64-deal batch, one sample per device route, a route is chosen if it needs under `crossover` = 0.90 of the CPU time;
  the other 11 batches reuse it). With the test double the device route costs about the same as the CPU (CPU about
  9 to 11 us, Hybrid route about 14 us, GPU route about 24 us), so one stall in either process's ~10 us CPU window flips
  that process's decision; two processes measure separately, and nothing in the design promises that they agree
  (TRAINING-ENGINE-5.10.md, RELEASE-5.0.md / 5.1.md / 5.10.md promise one state per mode and the unchanged scheduler).
  The scheduler, its caller (`mw_es_impl.hpp`), the test double, the fixture and this test are identical in 5.35;
  the failure is recorded in VALIDATION-5.18.md, VALIDATION-5.19.md and VALIDATION-5.35.md.
* Evidence (`validation/5.36/S4/v510/`, README.txt there; 4 logical processors, shared machine, load averages in the
  records):
  * Rates of the old check. A driver that runs exactly the test's 8 trainings (same spec, arguments, environment and
    order), 5.36 (`d8f1e24abf9235f4`) and 5.35 (`2e68f567199245a4`, rebuilt byte for byte from the 5.35 source)
    alternating: without added load the old check would fail in 6 of 40 iterations (5.36) and 2 of 40 (5.35); under 4
    busy loops in 5 of 30 (5.36) and 8 of 30 (5.35); a second pair of series with 5.36 only: 2 of 30 without and 6 of 30
    with the busy loops. The real test (`node --test`, name pattern), 30 runs each, alternating: 5.36 30 of 30 passed,
    5.35 28 of 30 (one Hybrid, one GPU-Preferred mismatch). The verifier's own driver: 5.36 1 of 30, 5.35 3 of 30.
    5.36 against 5.35 is not significantly different (Fisher p = 0.26 for 6/40 vs 2/40; p = 0.61 for 1/30 vs 3/30).
    In the 5.36 regression records: the full run of the S3 fix pass failed this test, and it failed 2 times in 13
    runs there (`validation/5.36/S3/fix/regression/`), as in two earlier 5.36 runs.
  * The rule holds in every run: in all 1,040 calibrated Hybrid / GPU-Preferred trainings of the driver series, and in
    all 60 iterations of the verifier's driver, the reported decision is the rule applied to that process's own
    measured values (0 violations); every one made exactly 1 calibration (11 reuses) and every state equals CPU Only.
  * Mutant: a scheduler with a broken comparison (`elapsed<best*2.5 && elapsed<cpuSeconds*2.0` instead of
    `elapsed<best && elapsed<cpuSeconds*crossover`, scratch build only, `diffs/mutation-score_schedule.diff`): the old
    test passed 5 of 5, the new test failed 5 of 5 ("the decision the scheduler must make for CPU ... s, device ... s").
  * The new test on a scratch copy before it was applied: 30 of 30 passed without added load and 30 of 30 under 4 busy
    loops (load average 1.02 to 5.22) with the 5.36 mwcli, 10 of 10 with the 5.35 mwcli; the verifier 10 of 10. In this
    tree (build `7f8469d8a33cab7f`, records `validation/5.36/S4/`, README.txt there): the full regression suite with
    the host tests (2026-12-15, load average 0.12 at the start, 3.74 at the end) 1033 tests, PASS 995, FAIL 0, SKIPPED
    38, this test PASS and every other test in the class of the S3 runs (`regression/`); then this test alone 30 of 30
    passed (`v510-30.log`, load average 2.6 to 3.7). A first start of that regression run was cut off by a worker
    restart after 582 tests (kept labelled in `regression-interrupted-20261213/`, not counted).
  * Windows: the CI's test-double DLL is built from the same `tests/cuda_driver_fixture.cpp`, which reads
    `EM_FIXTURE_LAUNCH_US` with `std::getenv` and has no `#if`; `EM_TEST_CPU_SCORE_NS` is read in
    `native/score_schedule.hpp` (no `#if`) and is in `mwcli.exe`; a mingw build of the DLL contains the variable name
    (`v510/windows-preconditions.txt`). So no Windows skip of the forced-cost check is needed. The test was not run
    on Windows (no Windows machine here).
* Not changed: the test was never in `source/tests/load_sensitive.json` and is not added to it; no assertion was
  dropped without the checks above replacing it. The product (`score_schedule.hpp`) is unchanged; taking the minimum
  of several samples would make a disagreement rarer (0 of 60 in a scratch build) but not impossible, and it would
  change the decision on real GPUs, so it is left for a later release with a GPU revalidation.
