# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **FAIL**
- run: 129.3 min of samples, platform win32, engine trusted 5.36 build 7f8469d8a33cab7f
- jobs: 4431, unexpected 0, skipped 0

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 11.1 MB growth (allowed 85.9), slope 0.011 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 14 MB growth (allowed 94), slope 0.014 MB/min |
| handles of the service bounded | yes | PASS | -0.1 (allowed 64, first third 247.1, last third 247) |
| threads of the service bounded | yes | PASS | -0.2 (allowed 4, first third 13.3, last third 13) |
| no orphan process (after every job and at the end) | yes | FAIL | 3 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | FAIL | 431 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 4431 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 2072.7 -> 2189.5 ms (limit 3359) |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 16.4 -> 16.6 ms (limit 274.7) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 341 | 341 | 2073.4 | done:native-calculation x341 |
| calc-cached | 341 | 341 | 833.1 | done:native-calculation x341 |
| calc-hand | 1023 | 1023 | 1241.8 | done:native-calculation x387, done:none:no-strategy-row x576, done:none:strategy-not-trained x60 |
| calc-budget | 341 | 341 | 1856.8 | done:native-calculation x341 |
| calc-cancel | 341 | 341 | 1995.1 | cancelled:none:analysis-cancelled x341 |
| engine-restart | 341 | 341 | 357.4 | identity:200:ok,engines:200,status:200,select:200/200 x341 |
| train-interrupt | 341 | 341 | 2094.4 | paused>completed>stored x341 |
| calc-memory | 341 | 341 | 2674.7 | done:none:solver-training-incomplete x341 |
| train-corrupt | 341 | 341 | 459.2 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x341 |
| engine-broken | 340 | 340 | 336.1 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x340 |
| train-cancel | 340 | 340 | 643.5 | cancelled x340 |
