# EightMax 5.36 - Windows CI regression: classification of every failure

Build `7f8469d8a33cab7f` (unchanged in every round below). Windows `mwcli.exe` SHA-256
`3f50fa09f9c815bc28ca721b3bc590b49c01807231a7f3fb505b51d56fa117bd`.
Workflow `.github/workflows/eightmax-5.36-windows.yml` on branch `eightmax-5.36`, GitHub-hosted `windows-latest`
(no GPU; CUDA and OpenCL paths are PC tests).

## Runs

| run | head | build-windows | build-linux | self-tests 47/48/49/57/571 | test_windows.ps1 | compat | regression suite |
|---|---|---|---|---|---|---|---|
| 49527344216 (round 4) | 3c8b07e2 | PASS | PASS | PASS (all exit 0) | 126 passed, 0 failed, 0 skipped | PASS | FAIL: 898 passed, 24 failed, 112 skipped |
| 49549142817 (round 5) | 4edb3d77 | PASS | PASS | PASS (all exit 0) | 126 passed, 0 failed, 0 skipped | PASS | FAIL: 904 passed, 18 failed, 112 skipped |

Round 5 changed only the CI environment, which is outside the build fingerprint:
- the delivered Windows `mwcli.exe` of 5.13, 5.14 and 5.15 (SHA-256 pinned in `ci/old-mwcli/SHA256SUMS.txt`) for the comparison tests;
- LF line endings on Python's output streams;
- an empty `libdl.a` link shim;
- a diagnostics step.

It cleared 6 failures: v514 5.13 comparison, v515, v516, v55 river enumeration, v59 and v532.

Hardware-dependent tests in both rounds: 48 ran, 43 were skipped (no GPU on the CI runner). Skipped tests are not passes.

## The 18 remaining failures (round 5)

No failure shows a wrong result of the 5.36 program. Each one is classified below from its own log.

| # | test | class | cause (from the log) | in 5.35 |
|---|---|---|---|---|
| 1 | v514 eqtime | test portability | the test's regular expression expects `\n` at the end of a line; the MinGW C runtime writes `\r\n` | yes (test unchanged) |
| 2 | v517 the 5.16 program | test portability | the test copies the program to a file name without `.exe`; Node (libuv) cannot start such a file on Windows (ENOENT) | yes |
| 3-4 | v518 translated state; the games | test portability | same as #2 | yes |
| 5 | v52 native host study through `/api/study/start` | WARNING, open | `assert(!this.paused)` inside Node's own HTTP client (undici `Parser.finish`, uncaught exception) while reading a response. The host's HTTP code (`server.c` connection handling) and the study code (`study_jobs.h`) are identical to 5.35; the only 5.36 change to `server.c` moves the solve loop and the core choice into `hu_run536.h`. Not reproduced on Linux. | first Windows run of this test |
| 6 | v520_hu c1d520, preset Ks7d2c | known, pre-existing | 29 of 30 checks passed. The one failure is native/js exploitability after 100 iterations: raked difference 8.674e-3 > bound 6.4495e-3. This is the same value as on Linux, and it is pre-existing. | yes |
| 7-10 | v53 x4 (zero-width defect, Student t, selection, paired uncertainty) | test portability | the `study53_probe` link fails on MinGW: `--gc-sections` with unresolved `mw_*` symbols | yes |
| 11 | v536_hu river spot to a target (check64) | test assumption | the Windows dual-core build selects the avx2 (FMA) core automatically, while the test expects the generic core's bits. The 5.36 output hashes equal Linux core for core. | new test |
| 12 | v536_hu determinism (core sse) | test assumption | same as #11 | new test |
| 13 | v536_hu memMiB | test portability | `\r\n` (same as #1) | new test |
| 14-17 | v55 x4 (bounded-payoff interval; no payoff bound; exactness; ranking) | test portability | same link failure as #7-10 (the `study53_probe` program) | yes |
| 18 | v55 desktop studies checkpointed and resumed | test portability | on Windows the host saves under `%USERPROFILE%\Documents\EightMax` (`init_save_dir`, unchanged since 5.35); the test looks for `<home>\EightMax\studies\<id>\request.json` without `Documents` | yes (test unchanged) |

Summary:
- 15 test-portability or test-assumption defects;
- 1 known pre-existing tolerance failure (c1d520);
- 1 open WARNING (v52, a client-side assertion in Node's HTTP client);
- 0 failures attributed to the 5.36 program.

These counts give 17 rows in the table. Rows 3-4, 7-10, 12-13 and 14-17 cover more than one test each. In total the table covers 18 tests.

## Why the tests were not changed in 5.36

The build id hashes `source/tests`. Correcting any test gives a new build id and new program bytes:
- the prepared correction gives build `90ac14308d948018`;
- it would also require re-pinning the Workbench 6.5 ZIP, which bundles the 5.36 `mwcli.exe` by SHA-256.

The corrections are prepared as a patch for the next solver release. The patch covers:
- v514-v518, v53, v55, v56, v59, v532 and v536_hu;
- a stub object file for `study53_probe`.

The v55 desktop path (#18) and v52 (#5) are open items for that release.
