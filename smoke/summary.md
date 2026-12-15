# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform linux, engine dev-override 5.36 build 7f8469d8a33cab7f
- jobs: 178, unexpected 0, skipped 0
- run shorter than 10 minutes: the trend rules are recorded, not judged (tools/resource-sampler-040.cjs rule)

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| memory: service private bytes (growthOf, unchanged) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| fds of the service bounded | no | recorded | run shorter than 10 minutes: recorded, not judged |
| threads of the service bounded | no | recorded | run shorter than 10 minutes: recorded, not judged |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 178 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 14 | 14 | 1422.4 | done:native-calculation x14 |
| calc-cached | 14 | 14 | 611.7 | done:native-calculation x14 |
| calc-hand | 41 | 41 | 818 | done:native-calculation x16, done:none:no-strategy-row x24, done:none:strategy-not-trained x1 |
| calc-budget | 14 | 14 | 1218.3 | done:native-calculation x14 |
| calc-cancel | 14 | 14 | 1827.1 | cancelled:none:analysis-cancelled x14 |
| engine-restart | 14 | 14 | 16.8 | identity:200:ok,engines:200,status:200,select:not-tried x14 |
| train-interrupt | 14 | 14 | 1405 | paused>completed>stored x14 |
| calc-memory | 14 | 14 | 2022.7 | done:none:solver-training-incomplete x14 |
| train-corrupt | 13 | 13 | 278.9 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x13 |
| engine-broken | 13 | 13 | 181 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x13 |
| train-cancel | 13 | 13 | 407.9 | cancelled x13 |
