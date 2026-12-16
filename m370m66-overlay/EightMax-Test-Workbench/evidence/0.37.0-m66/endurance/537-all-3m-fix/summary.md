# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **NOT JUDGED**
- run: 3 min of samples, platform linux, engine dev-override 5.37 build 7f6da16c6019e6a4
- jobs: 80, unexpected 0, skipped 0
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
| every job with its expected outcome; the service answers after every job | yes | PASS | 80 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | no | recorded | run shorter than 10 minutes: recorded, not judged |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | no | recorded | run shorter than 10 minutes: recorded, not judged |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 4 | 4 | 1630.7 | done:native-calculation x4 |
| run-postflop-mccfr | 4 | 4 | 3773.4 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x4 |
| calc-cached | 4 | 4 | 611.9 | done:native-calculation x4 |
| run-hu-dcfr | 4 | 4 | 2863.5 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x4 |
| calc-hand | 11 | 11 | 817.5 | done:native-calculation x6, done:none:no-strategy-row x4, done:none:strategy-not-trained x1 |
| run-3way | 4 | 4 | 2866.5 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x4 |
| calc-budget | 4 | 4 | 1119.5 | done:native-calculation x4 |
| run-linked | 4 | 4 | 6409.2 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x4 |
| calc-cancel | 4 | 4 | 1674.9 | cancelled:none:analysis-cancelled x4 |
| run-cache | 4 | 4 | 9519.4 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x2 |
| engine-restart | 4 | 4 | 22 | identity:200:ok,engines:200,status:200,select:not-tried x4 |
| engine-switch | 4 | 4 | 963.3 | select:eightmax-endurance-a:ok,analysis:native-calculation:7f6da16c6019e6a4,select:eightmax-endurance-b:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-endurance-a,current:eightmax-endurance-a x4 |
| train-interrupt | 4 | 4 | 1334.8 | paused>completed>stored x4 |
| run-checkpoint | 3 | 3 | 5526.2 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x3 |
| calc-memory | 3 | 3 | 2426.7 | done:none:solver-training-incomplete x3 |
| run-memory | 3 | 3 | 1656.8 | failed:error:solver-training-incomplete x3 |
| train-corrupt | 3 | 3 | 302.7 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x3 |
| run-cancel | 3 | 3 | 1550.1 | cancelled x3 |
| engine-broken | 3 | 3 | 230.9 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x3 |
| train-cancel | 3 | 3 | 428.5 | cancelled x3 |

## Per-kind verdicts (suite m66)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1630.7 (1645.5 -> 1627.3) |
| run-postflop-mccfr | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0.8 | 3773.4 (3891 -> 3868.8) |
| calc-cached | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 611.9 (616.1 -> 612) |
| run-hu-dcfr | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2863.5 (2759.4 -> 2877.1) |
| calc-hand | PASS | 11 | 11 | 0 | 0 | 0 / 0 | 0..0 | 0.2 | 817.5 (716 -> 1221.2) |
| run-3way | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0.9 | 2866.5 (2764.6 -> 2892.4) |
| calc-budget | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | -0.4 | 1119.5 (415.6 -> 2428.7) |
| run-linked | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 13.7 | 6409.2 (6313 -> 6523.7) |
| calc-cancel | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1674.9 (1237.3 -> 2130.8) |
| run-cache | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | -1.4 | 9519.4 (12246.9 -> 8008.2) |
| engine-restart | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 0 | 22 (56.4 -> 21.6) |
| engine-switch | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 1.4 | 963.3 (957.1 -> 987.4) |
| train-interrupt | PASS | 4 | 4 | 0 | 0 | 0 / 0 | 0..0 | 9.6 | 1334.8 (1330.3 -> 1384.3) |
| run-checkpoint | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 5526.2 (5526.2 -> 5696.4) |
| calc-memory | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2426.7 (2426.7 -> 2425.7) |
| run-memory | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1656.8 (1651.7 -> 1656.8) |
| train-corrupt | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 302.7 (333.6 -> 294.2) |
| run-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1550.1 (1251.7 -> 1849.8) |
| engine-broken | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 230.9 (239.2 -> 230.9) |
| train-cancel | PASS | 3 | 3 | 0 | 0 | 0 / 0 | 0..0 | 0 | 428.5 (423.3 -> 436.6) |
