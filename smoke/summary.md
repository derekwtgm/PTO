# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform win32, engine trusted 5.36 build 7f8469d8a33cab7f
- jobs: 113, unexpected 0, skipped 0
- run shorter than 10 minutes: the trend rules are recorded, not judged (tools/resource-sampler-040.cjs rule)

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| memory: service private bytes (growthOf, unchanged) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| handles of the service bounded | no | recorded | run shorter than 10 minutes: recorded, not judged |
| threads of the service bounded | no | recorded | run shorter than 10 minutes: recorded, not judged |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 113 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 9 | 9 | 1872.7 | done:native-calculation x9 |
| calc-cached | 9 | 9 | 837.6 | done:native-calculation x9 |
| calc-hand | 26 | 26 | 1040 | done:native-calculation x12, done:none:no-strategy-row x13, done:none:strategy-not-trained x1 |
| calc-budget | 9 | 9 | 1654.3 | done:native-calculation x9 |
| calc-cancel | 9 | 9 | 1996.5 | cancelled:none:analysis-cancelled x9 |
| engine-restart | 9 | 9 | 352.8 | identity:200:ok,engines:200,status:200,select:200/200 x9 |
| train-interrupt | 9 | 9 | 1916.5 | paused>completed>stored x9 |
| calc-memory | 9 | 9 | 2272.1 | done:none:solver-training-incomplete x9 |
| train-corrupt | 8 | 8 | 429 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x8 |
| engine-broken | 8 | 8 | 345.1 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x8 |
| train-cancel | 8 | 8 | 626.1 | cancelled x8 |
