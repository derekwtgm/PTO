# EightMax 5.37 full Linux regression (final, build 7f6da16c6019e6a4)

- Script: `regression.sh` (paths shown as <em537>, <work>, <scratch>, <tmp>).
- Start 2026-12-16T21:20:24Z, end 2026-12-16T22:37:52Z (4,648 s), exit 0.
- Program under test: `build/linux/mwcli` SHA-256 f2ba4d200cd11e94f20f7e4a723a721d7e3c6463713f90dadcfa6cf819c26ec3.
- `node --test --test-concurrency=1 --test-reporter=tap source/tests/*.test.js`

| TAP footer | value |
|---|---:|
| # tests | 1047 |
| # pass | 1008 |
| # fail | 0 |
| # cancelled | 0 |
| # skipped | 39 |

The TAP has 1046 top-level results (`1..1046`, 38 of them SKIP); the footer's 1047 also counts one nested subtest
of "5.20 HU: EM8SOL3 save, load and re-solve…" and the one nested skip. SKIPPED is not PASS: the 39 skips are
tests whose program or platform is absent on Linux (Windows-only, GPU, legacy programs not present).

Host suite v520_js against the Linux host 92823aaa…2a47b: 32 tests, 29 pass, 0 fail, 3 skipped (`v520_js-host-5.37.tap`).

An earlier run of the same script was stopped by a container restart after 523 tests (0 failures at that point);
it is kept, marked interrupted, in `../final-regression-interrupted-20261216/` and is not counted.

Scope: this is the Linux regression only. The Windows regression (5.37 Windows CI round 4: 933 pass, 1 fail, 113 skipped)
still has the open defect c1d520 (AVX2 heads-up core, raked 8.674e-3 against the 6.450e-3 bound; bound not widened),
so 5.37 is NOT fully accepted.
