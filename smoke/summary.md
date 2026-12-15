# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform linux, engine dev-override 5.36 build 7f8469d8a33cab7f
- jobs: 204, unexpected 0, skipped 0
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 204 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 16 | 16 | 1416.6 | done:native-calculation x16 |
| calc-cached | 16 | 16 | 609.6 | done:native-calculation x16 |
| calc-hand | 47 | 47 | 813.2 | done:native-calculation x19, done:none:no-strategy-row x25, done:none:strategy-not-trained x3 |
| calc-budget | 16 | 16 | 1114.9 | done:native-calculation x16 |
| calc-cancel | 16 | 16 | 1815.7 | cancelled:none:analysis-cancelled x16 |
| engine-restart | 16 | 16 | 16.3 | identity:200:ok,engines:200,status:200,select:not-tried x16 |
| train-interrupt | 16 | 16 | 1115.7 | paused>completed>stored x16 |
| calc-memory | 16 | 16 | 1617.4 | done:none:solver-training-incomplete x16 |
| train-corrupt | 15 | 15 | 250.5 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x15 |
| engine-broken | 15 | 15 | 198.1 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x15 |
| train-cancel | 15 | 15 | 373.5 | cancelled x15 |
