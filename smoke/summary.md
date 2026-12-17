# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform linux, engine dev-override 5.37 build 7f6da16c6019e6a4
- jobs: 67, unexpected 0, skipped 0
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 67 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 4 | 4 | 2026.9 | done:native-calculation x4 |
| run-postflop-mccfr | 3 | 3 | 4901.6 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-cached | 3 | 3 | 818 | done:native-calculation x3 |
| run-hu-dcfr | 3 | 3 | 3678.6 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x3 |
| calc-hand | 9 | 9 | 1024.7 | done:native-calculation x5, done:none:no-strategy-row x3, done:none:strategy-not-trained x1 |
| run-3way | 3 | 3 | 3496 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-budget | 3 | 3 | 1021.8 | done:native-calculation x3 |
| run-linked | 3 | 3 | 7942.8 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x3 |
| calc-cancel | 3 | 3 | 1528.8 | cancelled:none:analysis-cancelled x3 |
| run-cache | 3 | 3 | 13088.4 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x1 |
| engine-restart | 3 | 3 | 27.8 | identity:200:ok,engines:200,status:200,select:not-tried x3 |
| engine-switch | 3 | 3 | 1222.4 | select:eightmax-endurance-a:ok,analysis:native-calculation:7f6da16c6019e6a4,select:eightmax-endurance-b:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-endurance-a,current:eightmax-endurance-a x3 |
| train-interrupt | 3 | 3 | 1691.9 | paused>completed>stored x3 |
| run-checkpoint | 3 | 3 | 6748.1 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x3 |
| calc-memory | 3 | 3 | 2632.6 | done:none:solver-training-incomplete x3 |
| run-memory | 3 | 3 | 1875.2 | failed:error:solver-training-incomplete x3 |
| train-corrupt | 3 | 3 | 359.7 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x3 |
| run-cancel | 3 | 3 | 1572.2 | cancelled x3 |
| engine-broken | 3 | 3 | 264.7 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x3 |
| train-cancel | 3 | 3 | 501.6 | cancelled x3 |

## Per-kind verdicts (suite m66)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2026.9 (1871.7 -> 2026.9) |
| run-postflop-mccfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.3 | 4901.6 (5342.7 -> -) |
| calc-cached | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 818 (821.6 -> 818) |
| run-hu-dcfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 3678.6 (3690.6 -> 3678.6) |
| calc-hand | PASS | 9 | 9 | 0 | 0 | 0 / 0 | 0..0 | 0.2 | 1024.7 (1222.4 -> 1628) |
| run-3way | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 1.8 | 3496 (3511.4 -> 3496) |
| calc-budget | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1021.8 (622 -> 1826.6) |
| run-linked | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.4 | 7942.8 (8087.2 -> 7942.8) |
| calc-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 1528.8 (1233.5 -> 1829.7) |
| run-cache | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 13088.4 (15141.2 -> 10644.2) |
| engine-restart | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 27.8 (75.4 -> 21.9) |
| engine-switch | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.7 | 1222.4 (1205.9 -> 1225.5) |
| train-interrupt | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 4.2 | 1691.9 (1664.4 -> 1691.9) |
| run-checkpoint | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -3.8 | 6748.1 (6748.1 -> 6951.5) |
| calc-memory | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2632.6 (2431.7 -> 2633.9) |
| run-memory | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1875.2 (1880 -> 1875.2) |
| train-corrupt | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 359.7 (358.4 -> 371.4) |
| run-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1572.2 (1268.8 -> 1871.1) |
| engine-broken | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 1.1 | 264.7 (250.7 -> 264.7) |
| train-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 501.6 (- -> 501.6) |
