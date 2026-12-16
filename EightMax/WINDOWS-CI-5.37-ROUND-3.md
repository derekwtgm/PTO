# EightMax 5.37 Windows CI round 3 (run 49765130678)

Development checkpoint 3, commit adb4f7ce. Build id e8192df0b53af998 on Linux and Windows (both match the local S3 build).

| job | outcome |
|---|---|
| build-windows | success |
| build-linux | success |
| compat (Windows) | exit 0 |
| regression (Windows) | 933 passed, 1 failed, 113 skipped, 0 timed out (passed on retry: 0) |
| publish | the outcome gate failed because regression failed (results pushed to eightmax-537-results/49765130678) |

- New and changed tests on Windows: v537_ev 4/4 pass; v537_hu 7 pass, 1 skipped; v536 11 pass, 1 skipped; v536_hu 6/6; v41 13 pass, 2 skipped.
- The one failure is unchanged: v520_hu, tools/c1d520.js --presets Ks7d2c with the automatic AVX2+FMA heads-up core, 29 of 30 checks.
  The failing check gives exactly the same numbers as round 2 (raked difference 8.674e-3 against the bound 2 x 3.175e-3 + 1e-4 = 6.450e-3),
  so it is deterministic, not load-related. The bound is not widened. It remains an OPEN failure, not a pass.
- v52 and v55 diagnostics: exit 0.

## Heads-up memory measurements, round 1 (run 49765278248, commit 31f0c8a9)

| part | outcome |
|---|---|
| threads4 (m-a, m-b, m-e at 4 threads) | success (eightmax-537-results/49765278248-hu-memory-threads4) |
| trees (m-f, m-g at 2 threads) | FAILED: the 5.36 engine refused m-f, estimate 4382 MiB above its default EIGHTMAX_MEMORY_MIB limit of 4096 MiB |

The trees failure is a harness setting, not a solver result. Round 2 (commit 4be80f7c) sets EIGHTMAX_MEMORY_MIB=8192 for that part only.
