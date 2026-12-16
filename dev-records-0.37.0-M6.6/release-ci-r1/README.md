# Milestone 6.6 release CI, round r1 (run 49923812397): FAIL

Request `ci-request-0370m66.json` round r1, overlay head 53e8c48. Verdict (`verdict.md`, copied from branch
`m66-0370-results/49923812397-verdict`): **FAIL** - FAIL 1, BLOCKED 5, NOT RUN 2, PASS 0. Only PASS is a pass.

What happened, and the fixes (all in the workflow or the CI judge; no Workbench program, test threshold or solver changed):

1. **package: NOT RUN (workflow defect).** The package step built the 6.6 ZIP twice (both
   `7cc2d14f8b6c58b7faa1525d88148d8d601f07e6f1d3f99edac8b512693d034c`, 95,646,039 bytes, 2696 entries, longest 120 characters;
   evidence-beside `6185343f...6d8b` both times) and `verify` / `verify-beside` reported `ok: true`; these SHA-256 values equal a
   local build of the same tree. Then bash stopped at a syntax error: `echo "fullsize exit $?` had lost its closing quote, so no
   result file was written and the step failed. The combined package was never built. Fixed; a new test runs `bash -n` on every
   bash step of the workflow (it fails on the r1 workflow).
2. **matrix wb65-536 (WB 6.5 + 5.36): FAIL (judge defect).** Selection, the 6.5 launcher identity (pinned 5.35, verified), the
   engine-manager identity (`identity-tool.json`: ok, `solver.engineId` eightmax-5.36, build 7f8469d8a33cab7f) and the analysis
   (native calculation, build 7f8469d8a33cab7f, engine eightmax-5.36, validation ok, coverage exact, no errors) all succeeded.
   The judge read the engine id from `engine.engineId`, a field the tool does not write, and judged FAIL. The judge now reads
   `solver.engineId`; its test fixture, which had the same invented shape, is replaced by the real output, with two negative
   cases (another engine id; an engine id outside `solver.engineId`). The FAIL of r1 stays on record.
3. **matrix wb66-536, wb66-537, wb66-535, wb66-51: BLOCKED** (no 6.6 ZIP from the package job) and **clean: BLOCKED**.
4. **Lost end markers.** GitHub runs bash steps with `-e`; a failing judge ended the step before `job-end.json` was written.
   The four steps that record exit codes now run `set +e` first; a test checks it.

Round r2 runs the fixed workflow on the new overlay head.
