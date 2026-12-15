# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 60 min of samples, platform linux, engine dev-override 5.36 build 7f8469d8a33cab7f
- jobs: 3979, unexpected 0, skipped 0

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 10.5 MB growth (allowed 99.2), slope 0.069 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 10.5 MB growth (allowed 87.3), slope 0.082 MB/min |
| fds of the service bounded | yes | PASS | 0 (allowed 8, first third 24, last third 24) |
| threads of the service bounded | yes | PASS | 0 (allowed 4, first third 11, last third 11) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 3979 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1416.7 -> 1417 ms (limit 2375.1) |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 7.7 -> 7.5 ms (limit 261.5) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 307 | 307 | 1416.4 | done:native-calculation x307 |
| calc-cached | 306 | 306 | 609.4 | done:native-calculation x306 |
| calc-hand | 918 | 918 | 813.3 | done:native-calculation x348, done:none:no-strategy-row x516, done:none:strategy-not-trained x54 |
| calc-budget | 306 | 306 | 1215.6 | done:native-calculation x306 |
| calc-cancel | 306 | 306 | 1817.9 | cancelled:none:analysis-cancelled x306 |
| engine-restart | 306 | 306 | 17.2 | identity:200:ok,engines:200,status:200,select:not-tried x306 |
| train-interrupt | 306 | 306 | 1128.3 | paused>completed>stored x306 |
| calc-memory | 306 | 306 | 1617.7 | done:none:solver-training-incomplete x306 |
| train-corrupt | 306 | 306 | 251.3 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x306 |
| engine-broken | 306 | 306 | 198.4 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x306 |
| train-cancel | 306 | 306 | 376.2 | cancelled x306 |
