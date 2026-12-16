# Milestone 6.6 release CI, round r3 (run 49930959218): CANCELLED

Overlay head cbcb9dd. Cancelled by hand during its clean-folder job: the local full suite of the same tree (2125 tests, 1976
pass, **3 fail**, 146 skipped) found that the release record did not name the changed test `tests/release-consistency.test.cjs`
(the r2 fix) and the test lacked the Milestone 6.6 marker comment; the three release-record checks (release-0370m64, -m65,
-m66) failed, and the clean-folder suite would fail them too. Jobs that had finished: plan, package, and the five matrix
cells (job result success); clean CANCELLED; verdict failure. CANCELLED is not a pass, and nothing of r3 is used for the release.
Fixed in dev commit cd5aeb7 (record entry, marker comment, manifest); round r4 follows after the full suite of that tree.
