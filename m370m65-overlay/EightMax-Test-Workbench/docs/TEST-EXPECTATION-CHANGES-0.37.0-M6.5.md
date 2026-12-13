# 0.37.0 Milestone 6.5 - test expectation changes

This lists every expectation of an earlier test that changed in Milestone 6.5, why it changed, and what still holds. No test was
disabled, skipped or removed, and no acceptance threshold changed. Every changed line carries the comment
`// 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)`.

Milestone 6.5 changes no gameplay, capture, recognition, input, simulator or desktop-host module and rebuilds no executable.
`tests/isolation-0370m65.test.cjs` proves this against the frozen Milestone 6.4 manifest
`evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt` (SHA-256 `e1de5c74...9ad4`, the `SHA256SUMS.txt` of the 6.4 baseline).

## Package W (engine architecture): changes caused only by what Milestone 6.5 adds

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/isolation-0370m64.test.cjs` (no other new program or script type ships) | the only new program or script since 6.3 is `solvers/eightmax-5.35/mwcli.exe`; the new `.cmd` files are exactly the three 6.4 launchers | the same, and additionally accepted: (a) the fake engines `tests/fixtures/m65/fake-engines/<name>.sh`, which must be POSIX shell scripts (`#!/bin/sh`); (b) the Windows fake engine `tests/fixtures/m65/fake-engines/win/fake-engine.exe` with the SHA-256 pinned in `tests/fixtures/m65/pinned-engines-0370m65.cjs` (`c15d06fc...b35c`); (c) a program in `solvers/<id>/` whose path and SHA-256 are pinned IN THE TESTS (`tests/fixtures/m65/pinned-engines-0370m65.cjs`; a trust store entry alone is not enough, because the trust store and the manifests are data files that the shipped tools write); (d) the launcher `ENGINES.cmd` | Design 2.5 requires fake engines (shell scripts on Linux, a tiny C console program for Windows) for the negative cases. They are test fixtures, never a solver; `tests/isolation-0370m65.test.cjs` checks that nothing outside `tests/` names them and that the shipped trust store trusts no fake build. Design 2.3 adds engines as data files: a program is accepted only if it is pinned in the tests. Today that is the 5.35 program alone; EightMax 5.36 is added to the pins (engineId, manifest SHA-256, program path and SHA-256) from its release record when `solvers/eightmax-5.36/` is filled. `ENGINES.cmd` is the 6.5 engine launcher (design W item 4), checked by the 6.5 isolation test (ASCII, CRLF, bundled node, starts no solver itself). |
| `tests/isolation-0370m4.test.cjs` (no other engine program is in the package) | the only `.exe` files are the 5.1 engine, node, the five desktop programs and the pinned 5.35 solver | the same, plus `tests/fixtures/m65/fake-engines/win/fake-engine.exe` and a `solvers/<id>/` program, each only with the path and SHA-256 pinned in `tests/fixtures/m65/pinned-engines-0370m65.cjs` | the same reasons as above. EightMax 5.24 and 5.25 are still not shipped, and every other program is still refused. |
| `tests/release-0370m64.test.cjs` (nothing else in `solvers/`) | `solvers/` holds only the 5.35 files named by `IDENTITY.json`, `IDENTITY.json` and `README.txt` | the same, plus `solvers/TRUSTED-ENGINES.json` and, for each entry of that trust store, its `ENGINE-MANIFEST.json` (SHA-256 must equal the entry) and exactly the files the manifest lists (each SHA-256 checked); every trust store entry must be an engine pinned in `tests/fixtures/m65/pinned-engines-0370m65.cjs` (engineId, manifest SHA-256, program SHA-256) | Design 2.3: the trust store and one manifest per engine folder. The 5.1 rollback folder `solvers/eightmax-5.1-rollback/` holds only its manifest and a README; its program stays `native/mwcli.exe`, byte-identical. |
| `tests/solver-identity-0370m64.test.cjs` (the 5.35 folder holds nothing else) | `solvers/eightmax-5.35/` holds exactly the 16 pinned bundled files plus `IDENTITY.json` and `README.txt` | the same, plus `ENGINE-MANIFEST.json`, accepted only if its SHA-256 equals the `eightmax-5.35` entry of the shipped trust store and it lists exactly the other files of the folder with their SHA-256 | Design 2.3: each engine folder holds its manifest. The pinned files, their SHA-256 and the single `mwcli.exe` are checked exactly as before. |

