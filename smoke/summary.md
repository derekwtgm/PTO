# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3.2 min of samples, platform win32, engine trusted 5.37 build 7f6da16c6019e6a4
- jobs: 54, unexpected 0, skipped 0
- suite m66
- run shorter than 10 minutes: the trend rules are recorded, not judged (tools/resource-sampler-040.cjs rule)

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| memory: service private bytes (growthOf, unchanged) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| handles of the service bounded | no | recorded | run shorter than 10 minutes: recorded, not judged |
| threads of the service bounded | no | recorded | run shorter than 10 minutes: recorded, not judged |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 54 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 3 | 3 | 2054.3 | done:native-calculation x3 |
| run-postflop-mccfr | 3 | 3 | 5029.9 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-cached | 3 | 3 | 835.3 | done:native-calculation x3 |
| run-hu-dcfr | 3 | 3 | 4020.6 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x3 |
| calc-hand | 7 | 7 | 1042.1 | done:native-calculation x4, done:none:no-strategy-row x2, done:none:strategy-not-trained x1 |
| run-3way | 3 | 3 | 3621.9 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-budget | 3 | 3 | 1048.2 | done:native-calculation x3 |
| run-linked | 3 | 3 | 8168.2 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x3 |
| calc-cancel | 3 | 3 | 2058.5 | cancelled:none:analysis-cancelled x3 |
| run-cache | 3 | 3 | 14843.7 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x1 |
| engine-restart | 2 | 2 | 532.7 | identity:200:ok,engines:200,status:200,select:200/200 x2 |
| engine-switch | 2 | 2 | 1448.2 | select:eightmax-5.35:ok,analysis:native-calculation:2e68f567199245a4,select:eightmax-5.36:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-5.35,current:eightmax-5.35 x2 |
| train-interrupt | 2 | 2 | 2576.8 | paused>completed>stored x2 |
| run-checkpoint | 2 | 2 | 7726.8 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x2 |
| calc-memory | 2 | 2 | 2480.6 | done:none:solver-training-incomplete x2 |
| run-memory | 2 | 2 | 1944.5 | failed:error:solver-training-incomplete x2 |
| train-corrupt | 2 | 2 | 470.6 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x2 |
| run-cancel | 2 | 2 | 1961.3 | cancelled x2 |
| engine-broken | 2 | 2 | 409.4 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x2 |
| train-cancel | 2 | 2 | 1159.6 | cancelled x2 |

## Per-kind verdicts (suite m66)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 8.4 | 2054.3 (2159.7 -> 2054.3) |
| run-postflop-mccfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -11 | 5029.9 (5068.9 -> 4893.2) |
| calc-cached | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 11.4 | 835.3 (852.5 -> 835.3) |
| run-hu-dcfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.5 | 4020.6 (4020.6 -> 4020.1) |
| calc-hand | PASS | 7 | 7 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1042.1 (1263.3 -> 741.8) |
| run-3way | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.2 | 3621.9 (3879.4 -> 3604.5) |
| calc-budget | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 3 | 1048.2 (641.9 -> 1673.7) |
| run-linked | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 19.9 | 8168.2 (8216.2 -> 8168.2) |
| calc-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -16.9 | 2058.5 (2017.5 -> 2407.2) |
| run-cache | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -8.5 | 14843.7 (16672.8 -> 11561.6) |
| engine-restart | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -6.5 | 532.7 (544 -> -) |
| engine-switch | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 6.8 | 1448.2 (1445.4 -> -) |
| train-interrupt | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 0.8 | 2576.8 (2440.7 -> -) |
| run-checkpoint | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -0.8 | 7726.8 (7658.3 -> 7795.2) |
| calc-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 8.3 | 2480.6 (2483.5 -> 2477.6) |
| run-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -10.7 | 1944.5 (- -> 1959) |
| train-corrupt | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -2.6 | 470.6 (- -> 470.6) |
| run-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 0.4 | 1961.3 (- -> 2107.8) |
| engine-broken | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 5.1 | 409.4 (- -> 403.2) |
| train-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -7.2 | 1159.6 (- -> 1159.4) |
