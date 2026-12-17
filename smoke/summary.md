# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform win32, engine trusted 5.37 build 7f6da16c6019e6a4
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
| calc-ref | 3 | 3 | 1856.8 | done:native-calculation x3 |
| run-postflop-mccfr | 3 | 3 | 4590.5 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-cached | 3 | 3 | 833 | done:native-calculation x3 |
| run-hu-dcfr | 3 | 3 | 3554 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x3 |
| calc-hand | 7 | 7 | 1037.1 | done:native-calculation x4, done:none:no-strategy-row x2, done:none:strategy-not-trained x1 |
| run-3way | 3 | 3 | 3356.9 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-budget | 3 | 3 | 828.8 | done:native-calculation x3 |
| run-linked | 3 | 3 | 7439.2 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x3 |
| calc-cancel | 3 | 3 | 2105.6 | cancelled:none:analysis-cancelled x3 |
| run-cache | 3 | 3 | 13733 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x1 |
| engine-restart | 2 | 2 | 458.5 | identity:200:ok,engines:200,status:200,select:200/200 x2 |
| engine-switch | 2 | 2 | 1378.8 | select:eightmax-5.35:ok,analysis:native-calculation:2e68f567199245a4,select:eightmax-5.36:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-5.35,current:eightmax-5.35 x2 |
| train-interrupt | 2 | 2 | 2295.6 | paused>completed>stored x2 |
| run-checkpoint | 2 | 2 | 7249 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x2 |
| calc-memory | 2 | 2 | 2274.8 | done:none:solver-training-incomplete x2 |
| run-memory | 2 | 2 | 1725.7 | failed:error:solver-training-incomplete x2 |
| train-corrupt | 2 | 2 | 462.8 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x2 |
| run-cancel | 2 | 2 | 2015.6 | cancelled x2 |
| engine-broken | 2 | 2 | 374.1 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x2 |
| train-cancel | 2 | 2 | 991.5 | cancelled x2 |

## Per-kind verdicts (suite m66)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 8.5 | 1856.8 (2114.1 -> 1856.8) |
| run-postflop-mccfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -8.3 | 4590.5 (4664 -> 4584.7) |
| calc-cached | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -0.2 | 833 (632.2 -> 834.6) |
| run-hu-dcfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 2.9 | 3554 (3349.8 -> 3554) |
| calc-hand | PASS | 7 | 7 | 0 | 0 | 0 / 0 | 0..0 | 1.4 | 1037.1 (1039.6 -> 731.9) |
| run-3way | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 3356.9 (3343.6 -> 3921) |
| calc-budget | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 5 | 828.8 (635.6 -> 1661.2) |
| run-linked | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 21.4 | 7439.2 (7439.2 -> 11841.3) |
| calc-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -12 | 2105.6 (1829.9 -> 2433.3) |
| run-cache | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -5.9 | 13733 (16169.2 -> 10602.4) |
| engine-restart | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -3.6 | 458.5 (460 -> -) |
| engine-switch | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 3.8 | 1378.8 (1370.3 -> -) |
| train-interrupt | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 2.6 | 2295.6 (2295.7 -> -) |
| run-checkpoint | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -4.7 | 7249 (7289.7 -> -) |
| calc-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 4.3 | 2274.8 (2278.8 -> 2270.8) |
| run-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -3.9 | 1725.7 (- -> 1723.7) |
| train-corrupt | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 15.8 | 462.8 (- -> 479.5) |
| run-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -17.9 | 2015.6 (- -> 2111.3) |
| engine-broken | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 2.3 | 374.1 (- -> 372.6) |
| train-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 2 | 991.5 (- -> 982.5) |
