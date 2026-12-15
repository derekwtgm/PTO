# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 240 min of samples, platform win32, engine trusted 5.36 build 7f8469d8a33cab7f
- jobs: 10667, unexpected 0, skipped 0

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 6.2 MB growth (allowed 87.7), slope 0.02 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 8.4 MB growth (allowed 96), slope 0.018 MB/min |
| handles of the service bounded | yes | PASS | -0.1 (allowed 64, first third 247.1, last third 247) |
| threads of the service bounded | yes | PASS | -0.2 (allowed 4, first third 13.2, last third 13) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 10667 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1441.3 -> 1644.3 ms (limit 2412) |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 10.6 -> 11.2 ms (limit 265.9) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 821 | 821 | 1443.2 | done:native-calculation x821 |
| calc-cached | 821 | 821 | 621.6 | done:native-calculation x821 |
| calc-hand | 2462 | 2462 | 828.8 | done:native-calculation x932, done:none:no-strategy-row x1386, done:none:strategy-not-trained x144 |
| calc-budget | 821 | 821 | 1241.1 | done:native-calculation x821 |
| calc-cancel | 821 | 821 | 1955.2 | cancelled:none:analysis-cancelled x821 |
| engine-restart | 821 | 821 | 226.4 | identity:200:ok,engines:200,status:200,select:200/200 x821 |
| train-interrupt | 820 | 820 | 1587.8 | paused>completed>stored x820 |
| calc-memory | 820 | 820 | 1852 | done:none:solver-training-incomplete x820 |
| train-corrupt | 820 | 820 | 335.5 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x820 |
| engine-broken | 820 | 820 | 211.7 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x820 |
| train-cancel | 820 | 820 | 506.6 | cancelled x820 |
