# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform win32, engine trusted 5.36 build 7f8469d8a33cab7f
- jobs: 141, unexpected 0, skipped 0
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 141 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 11 | 11 | 1443.9 | done:native-calculation x11 |
| calc-cached | 11 | 11 | 626.3 | done:native-calculation x11 |
| calc-hand | 33 | 33 | 832.3 | done:native-calculation x15, done:none:no-strategy-row x17, done:none:strategy-not-trained x1 |
| calc-budget | 11 | 11 | 1239.5 | done:native-calculation x11 |
| calc-cancel | 11 | 11 | 1952.3 | cancelled:none:analysis-cancelled x11 |
| engine-restart | 11 | 11 | 229 | identity:200:ok,engines:200,status:200,select:200/200 x11 |
| train-interrupt | 11 | 11 | 1428.7 | paused>completed>stored x11 |
| calc-memory | 11 | 11 | 1853.5 | done:none:solver-training-incomplete x11 |
| train-corrupt | 11 | 11 | 320.3 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x11 |
| engine-broken | 10 | 10 | 220.6 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x10 |
| train-cancel | 10 | 10 | 484 | cancelled x10 |
