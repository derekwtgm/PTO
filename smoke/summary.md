# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform linux, engine dev-override 5.36 build 4ad76a7d1c929d0c
- jobs: 217, unexpected 0, skipped 0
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 217 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 17 | 17 | 1216.9 | done:native-calculation x17 |
| calc-cached | 17 | 17 | 609.4 | done:native-calculation x17 |
| calc-hand | 50 | 50 | 614.6 | done:native-calculation x20, done:none:no-strategy-row x27, done:none:strategy-not-trained x3 |
| calc-budget | 17 | 17 | 1014.4 | done:native-calculation x17 |
| calc-cancel | 17 | 17 | 1821.3 | cancelled:none:analysis-cancelled x17 |
| engine-restart | 17 | 17 | 17.6 | identity:200:ok,engines:200,status:200,select:not-tried x17 |
| train-interrupt | 17 | 17 | 1019.7 | paused>completed>stored x17 |
| calc-memory | 17 | 17 | 1417.9 | done:none:solver-training-incomplete x17 |
| train-corrupt | 16 | 16 | 223.2 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x16 |
| engine-broken | 16 | 16 | 161 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x16 |
| train-cancel | 16 | 16 | 342.9 | cancelled x16 |