## Package T (postflop routes, linked analysis): changes caused only by what Milestone 6.5 adds

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/isolation-0370m64.test.cjs` (no other new program or script type ships: the new `.py` files) | the new Python files since 6.3 are exactly `tools/make-release-0370m64.py` and `tools/standalone-spec-0370m64.py` | the same, plus `tools/standalone-spec-0370m65.py` | The task requires an independent Python reconstruction of the postflop root (package T, item 3), compared with `src/solver-translate-536.js` on every cell by `tests/solver-translate-0370m65.test.cjs`. It reads a recorded-hand file and prints JSON; it imports only the Python standard library (`argparse`, `json`, `sys`) and starts no process. Every other program or script type is still refused. |
| `tests/isolation-0370m65.test.cjs` (no 6.4 application file names the analysis or a 6.5 name) | the list of 6.5 names | the same list, extended (stricter) with `linked-analyzer`, `analyzeLinked`, `analyze536`, `translate536`, `analyze-hand-0370m65`, `standalone-spec-0370m65`, `hu-dcfr`, `mw-mccfr-postflop` | covers the package T modules. `solver-translate-536` itself is not a mark: `tools/build.py` (a 6.4 file) names it to build `START.html`, exactly as it names `solver-translate-535.js`, and `dashboard.html` loads it (required by the 6.4 isolation test for every new browser module). |

Fix pass (review findings W-4, W-8): the pins of the programs moved from the trust store into the tests (above), and the Windows
fake engine was rebuilt (its hang mode now starts a child copy of itself, so a Windows run proves the process-tree kill); its new
SHA-256 `c15d06fc370d2ec95795c2aeff64788ea65729ea7bd3ca92792e4725744cb35c` (reproducible: the same bytes from two builds) is pinned in
`tests/fixtures/m65/pinned-engines-0370m65.cjs`, which every test that accepts it reads.

## Package Q (accuracy, reference games): changes caused only by what Milestone 6.5 adds

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/isolation-0370m65.test.cjs` (no 6.4 application file names the analysis or a 6.5 name) | the list of 6.5 names of packages W and T | the same list, extended (stricter) with `quality.cjs`, `convergence-0370m65`, `reference-games-0370m65` | covers the package Q modules `analysis/quality.cjs`, `tools/convergence-0370m65.cjs` and `tools/reference-games-0370m65.cjs`: no gameplay, capture or 6.4 application file may refer to them. Nothing was relaxed. |

Package Q fix pass (review findings Q-1 .. Q-9): one assertion of the package's own new test `tests/convergence-0370m65.test.cjs`
("seed and budget stability cover the hand rows ...") changed because the DEFAULT stability rows became stricter: with the default
(every reached hand row) a non-hero hand's budget move now FAILs `budget-stability` where the earlier default (hero row only) gave
PASS, and the same cell without a hero now FAILs `seed-stability` where it gave PASS. The two old PASS expectations are kept and
asserted with the explicit opt-in `stabilityRows: 'hero'`; the error text for an unknown mode names `reached, hero or all`. The
expected classes are only ever stricter. The recorded engine-output fixtures were regenerated with one thread (identical except
thread fields and timings). Nothing was relaxed or removed.

Package Q changes no other expectation. Its new tests (`tests/quality-0370m65.test.cjs`, `tests/reference-games-0370m65.test.cjs`,
`tests/convergence-0370m65.test.cjs`) are additions; the real-engine tests in `tests/convergence-0370m65.test.cjs` skip without
`EIGHTMAX_M65_MWCLI` / `EIGHTMAX_M64_MWCLI` (and `EIGHTMAX_M65_HU` for the DCFR part).

