# Workbench 0.37.0 Milestone 6.6, development CI round 4 (run 49850386087, commit ac46a61c, overlay head 075a79a)

Overlay head 075a79a: packages W1, Q, H, B, E, U, P, I and SP (the final 5.37 build integrated; the solver-pool fix). 5.37 is not
bundled in this tree yet: the default engine is still the bundled 5.36.

| job | result |
|---|---|
| Windows (portable package, bundled runtime) | 2098 tests: 1946 pass, 0 fail, 0 cancelled, 152 skipped |
| Linux | 2095 tests: 2042 pass, 0 fail, 0 cancelled, 53 skipped |
| probe (5.35, 5.36, 5.1 rollback) | success |
| launcher identity (Windows) | exit 0; "Active engine: eightmax-5.36 (EightMax 5.36, build 7f8469d8a33cab7f, supported, trusted) - chosen: the default engine"; 5.35 identity exit 0 |

Round 3's two failures are gone, by their fixes, not by a change of any test expectation:
- Linux scenario M (WARNING): the manifest defect (fixed in df306c6); the integrity phase passes.
- Windows input driver "wrong token is refused" (8 s timeout, then a 1800 s hang): passed (ok 630). Package SP made the driver
  tests end their process on failure, so a recurrence would fail fast instead of hanging; the cause of the round 3 timeout is not
  established (a single slow first request on a loaded runner is the open hypothesis; the 8 s bound was not raised).
- tests/solver-pool.test.cjs "a factory that fails to initialise is reported, not hidden": passed on both (package SP fix).
- "M6.6 P REAL Windows" (bundled 5.36, 5.35 and 5.1 rollback: chunked, paused + resumed, store-continued, killed + recovered ==
  uninterrupted): PASS on Windows (ok 1892).

Skips against round 3 (compared by test name): no test that ran in round 3 is skipped now. The new skips are new 6.6 tests that
need a real Linux engine or a browser: on Linux "M6.6 P REAL 5.37", "M6.6 P REAL 5.36 + 5.37" (both PASS in the store proof run
49850387900), "M6.6 P REAL Windows" (Windows only; PASS above) and "M6.6 U browser with the REAL 5.37 engine"; on Windows also
"M6.6 P REAL 5.36", "M6.6 P hu-cfg-export REAL 5.36" (PASS in 49850387900), the U browser tests, the U linked-analyzer time-model
event and "M6.6 endurance REAL" (the U and endurance REAL tests PASS in the local full suite on tree 35d5e71 with the real engines;
evidence/0.37.0-m66/integration-537/full-suite-summary-35d5e71.txt). A skip is not a pass; these are the places where they ran.
