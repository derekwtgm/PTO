# Endurance verdict (tools/endurance-ci-0370m66.cjs, round e3)

| item | class | reason |
|---|---|---|
| endurance-windows-8h | BLOCKED | GitHub-hosted jobs stop at 6 h; the 8h profile is a PC test (RUN-ENDURANCE-0370M66.cmd) |
| endurance-windows-1h | FAIL | no orphan process (after every job and at the end): 228 finding(s) |
| endurance-windows-4h | CANCELLED | STARTED.json without EXIT.json: the job was cancelled or stopped by its job limit before the tool wrote its result |

Counts: PASS 0, FAIL 1, WARNING 0, BLOCKED 1, SKIPPED 0, NOT JUDGED 0, CANCELLED 1, TIMED OUT 0, NOT RUN 0. Only PASS is a pass.

## endurance-windows-1h per kind

| kind | verdict | jobs | ok | unexpected | skipped |
|---|---|---|---|---|---|
| calc-ref | FAIL | 40 | 40 | 0 | 0 |
| run-postflop-mccfr | FAIL | 40 | 40 | 0 | 0 |
| calc-cached | FAIL | 39 | 39 | 0 | 0 |
| run-hu-dcfr | FAIL | 39 | 39 | 0 | 0 |
| calc-hand | FAIL | 117 | 117 | 0 | 0 |
| run-3way | FAIL | 39 | 39 | 0 | 0 |
| calc-budget | FAIL | 39 | 39 | 0 | 0 |
| run-linked | FAIL | 39 | 39 | 0 | 0 |
| calc-cancel | FAIL | 39 | 39 | 0 | 0 |
| run-cache | FAIL | 39 | 39 | 0 | 0 |
| engine-restart | FAIL | 39 | 39 | 0 | 0 |
| engine-switch | FAIL | 39 | 39 | 0 | 0 |
| train-interrupt | FAIL | 39 | 39 | 0 | 0 |
| run-checkpoint | FAIL | 39 | 39 | 0 | 0 |
| calc-memory | FAIL | 39 | 39 | 0 | 0 |
| run-memory | FAIL | 39 | 39 | 0 | 0 |
| train-corrupt | FAIL | 39 | 39 | 0 | 0 |
| run-cancel | FAIL | 39 | 39 | 0 | 0 |
| engine-broken | FAIL | 39 | 39 | 0 | 0 |
| train-cancel | FAIL | 39 | 39 | 0 | 0 |
