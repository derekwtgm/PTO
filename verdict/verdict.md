| Item | Class | Job (result) | Detail |
|---|---|---|---|
| package: ZIP built twice (identical), verified | NOT RUN | package (failure) | no result file m66-res-package/package-result.json; job failure |
| combined package: built twice (identical), verified | NOT RUN | package (failure) | no result file m66-res-package/combined-result.json; job failure |
| clean folder: full suite with the bundled runtime only | BLOCKED | clean (skipped) | blocked by package failure |
| matrix wb65-536: WB 6.5 + eightmax-5.36 | FAIL | matrix (failure) | no end marker job-end.json for this leg (missing; job failure; its file said FAIL); identity: launcher exit 0; engine manager exit 0, ok true, engine undefined (expected eightmax-5.36), build 7f8469d8a33cab7f (expected 7f8469d8a33cab7f) |
| matrix wb66-536: WB 6.6 + eightmax-5.36 | BLOCKED | matrix (failure) | no end marker job-end.json for this leg (missing; job failure; its file said BLOCKED); the Workbench ZIP is not available (package job did not succeed) |
| matrix wb66-537: WB 6.6 + eightmax-5.37 | BLOCKED | matrix (failure) | no end marker job-end.json for this leg (missing; job failure; its file said BLOCKED); the Workbench ZIP is not available (package job did not succeed) |
| matrix wb66-535: WB 6.6 + eightmax-5.35 | BLOCKED | matrix (failure) | no end marker job-end.json for this leg (missing; job failure; its file said BLOCKED); the Workbench ZIP is not available (package job did not succeed) |
| matrix wb66-51: WB 6.6 + eightmax-5.1-rollback | BLOCKED | matrix (failure) | no end marker job-end.json for this leg (missing; job failure; its file said BLOCKED); the Workbench ZIP is not available (package job did not succeed) |

Overall: **FAIL** (FAIL 1, BLOCKED 5, NOT RUN 2). Only PASS is a pass.
