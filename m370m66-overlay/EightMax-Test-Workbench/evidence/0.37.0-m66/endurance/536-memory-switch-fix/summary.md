# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 2 min of samples, platform linux, engine dev-override 5.36 build 7f8469d8a33cab7f
- jobs: 90, unexpected 0, skipped 0
- suite m66, LIMITED by --kinds to run-memory,engine-switch (not the whole cycle)
- run shorter than 10 minutes: the trend rules are recorded, not judged (tools/resource-sampler-040.cjs rule)

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| memory: service private bytes (growthOf, unchanged) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| fds of the service bounded | no | recorded | run shorter than 10 minutes: recorded, not judged |
| threads of the service bounded | no | recorded | run shorter than 10 minutes: recorded, not judged |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 90 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| the whole cycle of the suite ran (no --kinds limit) | no | recorded | limited by --kinds to run-memory,engine-switch: recorded, not judged |
| every job kind of the cycle ran (suite m66) | yes | PASS | 2 kinds ran |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| engine-switch | 45 | 45 | 924.2 | select:eightmax-endurance-a:ok,analysis:native-calculation:7f8469d8a33cab7f,select:eightmax-endurance-b:ok,analysis:native-calculation:7f6da16c6019e6a4,rollback:eightmax-endurance-a,current:eightmax-endurance-a x45 |
| run-memory | 45 | 45 | 1645.6 | failed:error:solver-training-incomplete x45 |

## Per-kind verdicts (suite m66, LIMITED by --kinds to run-memory,engine-switch)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| engine-switch | PASS | 45 | 45 | 0 | 0 | 0 / 0 | 0..0 | 0 | 924.2 (923 -> 933.9) |
| run-memory | PASS | 45 | 45 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 1645.6 (1645.3 -> 1645.9) |
