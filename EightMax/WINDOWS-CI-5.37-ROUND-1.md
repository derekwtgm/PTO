# EightMax 5.37 Windows CI, round 1 (run 49712095501)

Build `bb17b5fe2b7fc0b3` (development checkpoint 1: fixes for the 18 Windows regression failures of 5.36). Workflow
`.github/workflows/eightmax-5.37-windows.yml`, request `ci-request-537.json`. Results: branch `eightmax-537-results/49712095501`.

| job | result |
|---|---|
| build-windows | success; `mwcli.exe --build-id` = EightMaxBuild=bb17b5fe2b7fc0b3 (em537-regression/build-id.txt) |
| build-linux | success; EightMaxBuild=bb17b5fe2b7fc0b3 (em537-build-linux/linux-build-id.txt): Linux and Windows builds share one build id |
| compat | compat exit 0 (em537-compat/SUMMARY.txt) |
| regression | regression exit 1 (one expected failure, below) |

Regression totals (em537-regression/regression-tests.txt):

```
Totals: passed 922 failed 1 skipped 112 timed out 0 | hardware-dependent run 48 skipped 43 | passed on retry (load-sensitive) 0
```

The files that held the 18 failures of 5.36 (runs 49527344216, 49549142817):

```
v514.test.js                 105 s pass 7 fail 0 skip 1 timeout 0
v515.test.js              171.03 s pass 7 fail 0 skip 0 timeout 0
v516.test.js               19.13 s pass 7 fail 0 skip 0 timeout 0
v517.test.js              111.39 s pass 8 fail 0 skip 1 timeout 0
v518.test.js               96.89 s pass 9 fail 0 skip 0 timeout 0
v52.test.js                81.46 s pass 18 fail 0 skip 1 timeout 0
v520_hu.test.js           179.66 s pass 15 fail 1 skip 1 timeout 0
v53.test.js               112.83 s pass 14 fail 0 skip 0 timeout 0
v536_hu.test.js             4.83 s pass 6 fail 0 skip 0 timeout 0
v55.test.js               145.08 s pass 16 fail 0 skip 0 timeout 0
```

Classification:
- 17 of the 18 5.36 failures: PASS on Windows. v517/v518 ran against the delivered Windows 5.16/5.17 programs (ci/old-mwcli,
  SHA-256 checked); v517's one skip is the OpenCL path (no OpenCL device on the runner), not the 5.16 comparison.
- 1 FAIL, kept on purpose: v520_hu "tools/c1d520.js, plan C1(d), on the first preset (Ks7d2c): every check passes" with the
  automatic HU core (AVX2+FMA on this runner). The bound (raked difference <= 2 x unraked difference + 1e-4 after 100 iterations) is
  NOT loosened. The same check with `EIGHTMAX_HU_CORE=gen` passes in the same file (pass 15). Cause and analysis:
  WINDOWS-REGRESSION-FIXES-5.37.md item 6. This is an open item, not a pass.
- v52 (hypothesis H1, response bodies read to the end): pass 18, fail 0 in this one run. One run supports H1 but does not prove
  the intermittent failure is gone.
- SKIPPED (112) and hardware-dependent skips (43 of 48) are not passes.
