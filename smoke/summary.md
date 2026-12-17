# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform win32, engine trusted 5.37 build 7f6da16c6019e6a4
- jobs: 52, unexpected 0, skipped 0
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 52 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 3 | 3 | 1846.4 | done:native-calculation x3 |
| run-postflop-mccfr | 3 | 3 | 4901.8 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-cached | 3 | 3 | 629.8 | done:native-calculation x3 |
| run-hu-dcfr | 3 | 3 | 3777 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x3 |
| calc-hand | 7 | 7 | 1050 | done:native-calculation x4, done:none:no-strategy-row x2, done:none:strategy-not-trained x1 |
| run-3way | 3 | 3 | 3968.8 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-budget | 3 | 3 | 833.1 | done:native-calculation x3 |
| run-linked | 3 | 3 | 7702.9 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x3 |
| calc-cancel | 2 | 2 | 2048 | cancelled:none:analysis-cancelled x2 |
| run-cache | 2 | 2 | 21449.6 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1 |
| engine-restart | 2 | 2 | 416.9 | identity:200:ok,engines:200,status:200,select:200/200 x2 |
| engine-switch | 2 | 2 | 1322.2 | select:eightmax-5.35:ok,analysis:native-calculation:2e68f567199245a4,select:eightmax-5.36:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-5.35,current:eightmax-5.35 x2 |
| train-interrupt | 2 | 2 | 2368.5 | paused>completed>stored x2 |
| run-checkpoint | 2 | 2 | 7222.3 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x2 |
| calc-memory | 2 | 2 | 2593.8 | done:none:solver-training-incomplete x2 |
| run-memory | 2 | 2 | 1712.9 | failed:error:solver-training-incomplete x2 |
| train-corrupt | 2 | 2 | 518.9 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x2 |
| run-cancel | 2 | 2 | 1954.4 | cancelled x2 |
| engine-broken | 2 | 2 | 319.2 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x2 |
| train-cancel | 2 | 2 | 1035.5 | cancelled x2 |

## Per-kind verdicts (suite m66)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 1846.4 (2341.3 -> 1654.6) |
| run-postflop-mccfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 18.5 | 4901.8 (4901.8 -> 4412.8) |
| calc-cached | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -14.1 | 629.8 (629.4 -> 632.5) |
| run-hu-dcfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 5.6 | 3777 (3757.4 -> 3777) |
| calc-hand | PASS | 7 | 7 | 0 | 0 | 0 / 0 | 0..0 | 0.2 | 1050 (1046.6 -> 1050) |
| run-3way | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.3 | 3968.8 (3968.8 -> 4229.5) |
| calc-budget | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 3.1 | 833.1 (638.4 -> 1453.9) |
| run-linked | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 6.1 | 7702.9 (8061.8 -> 7509.6) |
| calc-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 2048 (1977 -> -) |
| run-cache | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -6.1 | 21449.6 (16750.5 -> -) |
| engine-restart | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 6.5 | 416.9 (428.6 -> 405.2) |
| engine-switch | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -3.9 | 1322.2 (1244.4 -> 1400) |
| train-interrupt | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 0.5 | 2368.5 (2142.1 -> 2594.8) |
| run-checkpoint | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 1.1 | 7222.3 (6757.2 -> 7687.3) |
| calc-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 11.4 | 2593.8 (2490 -> 2697.6) |
| run-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -5.5 | 1712.9 (- -> 1719.7) |
| train-corrupt | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 2.4 | 518.9 (- -> 548.2) |
| run-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 1954.4 (- -> 2113.5) |
| engine-broken | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 0.6 | 319.2 (- -> 325.5) |
| train-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -3.3 | 1035.5 (- -> 1022.6) |