## Package C (coverage, 62-decision study, quality integration Q-4): one changed expectation (fix pass C-R2)

Package C's tests are additions: `tests/coverage-matrix-0370m65.test.cjs`, `tests/solver-coverage-0370m65.test.cjs`,
`tests/decisions62-0370m65.test.cjs` and `tests/linked-quality-0370m65.test.cjs` (the real-engine tests skip without
`EIGHTMAX_M65_MWCLI`). The Q-4 integration in `analysis/linked-analyzer.cjs` attaches to every result of `analyzeLinked`
`coverage.quality.checks`, `qualityClass`, `qualityClassification` and `gate` (the one-run checks of `analysis/quality.cjs`). The hook
`onEngineOutputs` of `analysis/analyzer.cjs` is new and optional; with no hook nothing changes.

**Changed: the default quality gate is `enforce`** (review finding C-R2; design 3.4: a failed quality check makes the result
`insufficiently-trained`). Before the fix pass the default was `record` (warning `quality-check-failed` only), which let a result whose
checks failed reach the user as `approximate`. With the default `enforce`, the real 20,000-deal runs of package T's linked tests fail
ev-ci95 (1.0 to 1.1 bb against 2 % of the pot, measured with 5.36 `ef359583d4288fdc`) and are refused.

What changed in `tests/linked-analysis-0370m65.test.cjs` (package T's file; real-engine tests only, skipped without an engine):

- `linkedFlop` (`REAL 5.35 / 5.36 linked preflop -> flop`) and the override run `o` of
  `REAL heads-up turn with the MCCFR fallback` now pass `qualityGate: 'record'` explicitly and assert
  `coverage.quality.gate === 'record'`; `linkedFlop` also asserts that a failed check is reported with `quality-check-failed`.
- Why: these tests check the linked route itself (stages, ranges, state SHA-256, the range-fallback override) at a budget chosen for
  test time, not the quality of the numbers. The quality outcome at that budget is now tested in
  `tests/linked-quality-0370m65.test.cjs`, which asserts that the same real run is `insufficiently-trained` under `enforce` and under
  the default. Every package T assertion of the two tests is unchanged; nothing was relaxed. The refusal part of the heads-up turn test
  (first run, default options) is unchanged and still expects `insufficiently-trained`.
- `tools/analyze-hand-0370m65.cjs` gains `--quality-gate enforce|record` (default: the analyzer default, `enforce`).

Package C's own tests were updated with its tools in the same fix pass (new report fields `usableWithQuality`, `gate`, `trainings`,
`analysisWallSeconds`, `notRun`, `defaultPath`); those are package C's own new 6.5 tests, not earlier expectations.

