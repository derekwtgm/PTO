# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 10 min of samples, platform linux, engine dev-override 5.36 build ef359583d4288fdc
- jobs: 450, unexpected 0

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 11.9 MB growth (allowed 95.1), slope 1.657 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 9.9 MB growth (allowed 83.5), slope 1.475 MB/min |
| fds of the service bounded | yes | PASS | 0 (allowed 8, first third 22, last third 22) |
| threads of the service bounded | yes | PASS | 0 (allowed 4, first third 11, last third 11) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 450 jobs, 0 unexpected, 0 without an answer |
| per-job time drift (calc-ref total) | yes | PASS | 2083.5 -> 2050 ms (limit 3375.2) |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 28.7 -> 19.5 ms (limit 293.1) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 35 | 35 | 2062 | done:native-calculation x35 |
| calc-cached | 35 | 35 | 825.7 | done:native-calculation x35 |
| calc-hand | 104 | 104 | 1227.5 | done:native-calculation x40, done:none:no-strategy-row x58, done:none:strategy-not-trained x6 |
| calc-budget | 35 | 35 | 1639.6 | done:native-calculation x35 |
| calc-cancel | 35 | 35 | 1842.1 | cancelled:none:analysis-cancelled x35 |
| engine-restart | 35 | 35 | 42.2 | identity:200:ok,engines:200,status:200,select:not-tried x35 |
| train-interrupt | 35 | 35 | 1791.4 | paused>completed>stored x35 |
| calc-memory | 34 | 34 | 2672.7 | done:none:solver-training-incomplete x34 |
| train-corrupt | 34 | 34 | 469.6 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x34 |
| engine-broken | 34 | 34 | 431 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x34 |
| train-cancel | 34 | 34 | 524.5 | cancelled x34 |
