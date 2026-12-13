# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 60 min of samples, platform linux, engine dev-override 5.36 build 4ad76a7d1c929d0c
- jobs: 4066, unexpected 0, skipped 0

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 14.3 MB growth (allowed 101.4), slope 0.225 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 14.3 MB growth (allowed 89.5), slope 0.225 MB/min |
| fds of the service bounded | yes | PASS | 0 (allowed 8, first third 24, last third 24) |
| threads of the service bounded | yes | PASS | 0 (allowed 4, first third 11, last third 11) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 4066 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1216.8 -> 1218.6 ms (limit 2075.2) |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 8.5 -> 8.5 ms (limit 262.8) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 313 | 313 | 1217.7 | done:native-calculation x313 |
| calc-cached | 313 | 313 | 608.6 | done:native-calculation x313 |
| calc-hand | 939 | 939 | 619.5 | done:native-calculation x358, done:none:no-strategy-row x526, done:none:strategy-not-trained x55 |
| calc-budget | 313 | 313 | 1018.6 | done:native-calculation x313 |
| calc-cancel | 313 | 313 | 1825.3 | cancelled:none:analysis-cancelled x313 |
| engine-restart | 313 | 313 | 18.8 | identity:200:ok,engines:200,status:200,select:not-tried x313 |
| train-interrupt | 313 | 313 | 1059.7 | paused>completed>stored x313 |
| calc-memory | 313 | 313 | 1619.2 | done:none:solver-training-incomplete x313 |
| train-corrupt | 312 | 312 | 218.4 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x312 |
| engine-broken | 312 | 312 | 150.8 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x312 |
| train-cancel | 312 | 312 | 344.7 | cancelled x312 |