## Package M (threads, memory, GPU, hardware rule): changes caused only by what Milestone 6.5 adds

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/runner-0370m65.test.cjs` (the tools of other packages are TODO-MERGE) | every entry of `TOOLS` in `tools/m65-0370-tests.cjs` has `todoMerge: true` | `threads` (choice T, `tools/thread-sweep-0370m65.cjs`) and `gpu` (choice G, `tools/gpu-bench-0370m65.cjs`) have `todoMerge: false` and their tool files must exist; `endurance8` (package E) is still `todoMerge: true` | Package M delivered both tools and confirmed the runner's arguments: the thread sweep accepts `--threads 1,2,4,6,8,12,16,24 --out DIR` (checked by `tests/performance-0370m65.test.cjs`), the GPU bench runs with no argument but `--out DIR`. The arguments asserted by the test (`['--threads', '1,2,4,6,8,12,16,24']`, `['--hours', '8']`) are unchanged, and the NOT RUN path for a missing tool is still exercised with the endurance entry. Nothing was relaxed. |

Package M changes no other expectation. `analysis/service-0370m65.cjs` (package U) gains the measured recommendation
(`analysis/hardware-rule-0370m65.cjs`, pure function `hardwareRecommendation`) next to the engine's own suggestion
(`engineRecommendation`); `analysis/service.cjs` passes `cfg.hardwareLimits` to it and `tools/solver-analysis-0370m64.cjs serve`
gains `--hw-max-threads` / `--hw-mem-cap-mib` (fix pass, review finding M1-R4; both files are listed with this reason in
`tests/fixtures/m65/allowed-changes-0370m65.cjs`). No package U assertion was changed. In the fix pass the package U test that needs
no listener ("jobs (gated engine manager)") was run and passes; the two package U tests that listen on 127.0.0.1 were NOT RUN by
package M (this round allows no listener); their one recommendation assertion (`recommendation.source` matches "no engine
recommendation" when the engine refuses `--hardware`) is what `hardwareRecommendation` returns without an engine answer (checked in
`tests/performance-0370m65.test.cjs`). The capped values 1 and 2048 are asserted by the gated test that was run.
The new test `tests/performance-0370m65.test.cjs` is an addition; its real-engine parts skip without `EIGHTMAX_M65_MWCLI`.

## What still holds

- Gameplay never uses a solver. `nativeDecisionExecution` is false in every layer, and the analysis result format carries
  `gtoClaim: false` and `accuracyVerified: false` (checked again by `tests/isolation-0370m65.test.cjs` for every new 6.5 file).
- Only `analysis/mwcli-bridge.cjs` starts a solver process. The engine manager starts engines only through bridge instances, and the
  6.5 tools start nothing.
- The 6.4 verb list of the bridge (`VERBS`) and the 6.4 entry points `createAnalyzer`, `analyze` and `createService` are unchanged.
  The 6.5 additions are separate (`VERBS_65`, `createAnalyzer65`, `analyze65`, `createService65`).
- `native/mwcli.exe` (EightMax 5.1) and every file of `solvers/eightmax-5.35/` from Milestone 6.4 are byte-identical.

## Package R (release engineering): changes caused only by what Milestone 6.5 adds or moves

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/engine-inspector-0370m4.test.cjs`, `tests/engine-separation-0370m1.test.cjs` (the EightMax 5.24 identity-only engine fixture) | the folder `examples/engine-fixtures/engine-folders/eightmax-5.24-repository-identity-only/` | the same folder renamed `examples/engine-fixtures/engine-folders/eightmax-5.24-repo/`; its file is byte-identical | Every ZIP entry is at most 120 characters with the top folder `EightMax-Test-Workbench/` (the 6.4 ZIP had entries of up to 178 characters, which broke Windows Explorer extraction into a deep folder: "Error 0x80010135: Path too long"). The identity file inside the folder was 126 characters. Every assertion on the fixture (the inspector refuses it, the engine stays separate) is unchanged. |
| `tests/isolation-0370m64.test.cjs` and `tests/isolation-0370m65.test.cjs` (new files since 6.3 / 6.4) | a file not listed in the 6.3 (6.4) manifest is new | the same, except a file Milestone 6.5 moved byte for byte to keep the 120-character limit: it is that same old file. Accepted only through `tests/fixtures/m65/relocated-0370m65.cjs`: the original is listed in the manifest the test compares with, with exactly the SHA-256 the mapping `evidence/RELOCATED-PATHS-0370m65.json` records; the moved file has that SHA-256; the original path is gone; the new path lies under `evidence/0.36.2-m3/relocated/` (or the renamed fixture folder) | 61 files of the 0.36.2 Milestone 3 Windows CI evidence (six `EightMaxWorkbench.exe` cache copies among them) and the 5.24 fixture were longer than 120 characters. Without this rule the moved 6.3 evidence programs would count as new programs. A changed byte, an unknown path or a file that is merely listed stays "new" and is refused as before. |
| `tests/isolation-0370m64.test.cjs` (new `.cmd` and `.py` files since 6.3) | the new launchers are the three 6.4 launchers (plus `ENGINES.cmd`); the new Python files are the two 6.4 tools and `tools/standalone-spec-0370m65.py` | the same, plus `RUN-0370-MILESTONE6.5-TESTS.cmd` and `tools/make-release-0370m65.py` | The Milestone 6.5 PC launcher and the 6.5 release tool (package R). The release tool runs on the build machine and in CI only; no launcher starts Python. The launcher is checked by `tests/isolation-0370m65.test.cjs` and `tests/runner-0370m65.test.cjs`. |
| `tests/isolation-0370m65.test.cjs` (the 6.5 tools start no process; the only new launcher is `ENGINES.cmd`; nothing outside `tests/` names the fake engines) | no new `tools/*.cjs` contains `child_process`; the new `.cmd` files are exactly `ENGINES.cmd`; no `.json` outside `tests/`, `docs/`, `evidence/` names `fake-engines` | the same, except: (a) the 6.5 test runner `tools/m65-0370-tests.cjs` may start processes, and the test pins how (fix pass, review finding R-7: every `child_process` function counts - spawn, spawnSync, execFile, execFileSync, fork, exec, execSync, destructured, aliased or through another require - and `child_process` is required exactly once, as `cp`, used only as `cp.spawn(` / `cp.spawnSync(`): exactly three process calls (two with the argument list the runner builds from `process.execPath`, the bundled Node.js; one for the informational Python probe `py -3 --version` / `python --version`), every child of `runChildToFile` is `process.execPath`, the 6.4 runner is started with the bundled Node.js, it names a solver program only to check the SHA-256 of EightMax 5.1, never a shell; (b) `RUN-0370-MILESTONE6.5-TESTS.cmd` is also new: ASCII, CRLF, the bundled node with the 6.5 runner, and the only programs it names are `runtime\node\node.exe` and `solvers\eightmax-5.36\mwcli.exe` (its standalone check, like the 6.4 `STANDALONE-SOLVER-CHECK.cmd`), started only as `"%EM_EXE%"` after its SHA-256 check; (c) the release record `release-0370-m65.json` may name the fake engines | (a) A test runner must start the suites and tools, as the 6.4 runner `tools/m64-0370-tests.cjs` does; solver engines are still started only by the tools it runs, through `analysis/mwcli-bridge.cjs`. (b) The task's PC launcher (thread sweep, GPU benchmark, 8 h endurance, 4K UI, standalone 5.36 and 5.35, engine install and rollback). (c) The release record lists every new file of the package by name, test fixtures included (`tests/release-0370m65.test.cjs` requires this); it is read only by the release tool and the release tests, never by the engine manager. |
| `tests/release-0370m64.test.cjs` (every 6.3 file present; every new file named by the 6.4 record) | read the Milestone 6.4 payload from the working tree and from `SHA256SUMS.txt` | read it from the frozen Milestone 6.4 manifest `evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt` (SHA-256 pinned in the test: `e1de5c74...9ad4`, the `SHA256SUMS.txt` of the 6.4 ZIP) | This test proves what the Milestone 6.4 release changed against 6.3. The working tree is now Milestone 6.5: its `SHA256SUMS.txt` lists the 6.5 files and the moved evidence, which the 6.4 record cannot name. Every comparison (no 6.3 file removed, only the named files changed, the record lists exactly the changes, every new file named) is unchanged and now made on the exact 6.4 payload. In addition (fix pass, review finding R-1) the test still checks the WORKING TREE: every Milestone 6.3 file is as in Milestone 6.4, moved byte for byte by the relocation, or a Milestone 6.5 change allowed by the hand-written list `tests/fixtures/m65/allowed-changes-0370m65.cjs` (a test: named here and marked). The 6.5 tree is checked against the 6.4 manifest by `tests/release-0370m65.test.cjs` with the same list. |
| `tests/host-slots-0370m62.test.cjs` (Mono: eight slots held, a request is refused host-busy) | the desktop host is started once; the test waits up to 20 s for its ready file | the test first takes a cross-process lock on the desktop host port 48713 (`tests/host-port-lock-0370m65.cjs`, bounded wait 150 s; without it: NOT RUN, never a pass); Xvfb is started with `-displayfd` and the test waits until it is ready; the host's stderr is kept; the test waits up to 60 s for the ready file OR the end of the host, and a host that ended because the port was taken is started again (at most 3 starts) once the port is free; a host still running without a ready file after 60 s fails as a slow start, any other early end fails at once with the host's own message; the time to ready and the start count are reported as test diagnostics; every wait is bounded and the test timeout (630 s) is derived from the bounds, so the worst case ends with the test's own reason | The cause of the intermittent failure (Milestone 6.4 CI `m64-0370-results` release run 5, `linux` job: the `until` at line 156 timed out after 20 s in both trees, while the same test passed alone in 2.8 s; also 6.2 RC1 and 6.3) was NEVER OBSERVED: the old test discarded the host's stderr. HYPOTHESIS: under `--test-concurrency=4` three test files bind the fixed port 48713 (this one, `tests/windows-repairs-028.test.cjs` with four host starts and the protocol harness, and `tests/http-029.test.cjs` with the corpus replay), and another file's host took the port between this test's free-port check and its own start (the desktop host then prints "Port 48713 on 127.0.0.1 is already in use" and exits 1). The other candidate is a slow start under load, which the 60 s bound alone could hide; therefore the test now reports the time to ready and the host's message, which tells the two apart. The lock serialises the three users of the port. Every assertion is unchanged, including `busyMs >= 240 && busyMs < 2000`. STATUS: NOT RUN - Mono, Xvfb and pwsh are not installed on the development machine; the repair counts as verified only after a Mono or CI run has logged the host's stderr and its time to ready. |
| `tests/windows-repairs-028.test.cjs`, `tests/http-029.test.cjs` (Mono host and protocol tests on port 48713) | the host or the harness binds 48713 directly | the same, inside the port lock (`acquire` / `acquireSync`, released in `finally`); test timeouts raised by the bounded lock wait (150 s plus the old bound) | the same hypothesis: they are the other users of the fixed port (NOT RUN here: Mono is not installed). Nothing they check changed. `tests/host-port-lock-0370m65.test.cjs` checks the lock (four processes never overlap; a dead holder is taken over; the wait is bounded) and that every Mono test file that names 48713 uses it. |

