# Workbench 0.37.0 Milestone 6.6, development CI round 3 (run 49765498500, commit f8004bb2, overlay head df2f4cc)

| job | attempt 1 | attempt 2 (failed jobs re-run) |
|---|---|---|
| Windows | 2037 tests: 1891 pass, 1 FAIL, 1 cancelled, 144 skipped | job succeeded (no failed test); its results could NOT be pushed, see below |
| Linux | 2036 tests: 1986 pass, 1 FAIL, 0 cancelled, 49 skipped | FAILED again (same test, per the job outcome); results not pushed, see below |
| probe | success (5.35, 5.36, 5.1 rollback) | not re-run |
| launcher identity (Windows) | exit 0 (6.6 engine and 5.35 engine) | - |

## Windows: driver "wrong token is refused" (tests/input-driver-035.test.cjs)

The first request to the virtual-desktop input driver timed out after 8 s ('timeout' instead of 'not-authenticated'), and the test file
then reached its 1800 s file limit, which counts as one cancelled test. The input driver and this test are unchanged since 6.5. On
attempt 2 the Windows job passed. Recorded as a FAILURE that did not reproduce on one re-run. The cause is not established; it is not
a pass, and the test is not changed.

## Linux: M3.1 scenario M ('WARNING' !== 'PASS'), ROOT CAUSE FOUND (a 6.6 defect)

Reproduced on the development machine with PowerShell 7.7.1. The integrity phase reported "file not in the release manifest (not an
executable): examples/engine-fixtures/engine-folders/eightmax-5.25-identity-only/SHA256SUMS.txt". tools/make-manifest.py left out
EVERY file named SHA256SUMS.txt, not only the top-level manifest; the package H regeneration (0c4e2dc) dropped the fixture's line
(it was listed in 6.5). Fixed in dev commit df306c6: only the top-level manifest is left out (the two older manifest tools had the
same rule and are fixed too); the new evidence/0.37.0-m66/hu-cfgs/SHA256SUMS.txt is listed as well; tests/manifest-0370m66.test.cjs
now fails directly on any unlisted release file (checked: it fails with the line removed). With the fix the integrity phase is PASS.
No acceptance criterion changed.

## CI defect: re-run results not published

The results branches were named m66-0370-results/<run>-<job> for every attempt, so attempt 2 could not push over attempt 1's
branch, and the four push tries failed without failing the step. The branches on GitHub therefore still hold attempt 1. Fixed in
.github/workflows/windows-0370-m66-dev.yml: from attempt 2 the branch is <run>-attempt-<n>-<job>, run.json records the attempt,
and a push that fails four times fails the step. (m66-bench.yml and m66-q537.yml already named branches by attempt.)

Round 4 runs after the wave 4 overlay, with these fixes.
