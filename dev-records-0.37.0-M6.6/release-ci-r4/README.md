# Milestone 6.6 release CI, round r4 (run 49939472685): FAIL

Overlay head cd5aeb7. Verdict: PASS 7, FAIL 1 (`verdict.md`). Only PASS is a pass.

- package: the 6.6 ZIP built twice byte-identical, `ee9fa98f570bf7a8ad94195d1d5eb8d36df9c2d25ad3fdf95a29df80b1e7f466`, the same
  SHA-256 as the local build of the same tree; combined package `1bd4d958eb5031e02824a061ef5d9bba5ea5d61d42b556388351e3ba950b4f73`,
  also equal to the local build. PASS.
- matrix: WB6.5+5.36, WB6.6+5.36, WB6.6+5.37, WB6.6+5.35 legacy, WB6.6+5.1 rollback: all PASS.
- clean folder (full suite, bundled runtime only, Windows): 2129 tests, 1944 pass, **1 fail**, 184 skipped (`clean-suite-result.json`).

The failure (`clean-failure-excerpt.tap`): `M6.5 runner: the install step installs the program of the extracted EightMax 5.36
release ...` - the engine manager refused the install `engine-install-failed` with `EPERM: operation not permitted, rename
'...\data\engines\.install-eightmax-5.36-release-XXXX' -> '...\data\engines\eightmax-5.36-release'` after "copy verified", and
rolled it back correctly. The test passed in r1 to r3 on the same code. Cause: on Windows a folder holding a program copied a
moment ago can be held open briefly (typically the virus scanner reading the new mwcli.exe); the folder rename then fails with a
sharing error. A user's install could fail the same way: a product defect.

Fix (dev commit f8bfb9b, `analysis/engine-manager.cjs` `renameDir`): on Windows only, a folder rename of the install failing with
EPERM, EACCES or EBUSY is retried after 50 ... 2000 ms (at most 9 attempts, about 6 s), every retry named in the install steps;
anything else, and the last failure, is refused and rolled back as before. No check was removed or weakened and the test is
unchanged. Two new tests (helper; install with an injected failing rename: twice, always, on Linux) fail without the fix.
Documented in `docs/ENGINES-0.37.0-M6.6.md` section 7. Round r5 follows on the fixed tree.

Before round r5, the full suite of f8bfb9b (2128 tests, 1981 pass, **1 fail**, 146 skipped) found that the three error codes now
reachable in an install message had no plain-language explanation (`tests/solver-explain-0370m66.test.cjs`); fixed in dev commit
aa44e6c (entries `EPERM`, `EACCES`, `EBUSY`). Round r5 runs on aa44e6c.
