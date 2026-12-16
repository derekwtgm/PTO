# Endurance verdict (tools/endurance-ci-0370m66.cjs, round e1)

| item | class | reason |
|---|---|---|
| endurance-windows-8h | BLOCKED | GitHub-hosted jobs stop at 6 h; the 8h profile is a PC test (RUN-ENDURANCE-0370M66.cmd) |
| endurance-linux-1h | PASS | every rule judged and passed |
| endurance-linux-4h | PASS | every rule judged and passed |
| endurance-windows-1h | NOT RUN | no result files (the job did not start the tool) |
| endurance-windows-4h | NOT RUN | no result files (the job did not start the tool) |

Counts: PASS 2, FAIL 0, WARNING 0, BLOCKED 1, SKIPPED 0, NOT JUDGED 0, CANCELLED 0, TIMED OUT 0, NOT RUN 2. Only PASS is a pass.

## endurance-linux-1h per kind

| kind | verdict | jobs | ok | unexpected | skipped |
|---|---|---|---|---|---|
| calc-ref | PASS | 64 | 64 | 0 | 0 |
| run-postflop-mccfr | PASS | 64 | 64 | 0 | 0 |
| calc-cached | PASS | 64 | 64 | 0 | 0 |
| run-hu-dcfr | PASS | 64 | 64 | 0 | 0 |
| calc-hand | PASS | 191 | 191 | 0 | 0 |
| run-3way | PASS | 64 | 64 | 0 | 0 |
| calc-budget | PASS | 64 | 64 | 0 | 0 |
| run-linked | PASS | 64 | 64 | 0 | 0 |
| calc-cancel | PASS | 64 | 64 | 0 | 0 |
| run-cache | PASS | 64 | 64 | 0 | 0 |
| engine-restart | PASS | 63 | 63 | 0 | 0 |
| engine-switch | PASS | 63 | 63 | 0 | 0 |
| train-interrupt | PASS | 63 | 63 | 0 | 0 |
| run-checkpoint | PASS | 63 | 63 | 0 | 0 |
| calc-memory | PASS | 63 | 63 | 0 | 0 |
| run-memory | PASS | 63 | 63 | 0 | 0 |
| train-corrupt | PASS | 63 | 63 | 0 | 0 |
| run-cancel | PASS | 63 | 63 | 0 | 0 |
| engine-broken | PASS | 63 | 63 | 0 | 0 |
| train-cancel | PASS | 63 | 63 | 0 | 0 |

## endurance-linux-4h per kind

| kind | verdict | jobs | ok | unexpected | skipped |
|---|---|---|---|---|---|
| calc-ref | PASS | 331 | 331 | 0 | 0 |
| run-postflop-mccfr | PASS | 331 | 331 | 0 | 0 |
| calc-cached | PASS | 331 | 331 | 0 | 0 |
| run-hu-dcfr | PASS | 331 | 331 | 0 | 0 |
| calc-hand | PASS | 991 | 991 | 0 | 0 |
| run-3way | PASS | 331 | 331 | 0 | 0 |
| calc-budget | PASS | 331 | 331 | 0 | 0 |
| run-linked | PASS | 331 | 331 | 0 | 0 |
| calc-cancel | PASS | 331 | 331 | 0 | 0 |
| run-cache | PASS | 330 | 330 | 0 | 0 |
| engine-restart | PASS | 330 | 330 | 0 | 0 |
| engine-switch | PASS | 330 | 330 | 0 | 0 |
| train-interrupt | PASS | 330 | 330 | 0 | 0 |
| run-checkpoint | PASS | 330 | 330 | 0 | 0 |
| calc-memory | PASS | 330 | 330 | 0 | 0 |
| run-memory | PASS | 330 | 330 | 0 | 0 |
| train-corrupt | PASS | 330 | 330 | 0 | 0 |
| run-cancel | PASS | 330 | 330 | 0 | 0 |
| engine-broken | PASS | 330 | 330 | 0 | 0 |
| train-cancel | PASS | 330 | 330 | 0 | 0 |
