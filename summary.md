# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 60 min of samples, platform linux, engine dev-override 5.36 build 7f8469d8a33cab7f
- jobs: 3302, unexpected 0, skipped 0

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 7.7 MB growth (allowed 98.5), slope 0.162 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 7.6 MB growth (allowed 86.6), slope 0.162 MB/min |
| fds of the service bounded | yes | PASS | 0 (allowed 8, first third 24, last third 24) |
| threads of the service bounded | yes | PASS | 0 (allowed 4, first third 11, last third 11) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 3302 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1421.4 -> 1821 ms (limit 2382.1) |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 9.4 -> 9.6 ms (limit 264.1) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 254 | 254 | 1620 | done:native-calculation x254 |
| calc-cached | 254 | 254 | 610.3 | done:native-calculation x254 |
| calc-hand | 762 | 762 | 1012.5 | done:native-calculation x289, done:none:no-strategy-row x430, done:none:strategy-not-trained x43 |
| calc-budget | 254 | 254 | 1419.3 | done:native-calculation x254 |
| calc-cancel | 254 | 254 | 1825.6 | cancelled:none:analysis-cancelled x254 |
| engine-restart | 254 | 254 | 18.4 | identity:200:ok,engines:200,status:200,select:not-tried x254 |
| train-interrupt | 254 | 254 | 1433.7 | paused>completed>stored x254 |
| calc-memory | 254 | 254 | 2222.6 | done:none:solver-training-incomplete x254 |
| train-corrupt | 254 | 254 | 312.8 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x254 |
| engine-broken | 254 | 254 | 184.8 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x254 |
| train-cancel | 254 | 254 | 428.7 | cancelled x254 |
