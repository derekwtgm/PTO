# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 60 min of samples, platform win32, engine trusted 5.36 build 7f8469d8a33cab7f
- jobs: 2151, unexpected 0, skipped 0

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 3.2 MB growth (allowed 85.1), slope 0.311 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 11.4 MB growth (allowed 92), slope 0.282 MB/min |
| handles of the service bounded | yes | PASS | -0.3 (allowed 64, first third 247.3, last third 247) |
| threads of the service bounded | yes | PASS | -0.5 (allowed 4, first third 13.5, last third 13) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 2151 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1880.8 -> 2060.9 ms (limit 3071.2) |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 15.8 -> 15.6 ms (limit 273.6) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 166 | 166 | 2060.8 | done:native-calculation x166 |
| calc-cached | 166 | 166 | 832.5 | done:native-calculation x166 |
| calc-hand | 497 | 497 | 1052.4 | done:native-calculation x189, done:none:no-strategy-row x278, done:none:strategy-not-trained x30 |
| calc-budget | 166 | 166 | 1666.3 | done:native-calculation x166 |
| calc-cancel | 166 | 166 | 1994.7 | cancelled:none:analysis-cancelled x166 |
| engine-restart | 165 | 165 | 349.6 | identity:200:ok,engines:200,status:200,select:200/200 x165 |
| train-interrupt | 165 | 165 | 2075.1 | paused>completed>stored x165 |
| calc-memory | 165 | 165 | 2481.8 | done:none:solver-training-incomplete x165 |
| train-corrupt | 165 | 165 | 453.7 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x165 |
| engine-broken | 165 | 165 | 337.2 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x165 |
| train-cancel | 165 | 165 | 636.2 | cancelled x165 |
