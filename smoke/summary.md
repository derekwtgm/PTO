# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3.1 min of samples, platform win32, engine trusted 5.37 build 7f6da16c6019e6a4
- jobs: 59, unexpected 0, skipped 0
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 59 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 3 | 3 | 1644.2 | done:native-calculation x3 |
| run-postflop-mccfr | 3 | 3 | 4032.7 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-cached | 3 | 3 | 634.8 | done:native-calculation x3 |
| run-hu-dcfr | 3 | 3 | 3177.1 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x3 |
| calc-hand | 8 | 8 | 1039.7 | done:native-calculation x5, done:none:no-strategy-row x2, done:none:strategy-not-trained x1 |
| run-3way | 3 | 3 | 2983.4 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-budget | 3 | 3 | 843.3 | done:native-calculation x3 |
| run-linked | 3 | 3 | 6458.3 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x3 |
| calc-cancel | 3 | 3 | 2104.1 | cancelled:none:analysis-cancelled x3 |
| run-cache | 3 | 3 | 12771.4 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x1 |
| engine-restart | 3 | 3 | 424 | identity:200:ok,engines:200,status:200,select:200/200 x3 |
| engine-switch | 3 | 3 | 1231.3 | select:eightmax-5.35:ok,analysis:native-calculation:2e68f567199245a4,select:eightmax-5.36:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-5.35,current:eightmax-5.35 x3 |
| train-interrupt | 3 | 3 | 2127.8 | paused>completed>stored x3 |
| run-checkpoint | 3 | 3 | 6768.3 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x3 |
| calc-memory | 2 | 2 | 2060.8 | done:none:solver-training-incomplete x2 |
| run-memory | 2 | 2 | 1725.5 | failed:error:solver-training-incomplete x2 |
| train-corrupt | 2 | 2 | 420.4 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x2 |
| run-cancel | 2 | 2 | 1956.9 | cancelled x2 |
| engine-broken | 2 | 2 | 318.8 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x2 |
| train-cancel | 2 | 2 | 913.2 | cancelled x2 |

## Per-kind verdicts (suite m66)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 8.8 | 1644.2 (1930.2 -> 1644.2) |
| run-postflop-mccfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -11.3 | 4032.7 (4222.3 -> 4032.7) |
| calc-cached | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 634.8 (639.9 -> 634.8) |
| run-hu-dcfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 7.3 | 3177.1 (3177.1 -> 4274.6) |
| calc-hand | PASS | 8 | 8 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 1039.7 (1055.2 -> 1350.6) |
| run-3way | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2983.4 (2983.4 -> 8903.6) |
| calc-budget | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 5.4 | 843.3 (633.3 -> 1457.9) |
| run-linked | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 10.3 | 6458.3 (6074.2 -> 6673.7) |
| calc-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2104.1 (1747.7 -> 2351.3) |
| run-cache | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -7.9 | 12771.4 (15096.1 -> 9607.9) |
| engine-restart | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -1.2 | 424 (415.6 -> 429.5) |
| engine-switch | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 5.6 | 1231.3 (1200.8 -> 1286.2) |
| train-interrupt | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 2.4 | 2127.8 (2132.8 -> 2100.5) |
| run-checkpoint | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 2.2 | 6768.3 (6636.2 -> 6768.3) |
| calc-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 21.5 | 2060.8 (2049.3 -> -) |
| run-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -27.9 | 1725.5 (1715.2 -> -) |
| train-corrupt | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 17.4 | 420.4 (399.2 -> -) |
| run-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -12.7 | 1956.9 (1814.8 -> -) |
| engine-broken | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -5.1 | 318.8 (315.3 -> 322.2) |
| train-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 5.6 | 913.2 (- -> 935.1) |