Fixes in Milestone 6.4 tools (not test expectations; listed here because the tests below check them):
- `tools/standalone-run-0370m64.cjs`: the Python launcher `py.exe` answers "No installed Python found!" with exit 112 on a PC
  without Python (the operator PC); Milestone 6.4 reported that as a failed reference spec. Exit 112 or that text, the Windows Store
  alias (exit 9009, "Python was not found") and a missing program now all mean "Python not installed", and the run uses the committed
  reference spec (bundled) instead. `tools/first-integration-0370m64.cjs` shows that reason. An installed but unusable interpreter
  (Python 2, a failing or hanging `--version`) is NOT "not installed": it is reported "Python present but unusable" and the run fails,
  as in Milestone 6.4; only `--spec-from committed` uses the committed reference then (fix pass, review finding R-5). Checked by
  `tests/python-detect-0370m65.test.cjs` with fake `py` and `python2` programs.

## The Milestone 6.5 release manifest (package R)

`SHA256SUMS.txt` is the Milestone 6.5 manifest, written by `tools/make-release-0370m65.py manifest` after `record` wrote the computed
parts of `release-0370-m65.json` (executables identical to 6.4, the trusted and pinned solver programs, the changed, new, relocated and
removed files against the frozen 6.4 manifest). The 7 tests that failed while it was still the 6.4 manifest (`release-033`,
`release-0362m3`, `release-integrity-0362m31` and the runner startup tests of `release-0370m3`, `-m4`, `-m5`, `-m6`) were not changed: they
pass because the manifest now lists the 6.5 payload. When another package adds or changes a file, run `record` and `manifest` again
(the main thread does this at the merge). That alone is NOT enough for a change of a Milestone 6.3 or 6.4 file (fix pass, review
finding R-1): `record` writes `changedModules` from the same difference the test computes, so the tests compare the difference with the
HAND-WRITTEN list `tests/fixtures/m65/allowed-changes-0370m65.cjs` (each source with its reason; a test must be named in this document
and carry the marker comment). An unlisted change, a stale entry, a gameplay file or a change of `src/solver-translate-535.js` (pinned
to its 6.4 SHA-256, design section 3) fails `tests/release-0370m65.test.cjs` and `tests/release-0370m64.test.cjs`.

