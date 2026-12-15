# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **FAIL**
- run: 60.1 min of samples, platform win32, engine trusted 5.36 build 7f8469d8a33cab7f
- jobs: 636, unexpected 0, skipped 0

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | -6.6 MB growth (allowed 83.8), slope -0.144 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 1.4 MB growth (allowed 91.9), slope -0.085 MB/min |
| handles of the service bounded | yes | PASS | -0.7 (allowed 64, first third 247.7, last third 247) |
| threads of the service bounded | yes | PASS | -0.8 (allowed 4, first third 13.8, last third 13) |
| no orphan process (after every job and at the end) | yes | FAIL | 492 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 636 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 2079.2 -> 2070.3 ms (limit 3368.8) |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 19.2 -> 19.9 ms (limit 278.8) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 49 | 49 | 2081.7 | done:native-calculation x49 |
| calc-cached | 49 | 49 | 835.3 | done:native-calculation x49 |
| calc-hand | 147 | 147 | 1251 | done:native-calculation x56, done:none:no-strategy-row x83, done:none:strategy-not-trained x8 |
| calc-budget | 49 | 49 | 1672.7 | done:native-calculation x49 |
| calc-cancel | 49 | 49 | 1990.8 | cancelled:none:analysis-cancelled x49 |
| engine-restart | 49 | 49 | 359.3 | identity:200:ok,engines:200,status:200,select:200/200 x49 |
| train-interrupt | 49 | 49 | 2209.8 | paused>completed>stored x49 |
| calc-memory | 49 | 49 | 2660.2 | done:none:solver-training-incomplete x49 |
| train-corrupt | 49 | 49 | 562.8 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x49 |
| engine-broken | 49 | 49 | 343.8 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x49 |
| train-cancel | 48 | 48 | 730.5 | cancelled x48 |
