# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **FAIL**
- run: 3 min of samples, platform win32, engine trusted 5.35 build 2e68f567199245a4
- jobs: 34, unexpected 0, skipped 0
- run shorter than 10 minutes: the trend rules are recorded, not judged (tools/resource-sampler-040.cjs rule)

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| memory: service private bytes (growthOf, unchanged) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| handles of the service bounded | no | recorded | run shorter than 10 minutes: recorded, not judged |
| threads of the service bounded | no | recorded | run shorter than 10 minutes: recorded, not judged |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | FAIL | 28 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 34 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 3 | 3 | 2086 | done:native-calculation x3 |
| calc-cached | 3 | 3 | 839.8 | done:native-calculation x3 |
| calc-hand | 8 | 8 | 1049 | done:native-calculation x5, done:none:no-strategy-row x2, done:none:strategy-not-trained x1 |
| calc-budget | 3 | 3 | 1056.5 | done:native-calculation x3 |
| calc-cancel | 3 | 3 | 1664.8 | cancelled:none:analysis-cancelled x3 |
| engine-restart | 3 | 3 | 227.6 | identity:200:ok,engines:200,status:200,select:200/200 x3 |
| train-interrupt | 3 | 3 | 777.7 | failed>failed x3 |
| calc-memory | 2 | 2 | 1453.3 | done:none:solver-training-incomplete x2 |
| train-corrupt | 2 | 2 | 5861.2 | not-paused:failed x2 |
| engine-broken | 2 | 2 | 330.5 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x2 |
| train-cancel | 2 | 2 | 407.5 | failed+run-folder-kept x2 |