## The real heads-up tests of the linked analysis with the S2 engine (integration)

`tests/linked-analysis-0370m65.test.cjs` was written while 5.36 had no heads-up solver. With the S2 build (`capabilities.huSolver`)
two of its REAL tests failed, both because of the test set-up, not the analyzer:

- "REAL heads-up turn with the MCCFR fallback" used 5.36 when 5.35 was not set. `huFallback: 'mw-mccfr'` applies only to an engine
  without `huSolver` (design 3.2), so with S2 the stage went to DCFR and the `mw-route-for-heads-up` assertion failed. The test now
  runs on the pinned 5.35 (or a 5.36 without `huSolver`) and skips with that reason otherwise. Its assertions are unchanged; it passes
  on the pinned 5.35. A new test checks the other side: with an engine that lists `huSolver`, `huFallback: 'mw-mccfr'` is not taken,
  the heads-up turn is solved by DCFR and no `mw-route-for-heads-up` warning is given.
- "REAL heads-up DCFR linked preflop -> flop" ran at 2048 MiB. The engine estimates the flop solve of `bb-vs-co-2.5` at about 2229 MiB
  and refuses before allocating, which is its correct answer at 2048. The test now gives this stage 3072 MiB (`HU_MEM`); its assertions
  are unchanged. The refusal itself stays tested in the solver's S2 suite.

