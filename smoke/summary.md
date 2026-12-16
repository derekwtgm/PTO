# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform linux, engine dev-override 5.37 build 7f6da16c6019e6a4
- jobs: 84, unexpected 0, skipped 0
- suite m66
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 84 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 4 | 4 | 1537.9 | done:native-calculation x4 |
| run-postflop-mccfr | 4 | 4 | 3491.8 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x4 |
| calc-cached | 4 | 4 | 612.9 | done:native-calculation x4 |
| run-hu-dcfr | 4 | 4 | 2671.5 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x4 |
| calc-hand | 12 | 12 | 818 | done:native-calculation x7, done:none:no-strategy-row x4, done:none:strategy-not-trained x1 |
| run-3way | 4 | 4 | 2572 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x4 |
| calc-budget | 4 | 4 | 918 | done:native-calculation x4 |
| run-linked | 4 | 4 | 5907 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x4 |
| calc-cancel | 4 | 4 | 1672.3 | cancelled:none:analysis-cancelled x4 |
| run-cache | 4 | 4 | 8791.2 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x2 |
| engine-restart | 4 | 4 | 21 | identity:200:ok,engines:200,status:200,select:not-tried x4 |
| engine-switch | 4 | 4 | 877.9 | select:eightmax-endurance-a:ok,analysis:native-calculation:7f6da16c6019e6a4,select:eightmax-endurance-b:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-endurance-a,current:eightmax-endurance-a x4 |
| train-interrupt | 4 | 4 | 1309.3 | paused>completed>stored x4 |
| run-checkpoint | 4 | 4 | 5329.7 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x4 |
| calc-memory | 4 | 4 | 2025.2 | done:none:solver-training-incomplete x4 |
| run-memory | 4 | 4 | 1456.4 | failed:error:solver-training-incomplete x4 |
| train-corrupt | 3 | 3 | 289.8 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x3 |
| run-cancel | 3 | 3 | 1553 | cancelled x3 |
| engine-broken | 3 | 3 | 232.4 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x3 |
| train-cancel | 3 | 3 | 412.8 | cancelled x3 |

## Per-kind verdicts (suite m66)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1537.9 (1537.9 -> 1623.3) |
| run-postflop-mccfr | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0.7 | 3491.8 (3491.8 -> 3685.7) |
| calc-cached | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 612.9 (615.4 -> 610) |
| run-hu-dcfr | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 2671.5 (2671.5 -> 2861.8) |
| calc-hand | PASS | 12 | 12 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 818 (615.7 -> 1020.3) |
| run-3way | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2572 (2472 -> 2670.1) |
| calc-budget | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 918 (515.8 -> 2228) |
| run-linked | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 1.5 | 5907 (6064.6 -> 5893.2) |
| calc-cancel | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1672.3 (1228.8 -> 2122.2) |
| run-cache | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0.5 | 8791.2 (12031.8 -> 7574.4) |
| engine-restart | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 21 (51.1 -> 17.9) |
| engine-switch | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 877.9 (847.3 -> 883) |
| train-interrupt | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1309.3 (1205.9 -> 1309.3) |
| run-checkpoint | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 5329.7 (5329.1 -> 5220.6) |
| calc-memory | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2025.2 (1826.1 -> 2124.8) |
| run-memory | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1456.4 (1453.9 -> 1456.9) |
| train-corrupt | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 289.8 (267.9 -> 289.8) |
| run-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1553 (1248.3 -> 1854.5) |
| engine-broken | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 232.4 (232.4 -> 244.5) |
| train-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 412.8 (407.3 -> 413.6) |
