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
| calc-ref | 3 | 3 | 1654.1 | done:native-calculation x3 |
| run-postflop-mccfr | 3 | 3 | 4594.5 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-cached | 3 | 3 | 627.3 | done:native-calculation x3 |
| run-hu-dcfr | 3 | 3 | 3498.7 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x3 |
| calc-hand | 7 | 7 | 1044 | done:native-calculation x4, done:none:no-strategy-row x2, done:none:strategy-not-trained x1 |
| run-3way | 3 | 3 | 3160.4 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-budget | 3 | 3 | 838.1 | done:native-calculation x3 |
| run-linked | 3 | 3 | 7070.6 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x3 |
| calc-cancel | 3 | 3 | 2096.6 | cancelled:none:analysis-cancelled x3 |
| run-cache | 3 | 3 | 12778 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x1 |
| engine-restart | 2 | 2 | 403.9 | identity:200:ok,engines:200,status:200,select:200/200 x2 |
| engine-switch | 2 | 2 | 1450.9 | select:eightmax-5.35:ok,analysis:native-calculation:2e68f567199245a4,select:eightmax-5.36:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-5.35,current:eightmax-5.35 x2 |
| train-interrupt | 2 | 2 | 3070.3 | paused>completed>stored x2 |
| run-checkpoint | 2 | 2 | 10860.4 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x2 |
| calc-memory | 2 | 2 | 2277.5 | done:none:solver-training-incomplete x2 |
| run-memory | 2 | 2 | 1719.2 | failed:error:solver-training-incomplete x2 |
| train-corrupt | 2 | 2 | 452.7 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x2 |
| run-cancel | 2 | 2 | 1993.6 | cancelled x2 |
| engine-broken | 2 | 2 | 312.2 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x2 |
| train-cancel | 2 | 2 | 977.1 | cancelled x2 |

## Per-kind verdicts (suite m66)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 1.1 | 1654.1 (3336.5 -> 1645.7) |
| run-postflop-mccfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 12 | 4594.5 (4594.5 -> 4000.3) |
| calc-cached | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 627.3 (627.3 -> 631.7) |
| run-hu-dcfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 3.3 | 3498.7 (3427.3 -> 3498.7) |
| calc-hand | PASS | 7 | 7 | 0 | 0 | 0 / 0 | 0..0 | -2.5 | 1044 (1044.4 -> 728.7) |
| run-3way | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 9.6 | 3160.4 (3008.5 -> 3160.4) |
| calc-budget | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 3 | 838.1 (632.2 -> 1454.8) |
| run-linked | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 14.4 | 7070.6 (6514 -> 7070.6) |
| calc-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -16.9 | 2096.6 (1749.8 -> 2403.2) |
| run-cache | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 12.4 | 12778 (14567 -> 9412.3) |
| engine-restart | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 403.9 (405.5 -> -) |
| engine-switch | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 2.2 | 1450.9 (1166.8 -> -) |
| train-interrupt | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 8.1 | 3070.3 (2160.8 -> -) |
| run-checkpoint | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -7.2 | 10860.4 (6657.2 -> -) |
| calc-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -0.4 | 2277.5 (2279.8 -> 2275.1) |
| run-memory | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -1.1 | 1719.2 (1716.6 -> 1721.8) |
| train-corrupt | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -3.4 | 452.7 (- -> 471.8) |
| run-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 1 | 1993.6 (- -> 2169) |
| engine-broken | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 312.2 (- -> 309.2) |
| train-cancel | PASS | 2 | 2 | 0 | 0 | 0 / 0 | 0..0 | 2.2 | 977.1 (- -> 995.6) |