Measured on Linux (S2 build `5a3e3ca9760c913f`, pinned 5.35): 4 of 4 pass; the DCFR test takes about 364 s with 2 threads.

## Windows CI round 1 (run 49074292281): the strategy store on Windows

The first Windows run of the 6.5 tests failed 13 tests of `tests/strategy-store-0370m65.test.cjs`. Two causes:

- **Product defect (fixed, no test changed for it).** `analysis/training-runner.cjs` flushed a new checkpoint with `fsync` on a
  read-only handle. Windows (`FlushFileBuffers`) needs write access, so every training run on Windows failed with
  `run-io-error: EPERM ... fsync` before its first chunk was stored. `fsyncFile` of `analysis/strategy-store.cjs` had the same open mode
  and hid the error as best effort, so its copies were never flushed on Windows. Both now open the file `r+`. Reproduced and checked
  with the tree's own `runtime\node\node.exe` under Wine (functional evidence only); the Windows CI round that follows is the check.
- **Test helper (portability, no expectation changed).** The test's `files()` helper listed relative paths with the OS separator, so
  its `'entries/'` filter did not match `entries\...` on Windows. It now joins with `/` on every OS; every asserted list is unchanged.
  The product's bundle manifest already wrote `/` (`analysis/strategy-store.cjs` exportBundle).

## Windows CI endurance round 1 (run 49074434066): two defects of the endurance tool

The first Windows run of `tools/endurance-0370m65.cjs` (3-minute smoke, engine 5.35) showed two defects of the tool itself. Both are fixed; no
rule and no threshold changed, and the two new tests are additions:

- **A job's judgement could be overwritten by the reply of the job.** The job record was built as `Object.assign({ ..., ok }, reply)`, and a
  host reply carries its own `ok: true` (the host answered). So `train-interrupt` was recorded `ok: true` with outcome `failed>failed`
  against the expected `paused>completed>stored`, and the rule "every job with its expected outcome" passed although the training had
  failed (it failed because of the Windows `fsync` defect above). The record is now built by `jobRecord`: the reply first, the judged
  fields last; the reply's own flag is kept as `hostOk`. New test: "a job record keeps the judgement" (`tests/endurance-0370m65.test.cjs`).
  The Linux 10-minute runs of package E were not affected in their outcome (their training jobs completed), but their `ok` flags were
  built the same way, so they are re-judged by the next runs rather than relied on.
