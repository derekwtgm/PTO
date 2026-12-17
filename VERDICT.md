# Endurance verdict (tools/endurance-ci-0370m66.cjs, round e4)

| item | class | reason |
|---|---|---|
| endurance-windows-8h | BLOCKED | GitHub-hosted jobs stop at 6 h; the 8h profile is a PC test (RUN-ENDURANCE-0370M66.cmd) |
| endurance-windows-1h | FAIL | caches and the store within their limits: 238 finding(s) |
| endurance-windows-4h | FAIL | caches and the store within their limits: 337 finding(s); every job with its expected outcome; the service answers after every job: 4703 jobs, 1 unexpected, 0 without an answer |

Counts: PASS 0, FAIL 2, WARNING 0, BLOCKED 1, SKIPPED 0, NOT JUDGED 0, CANCELLED 0, TIMED OUT 0, NOT RUN 0. Only PASS is a pass.

## endurance-windows-1h per kind

| kind | verdict | jobs | ok | unexpected | skipped |
|---|---|---|---|---|---|
| calc-ref | PASS | 51 | 51 | 0 | 0 |
| run-postflop-mccfr | PASS | 51 | 51 | 0 | 0 |
| calc-cached | PASS | 51 | 51 | 0 | 0 |
| run-hu-dcfr | PASS | 51 | 51 | 0 | 0 |
| calc-hand | PASS | 151 | 151 | 0 | 0 |
| run-3way | PASS | 51 | 51 | 0 | 0 |
| calc-budget | PASS | 51 | 51 | 0 | 0 |
| run-linked | PASS | 51 | 51 | 0 | 0 |
| calc-cancel | PASS | 50 | 50 | 0 | 0 |
| run-cache | PASS | 50 | 50 | 0 | 0 |
| engine-restart | PASS | 50 | 50 | 0 | 0 |
| engine-switch | PASS | 50 | 50 | 0 | 0 |
| train-interrupt | PASS | 50 | 50 | 0 | 0 |
| run-checkpoint | PASS | 50 | 50 | 0 | 0 |
| calc-memory | PASS | 50 | 50 | 0 | 0 |
| run-memory | PASS | 50 | 50 | 0 | 0 |
| train-corrupt | PASS | 50 | 50 | 0 | 0 |
| run-cancel | PASS | 50 | 50 | 0 | 0 |
| engine-broken | PASS | 50 | 50 | 0 | 0 |
| train-cancel | PASS | 50 | 50 | 0 | 0 |

## endurance-windows-4h per kind

| kind | verdict | jobs | ok | unexpected | skipped |
|---|---|---|---|---|---|
| calc-ref | PASS | 214 | 214 | 0 | 0 |
| run-postflop-mccfr | PASS | 214 | 214 | 0 | 0 |
| calc-cached | PASS | 214 | 214 | 0 | 0 |
| run-hu-dcfr | PASS | 214 | 214 | 0 | 0 |
| calc-hand | PASS | 641 | 641 | 0 | 0 |
| run-3way | PASS | 214 | 214 | 0 | 0 |
| calc-budget | PASS | 214 | 214 | 0 | 0 |
| run-linked | FAIL | 214 | 213 | 1 | 0 |
| calc-cancel | PASS | 214 | 214 | 0 | 0 |
| run-cache | PASS | 214 | 214 | 0 | 0 |
| engine-restart | PASS | 214 | 214 | 0 | 0 |
| engine-switch | PASS | 214 | 214 | 0 | 0 |
| train-interrupt | PASS | 214 | 214 | 0 | 0 |
| run-checkpoint | PASS | 214 | 214 | 0 | 0 |
| calc-memory | PASS | 214 | 214 | 0 | 0 |
| run-memory | PASS | 214 | 214 | 0 | 0 |
| train-corrupt | PASS | 213 | 213 | 0 | 0 |
| run-cancel | PASS | 213 | 213 | 0 | 0 |
| engine-broken | PASS | 213 | 213 | 0 | 0 |
| train-cancel | PASS | 213 | 213 | 0 | 0 |
