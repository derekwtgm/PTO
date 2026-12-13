# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 10 min of samples, platform linux, engine dev-override 5.36 build 5a3e3ca9760c913f
- jobs: 547, unexpected 0, skipped 0

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 6.3 MB growth (allowed 95), slope 0.171 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 6.8 MB growth (allowed 84.3), slope 0.289 MB/min |
| fds of the service bounded | yes | PASS | 0 (allowed 8, first third 22.1, last third 22) |
| threads of the service bounded | yes | PASS | 0 (allowed 4, first third 11, last third 11) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 547 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1828.6 -> 1827.1 ms (limit 2992.9) |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 29.3 -> 23.5 ms (limit 294) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 43 | 43 | 1640.8 | done:native-calculation x43 |
| calc-cached | 42 | 42 | 613.1 | done:native-calculation x42 |
| calc-hand | 126 | 126 | 835.3 | done:native-calculation x51, done:none:no-strategy-row x68, done:none:strategy-not-trained x7 |
| calc-budget | 42 | 42 | 1423.5 | done:native-calculation x42 |
| calc-cancel | 42 | 42 | 1824.6 | cancelled:none:analysis-cancelled x42 |
| engine-restart | 42 | 42 | 26.7 | identity:200:ok,engines:200,status:200,select:not-tried x42 |
| train-interrupt | 42 | 42 | 1453.9 | paused>completed>stored x42 |
| calc-memory | 42 | 42 | 2241.2 | done:none:solver-training-incomplete x42 |
| train-corrupt | 42 | 42 | 328.3 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x42 |
| engine-broken | 42 | 42 | 241.1 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x42 |
| train-cancel | 42 | 42 | 431.2 | cancelled x42 |