- **`judgement.json` could not be read by Windows PowerShell 5.1.** It had both `rules` (the judged rules) and `RULES` (the criteria);
  `ConvertFrom-Json` refuses keys that differ only in case. The criteria are now written as `criteria`. New test: "judgement.json has
  no two keys that differ only in case".

## Linux CI rounds 1 and 2 (runs 49074292281, 49075541797): both real engines set at once

The Linux job sets `EIGHTMAX_M64_MWCLI` (the pinned 5.35 Linux mwcli) and, since round 1, also `EIGHTMAX_M65_MWCLI` with
`EIGHTMAX_M65_MWCLI_SHA256` (the 5.36 Linux build). Six tests failed. No expectation and no threshold was lowered:

- **Product defect (fixed): the endurance tool applied the 5.36 pin to another program.** `tools/endurance-0370m65.cjs` passed
  `EIGHTMAX_M65_MWCLI_SHA256` of its own environment to the service whatever program it ran, so `--engine <5.35 mwcli>` (or the
  `EIGHTMAX_M64_MWCLI` fallback) with a 5.36 pin in the environment was refused at start as `engine-file-mismatch` (exit 3, no
  `judgement.json`). The three REAL endurance tests failed this way. The environment pin now applies only when the program run IS
  `EIGHTMAX_M65_MWCLI`; `--engine-sha256` is unchanged. No test changed for it.
- **Test isolation (no expectation changed): the development-override test.** Its CLI step set `EIGHTMAX_M65_MWCLI` to the fake
  engine in `process.env` but left the CI's real-engine `EIGHTMAX_M65_MWCLI_SHA256`, so the CLI refused the fake (exit 3) - correctly.
  The step now removes the pin for its duration and restores it; the asserted exit 0 and output are unchanged.
- **Test portability: Ctrl+C under `timeout` on Ubuntu 26.04.** The runner image moved to Ubuntu 26.04, whose `/usr/bin/timeout` is
  uutils (Rust), not GNU coreutils. On the terminal's SIGINT to the process group, uutils `timeout` is itself ended by the signal
  (130), while the CLI under it pauses at the chunk boundary and exits 0 (the round 2 log shows `paused: 6000/8000 deals`).
  Reproduced locally with uutils `timeout` 0.0.24 (bound over `/usr/bin/timeout` in a private mount namespace only). The test now
  reads the CLI's OWN exit code (the helper `tests/fixtures/m65/store-cli-child.cjs` writes it to `STORE_CLI_EXIT_FILE`) and requires
  0 on every system; with GNU `timeout` (or no wrapper) the wrapper's exit 0 is still required as before; with another `timeout` its
  own 0 / 130 / SIGINT is accepted for the wrapper only. Every other assertion (the chunk finished, no further chunk, no child, nothing
  partial, resume == uninterrupted) is unchanged. Passes with GNU coreutils 9.4 and with uutils 0.0.24.
- **Test set-up: the REAL 5.36 store test and the enforced quality gate.** "P REAL 5.36: linked analysis with opts.store" trains
  20k-deal stages to test the store (stored, reused, resumed == fresh). Since package C the quality gate is enforced by default, and
  at 20k deals ev-ci95 fails (measured 1.001 vs 0.166 bb), so the result class is `insufficiently-trained`. The test now passes
  `qualityGate: 'record'` (as C did for the linked-analysis tests); the gate itself is tested by `tests/linked-quality-0370m65.test.cjs`.

Also, `.github/workflows/windows-0370-m65-dev.yml`: the Linux test step now runs `set +e -u`, so a failing `node --test` no longer ends
the step before `SUMMARY.txt` is written (round 2 lost its summary that way; the results branch kept `tests.tap`).
