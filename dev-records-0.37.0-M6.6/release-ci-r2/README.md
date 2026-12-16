# Milestone 6.6 release CI, round r2 (run 49925284770): FAIL (PASS 7, FAIL 1)

Overlay head 46a842a. Verdict: `verdict.md` (branch `m66-0370-results/49925284770-verdict`).

| item | class |
|---|---|
| package: 6.6 ZIP built twice, identical, verified (`1babc4dbae19e3a21d242c1e2d8d841d8dbd8436da521ea8bf72dd89d622bab4`, 95,647,016 bytes) | PASS |
| combined package built twice, identical, verified (`ffdd41acbfc920296c36867b28c7f8cbcf4f78c63e98d3dfb2cfe976b3b3558c`) | PASS |
| matrix WB 6.5 + 5.36, WB 6.6 + 5.36, WB 6.6 + 5.37, WB 6.6 + 5.35 (legacy), WB 6.6 + 5.1 (rollback) | PASS (5 of 5) |
| clean folder: full suite with the bundled runtime only (2129 tests, 1945 pass, **1 fail**, 183 skipped) | **FAIL** |

A local build of the same tree gave the same ZIP and combined package bytes.

The failure: `tests/release-consistency.test.cjs` "standalone START.html is exactly what tools/build.py produces from the
sources" - `spawnSync python3 ENOENT`. The clean folder has no Python by design; this test starts the build-machine tool
`tools/build.py`. It is the first run of the full unit suite on a machine without Python (the 6.5 clean job ran the launcher
test sets). Fix (dev commit after 46a842a): without Python 3 the test is SKIPPED with "NOT RUN: no Python 3 on this machine"
(as the release-tool tests); with Python 3 it is unchanged. The FAIL of r2 stays on record. The ZIP changes with the fix
(the test file is in the package), so r2's ZIP is not the deliverable.
