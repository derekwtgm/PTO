EightMax Test Workbench 0.37.0 Milestone 6.6, package I: integration of the final EightMax 5.37 build 7f6da16c6019e6a4.

- build-provenance.txt: the build ids of the solver commits (fingerprint), the program SHA-256s, and the native code diff
  between the build package H measured (94e4ca4f56a7eba9) and the final build.
- m66-tests-summary.txt: tests/*0370m66*.test.cjs with the real 5.36 and 5.37 engines.
- engine-launcher-release-summary.txt: engine manager / engine manifest / launcher / release tests with the real engines.
- full-suite-summary.txt: the full unit suite (node --test --test-concurrency=2) with the real engines.
  Its tree was 2972d2a plus the uncommitted package I changes, NOT a committed tree.
- full-suite-summary-1b8d64b.txt: the same full suite on the COMMITTED tree 1b8d64b (package I fix pass, review finding 3):
  FAIL, 1 fail + 1 cancelled, both in tests/solver-pool.test.cjs (the known load-sensitive failure, investigated by another package);
  every other test passed or is a listed skip. That file alone passed 8/8 afterwards, which does not make the suite a pass.
Each summary names its TAP file (kept in the scratch folder, not committed, because it holds local paths) by size and SHA-256.
Only PASS is a pass; skips are listed with their reasons and are not passes. Windows was NOT run here (the Windows program is described
by a static check only: evidence/0.37.0-m66/engine-manifest-537/windows-x64.ENGINE-MANIFEST.json).
- full-suite-summary-35d5e71.txt: the same full suite on the COMMITTED tree 35d5e71 (dev-m66 after the merge of package SP, the
  solver-pool fix): tests 2095, pass 1950, fail 0, cancelled 0, skipped 145 (the same 145 names as the 1b8d64b run). The first
  full-suite run of a committed Milestone 6.6 tree with no failure; skips are not passes.
