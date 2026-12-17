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
| calc-ref | 3 | 3 | 1849.6 | done:native-calculation x3 |
| run-postflop-mccfr | 3 | 3 | 4426 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-cached | 3 | 3 | 624.5 | done:native-calculation x3 |
| run-hu-dcfr | 3 | 3 | 3749.8 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x3 |
| calc-hand | 7 | 7 | 1035.1 | done:native-calculation x4, done:none:no-strategy-row x2, done:none:strategy-not-trained x1 |
| run-3way | 3 | 3 | 3378.5 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-budget | 3 | 3 | 827.2 | done:native-calculation x3 |
| run-linked | 3 | 3 | 7515.8 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x3 |
| calc-cancel | 2 | 2 | 1798.7 | cancelled:none:analysis-cancelled x2 |
| run-cache | 2 | 2 | 15739.1 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1 |
| engine-restart | 2 | 2 | 441.1 | identity:200:ok,engines:200,status:200,select:200/200 x2 |
| engine-switch | 2 | 2 | 2006.1 | select:eightmax-5.35:ok,analysis:native-calculation:2e68f567199245a4,select:eightmax-5.36:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-5.35,current:eightmax-5.35 x2 |
| train-interrupt | 2 | 2 | 3844.6 | paused>completed>stored x2 |
| run-checkpoint | 2 | 2 | 7442.3 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x2 |
| calc-memory | 2 | 2 | 2461.3 | done:none:solver-training-incomplete x2 |
| run-memory | 2 | 2 | 1901.1 | failed:error:solver-training-incomplete x2 |
| train-corrupt | 2 | 2 | 382.1 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x2 |
| run-cancel | 2 | 2 | 1843.1 | cancelled x2 |
| engine-broken | 2 | 2 | 294.4 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x2 |
| train-cancel | 2 | 2 | 1049.6 | cancelled x2 |

## Per-kind verdicts (suite m66)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -2.7 | 1849.6 (2303.9 -> 1650.1) |
| run-postflop-mccfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 23.6 | 4426 (4236.8 -> 4567.7) |
| calc-cached | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 624.5 (624.5 -> 624.5) |
| run-hu-dcfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.2 | 3749.8 (3329.4 -> 3749.8) |
| calc-hand | PASS | 7 | 7 | 0 | 0 | 0 / 0 | 0..0 | -0.9 | 1035.1 (1041.9 -> 834.4) |
| run-3way | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 3378.5 (2954.6 -> 3381.3) |
| calc-budget | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 3.1 | 827.2 (423.8 -> 1443) |
| run-linked | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 25.8 | 7515.8 (6633.5 -> 21917.3) |
| calc-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -16.7 | 1798.7 (1741.9 -> -) |
| run-cache | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -9 | 15739.1 (17513.1 -> -) |
| engine-restart | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 8.4 | 441.1 (490.1 -> -) |
| engine-switch | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -4.7 | 2006.1 (2692.9 -> -) |
| train-interrupt | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -1.6 | 3844.6 (5457.9 -> -) |
| run-checkpoint | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 0.9 | 7442.3 (7889.4 -> 6995.2) |
| calc-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 0.4 | 2461.3 (- -> 2466.5) |
| run-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 0.9 | 1901.1 (- -> 1895.2) |
| train-corrupt | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -3.3 | 382.1 (- -> 421.8) |
| run-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 0.9 | 1843.1 (- -> 2099.8) |
| engine-broken | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 4.5 | 294.4 (- -> 295.7) |
| train-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 1.2 | 1049.6 (- -> 1167.5) |
