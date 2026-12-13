# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform win32, engine trusted 5.35 build 2e68f567199245a4
- jobs: 143, unexpected 0, skipped 0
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 143 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 11 | 11 | 1445.5 | done:native-calculation x11 |
| calc-cached | 11 | 11 | 623.6 | done:native-calculation x11 |
| calc-hand | 33 | 33 | 833.2 | done:native-calculation x15, done:none:no-strategy-row x17, done:none:strategy-not-trained x1 |
| calc-budget | 11 | 11 | 1229 | done:native-calculation x11 |
| calc-cancel | 11 | 11 | 1979.5 | cancelled:none:analysis-cancelled x11 |
| engine-restart | 11 | 11 | 138.3 | identity:200:ok,engines:200,status:200,select:200/200 x11 |
| train-interrupt | 11 | 11 | 1645.7 | paused>completed>stored x11 |
| calc-memory | 11 | 11 | 1235.1 | done:none:solver-training-incomplete x11 |
| train-corrupt | 11 | 11 | 368.6 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x11 |
| engine-broken | 11 | 11 | 184.8 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x11 |
| train-cancel | 11 | 11 | 522.3 | cancelled x11 |
