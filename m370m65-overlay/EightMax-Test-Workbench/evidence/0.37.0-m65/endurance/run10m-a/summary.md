# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 10 min of samples, platform linux, engine dev-override 5.36 build ef359583d4288fdc
- jobs: 485, unexpected 0

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | -5.5 MB growth (allowed 95.4), slope -0.826 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | -5.8 MB growth (allowed 83.9), slope -0.906 MB/min |
| fds of the service bounded | yes | PASS | 0 (allowed 8, first third 22, last third 22) |
| threads of the service bounded | yes | PASS | 0 (allowed 4, first third 11, last third 11) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 485 jobs, 0 unexpected, 0 without an answer |
| per-job time drift (calc-ref total) | yes | PASS | 1831 -> 1621.3 ms (limit 2996.5) |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 21 -> 21.9 ms (limit 281.6) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 38 | 38 | 1634.9 | done:native-calculation x38 |
| calc-cached | 38 | 38 | 613.9 | done:native-calculation x38 |
| calc-hand | 112 | 112 | 852 | done:native-calculation x44, done:none:no-strategy-row x61, done:none:strategy-not-trained x7 |
| calc-budget | 38 | 38 | 2243.3 | done:none:no-strategy-row x38 |
| calc-cancel | 37 | 37 | 1824.5 | cancelled:none:analysis-cancelled x37 |
| engine-restart | 37 | 37 | 23.6 | identity:200:ok,engines:200,status:200,select:not-tried x37 |
| train-interrupt | 37 | 37 | 1398.2 | paused>completed>stored x37 |
| calc-memory | 37 | 37 | 2267.5 | done:none:solver-training-incomplete x37 |
| train-corrupt | 37 | 37 | 307.3 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x37 |
| engine-broken | 37 | 37 | 212.9 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x37 |
| train-cancel | 37 | 37 | 403.6 | cancelled x37 |
