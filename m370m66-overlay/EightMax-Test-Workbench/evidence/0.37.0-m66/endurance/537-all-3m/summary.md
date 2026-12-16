# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3.1 min of samples, platform linux, engine dev-override 5.37 build 7f6da16c6019e6a4
- jobs: 81, unexpected 0, skipped 0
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 81 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 4 | 4 | 1620.9 | done:native-calculation x4 |
| run-postflop-mccfr | 4 | 4 | 3911.8 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x4 |
| calc-cached | 4 | 4 | 612.3 | done:native-calculation x4 |
| run-hu-dcfr | 4 | 4 | 2766.5 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x4 |
| calc-hand | 11 | 11 | 818.8 | done:native-calculation x6, done:none:no-strategy-row x4, done:none:strategy-not-trained x1 |
| run-3way | 4 | 4 | 2690 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x4 |
| calc-budget | 4 | 4 | 1020.1 | done:native-calculation x4 |
| run-linked | 4 | 4 | 6409 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x4 |
| calc-cancel | 4 | 4 | 1673.8 | cancelled:none:analysis-cancelled x4 |
| run-cache | 4 | 4 | 9400.1 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x2 |
| engine-restart | 4 | 4 | 28.7 | identity:200:ok,engines:200,status:200,select:not-tried x4 |
| engine-switch | 4 | 4 | 922.9 | select:eightmax-endurance-a:ok,analysis:native-calculation:7f6da16c6019e6a4,select:eightmax-endurance-b:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-endurance-a,current:eightmax-endurance-a x4 |
| train-interrupt | 4 | 4 | 1331.2 | paused>completed>stored x4 |
| run-checkpoint | 4 | 4 | 5423.1 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x4 |
| calc-memory | 3 | 3 | 2227.4 | done:none:solver-training-incomplete x3 |
| run-memory | 3 | 3 | 1654.8 | failed:error:solver-training-incomplete x3 |
| train-corrupt | 3 | 3 | 304.1 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x3 |
| run-cancel | 3 | 3 | 1549.3 | cancelled x3 |
| engine-broken | 3 | 3 | 223.6 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x3 |
| train-cancel | 3 | 3 | 422.4 | cancelled x3 |

## Per-kind verdicts (suite m66)

| job kind | verdict | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1620.9 (1639.4 -> 1619.3) |
| run-postflop-mccfr | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 4.5 | 3911.8 (3934.6 -> 3896.6) |
| calc-cached | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 612.3 (614.6 -> 612.9) |
| run-hu-dcfr | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | -0.8 | 2766.5 (2869.9 -> 2653.7) |
| calc-hand | PASS | 11 | 11 | 0 | 0 | 0 / 0 | 0..0 | 0.2 | 818.8 (716.4 -> 1120.6) |
| run-3way | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | -0.2 | 2690 (2789.3 -> 2459.8) |
| calc-budget | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1020.1 (415.9 -> 2224.3) |
| run-linked | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 6409 (6515.4 -> 5964) |
| calc-cancel | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1673.8 (1229.4 -> 2123.6) |
| run-cache | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0.6 | 9400.1 (12240.5 -> 7946.4) |
| engine-restart | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 28.7 (49.4 -> 26.7) |
| engine-switch | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | -0.2 | 922.9 (898.5 -> 936.2) |
| train-interrupt | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 2.8 | 1331.2 (1333 -> 1339.4) |
| run-checkpoint | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | -1.8 | 5423.1 (5301.6 -> 5423.1) |
| calc-memory | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2227.4 (2227.4 -> 2232.8) |
| run-memory | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1654.8 (1654.8 -> 1659.9) |
| train-corrupt | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 304.1 (328.6 -> 304.1) |
| run-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1549.3 (1252.5 -> 1850) |
| engine-broken | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.5 | 223.6 (219 -> 237) |
| train-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 422.4 (422.4 -> 424.1) |
