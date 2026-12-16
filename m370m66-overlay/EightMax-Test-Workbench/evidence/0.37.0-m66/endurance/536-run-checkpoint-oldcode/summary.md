# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 2.1 min of samples, platform linux, engine dev-override 5.36 build 7f8469d8a33cab7f
- jobs: 19, unexpected 0, skipped 19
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 19 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | no | recorded | 19 skipped job(s): run-checkpoint paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:no-reference: recorded, not judged |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| every job kind of the cycle ran (suite m66) | yes | PASS | 1 kinds ran |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| run-checkpoint | 19 | 0 | 6381.3 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:no-reference x19 |

## Per-kind verdicts (suite m66)

| job kind | verdict | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| run-checkpoint | SKIPPED | 19 | 0 | 0 | 19 | 0 / 0 | 0..0 | 0.3 | 6381.3 (6164.6 -> 6370) |
