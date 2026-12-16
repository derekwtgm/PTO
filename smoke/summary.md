# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform linux, engine dev-override 5.37 build 7f6da16c6019e6a4
- jobs: 68, unexpected 0, skipped 0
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 68 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 4 | 4 | 2027.9 | done:native-calculation x4 |
| run-postflop-mccfr | 4 | 4 | 4834.9 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x4 |
| calc-cached | 3 | 3 | 816.2 | done:native-calculation x3 |
| run-hu-dcfr | 3 | 3 | 3701.8 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x3 |
| calc-hand | 9 | 9 | 1024.1 | done:native-calculation x5, done:none:no-strategy-row x3, done:none:strategy-not-trained x1 |
| run-3way | 3 | 3 | 3503.1 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x3 |
| calc-budget | 3 | 3 | 820.9 | done:native-calculation x3 |
| run-linked | 3 | 3 | 7587.9 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x3 |
| calc-cancel | 3 | 3 | 1536 | cancelled:none:analysis-cancelled x3 |
| run-cache | 3 | 3 | 12912.7 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x1 |
| engine-restart | 3 | 3 | 23.5 | identity:200:ok,engines:200,status:200,select:not-tried x3 |
| engine-switch | 3 | 3 | 1154.2 | select:eightmax-endurance-a:ok,analysis:native-calculation:7f6da16c6019e6a4,select:eightmax-endurance-b:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-endurance-a,current:eightmax-endurance-a x3 |
| train-interrupt | 3 | 3 | 1539.4 | paused>completed>stored x3 |
| run-checkpoint | 3 | 3 | 6552.6 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x3 |
| calc-memory | 3 | 3 | 2434 | done:none:solver-training-incomplete x3 |
| run-memory | 3 | 3 | 1876.8 | failed:error:solver-training-incomplete x3 |
| train-corrupt | 3 | 3 | 339.9 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x3 |
| run-cancel | 3 | 3 | 1576.5 | cancelled x3 |
| engine-broken | 3 | 3 | 250 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x3 |
| train-cancel | 3 | 3 | 490.4 | cancelled x3 |

## Per-kind verdicts (suite m66)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 2 | 2027.9 (1854.6 -> 2027.1) |
| run-postflop-mccfr | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | -1 | 4834.9 (4771 -> 4909.8) |
| calc-cached | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 2 | 816.2 (823.1 -> 815.4) |
| run-hu-dcfr | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 13.9 | 3701.8 (3493.8 -> 3886.8) |
| calc-hand | PASS | 9 | 9 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1024.1 (1223.9 -> 1627.9) |
| run-3way | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 1.5 | 3503.1 (3503.1 -> 3506.1) |
| calc-budget | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 820.9 (623.7 -> 1827.5) |
| run-linked | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.6 | 7587.9 (7735.3 -> 7587.9) |
| calc-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1536 (1241.6 -> 1831.1) |
| run-cache | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.5 | 12912.7 (14510.2 -> 9617.9) |
| engine-restart | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 23.5 (58.1 -> 22.3) |
| engine-switch | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 12.8 | 1154.2 (1154.2 -> 1153.1) |
| train-interrupt | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -6.1 | 1539.4 (1539.4 -> 1487) |
| run-checkpoint | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -4.2 | 6552.6 (6555.9 -> 6549) |
| calc-memory | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2434 (2434 -> 2429.4) |
| run-memory | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1876.8 (1876.8 -> 1678.1) |
| train-corrupt | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 339.9 (339.9 -> 352.7) |
| run-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1576.5 (1278.6 -> 1878.7) |
| engine-broken | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 250 (256.9 -> 247) |
| train-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 490.4 (487.6 -> 490.4) |
