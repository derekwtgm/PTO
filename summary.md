# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 60 min of samples, platform win32, engine trusted 5.35 build 2e68f567199245a4
- jobs: 2767, unexpected 0, skipped 0

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 4 MB growth (allowed 85), slope 0.154 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 10.2 MB growth (allowed 92.1), slope 0.151 MB/min |
| handles of the service bounded | yes | PASS | -0.3 (allowed 64, first third 247.3, last third 247) |
| threads of the service bounded | yes | PASS | -0.5 (allowed 4, first third 13.5, last third 13) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 2767 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1447.4 -> 1442.4 ms (limit 2421) |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 10.9 -> 10.6 ms (limit 266.4) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 213 | 213 | 1446.6 | done:native-calculation x213 |
| calc-cached | 213 | 213 | 619.3 | done:native-calculation x213 |
| calc-hand | 639 | 639 | 830 | done:native-calculation x244, done:none:no-strategy-row x358, done:none:strategy-not-trained x37 |
| calc-budget | 213 | 213 | 1237.4 | done:native-calculation x213 |
| calc-cancel | 213 | 213 | 1963.7 | cancelled:none:analysis-cancelled x213 |
| engine-restart | 213 | 213 | 132 | identity:200:ok,engines:200,status:200,select:200/200 x213 |
| train-interrupt | 213 | 213 | 1680.1 | paused>completed>stored x213 |
| calc-memory | 213 | 213 | 1234 | done:none:solver-training-incomplete x213 |
| train-corrupt | 213 | 213 | 378.5 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x213 |
| engine-broken | 212 | 212 | 181.1 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x212 |
| train-cancel | 212 | 212 | 535 | cancelled x212 |
