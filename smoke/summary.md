# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform linux, engine dev-override 5.36 build 4ad76a7d1c929d0c
- jobs: 187, unexpected 0, skipped 0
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 187 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 15 | 15 | 1418.7 | done:native-calculation x15 |
| calc-cached | 15 | 15 | 611.2 | done:native-calculation x15 |
| calc-hand | 43 | 43 | 819 | done:native-calculation x17, done:none:no-strategy-row x25, done:none:strategy-not-trained x1 |
| calc-budget | 15 | 15 | 1216.2 | done:native-calculation x15 |
| calc-cancel | 15 | 15 | 1829.4 | cancelled:none:analysis-cancelled x15 |
| engine-restart | 14 | 14 | 16.4 | identity:200:ok,engines:200,status:200,select:not-tried x14 |
| train-interrupt | 14 | 14 | 1253.2 | paused>completed>stored x14 |
| calc-memory | 14 | 14 | 1820.7 | done:none:solver-training-incomplete x14 |
| train-corrupt | 14 | 14 | 257.2 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x14 |
| engine-broken | 14 | 14 | 177.2 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x14 |
| train-cancel | 14 | 14 | 402 | cancelled x14 |
