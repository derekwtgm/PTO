# Real 5.37 tests and value stability, round 1 (run 49765498724, commit f8004bb2)

Engine built from eightmax-5.37 commit 31f0c8a9: build e8192df0b53af998 (SHA-256 2f7cf017...), as requested.

## Real-engine tests: 37 pass, 2 FAIL, 0 skipped

Both failures are in tests/engine-manifest-537-0370m66.test.cjs and have one cause, a HARNESS defect: the source archive the
job runs from is made from the pack paths of tools/bench-ci-0370m66.cjs (analysis, engine-profiles, examples, solvers, src, tests,
tools, vendor), which leave out evidence/, so evidence/0.37.0-m66/engine-manifest-537/*.json is missing (ENOENT).
Not a pass. Fix: the pack paths also carry that evidence folder; the job runs again with the fixed archive.
(The committed manifests are for the earlier build 94e4ca4f56a7eba9; they are regenerated on the final 5.37 build before release.)

## Value stability (stab-smoke, reported, not gating)

6 planned decisions: PASS 2, FAIL 2, NOT RUN 2 (preflop 1, river 1). Multiway stability has no uniqueness theorem: it is a stability
measure, not accuracy. FAIL and NOT RUN are reported as they are.
