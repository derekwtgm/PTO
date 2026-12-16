# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 240 min of samples, platform linux, engine dev-override 5.37 build 7f6da16c6019e6a4
- jobs: 7269, unexpected 0, skipped 0
- suite m66, profile 4h

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 12.4 MB growth (allowed 123.5), slope 0.005 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 12.7 MB growth (allowed 111.6), slope 0.005 MB/min |
| fds of the service bounded | yes | PASS | 0 (allowed 8, first third 24, last third 24) |
| threads of the service bounded | yes | PASS | 0 (allowed 4, first third 11, last third 11) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 7269 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1419.6 -> 1418.3 ms (limit 2379.3) |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 9.2 -> 8.8 ms (limit 263.8) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 331 | 331 | 1418.9 | done:native-calculation x331 |
| run-postflop-mccfr | 331 | 331 | 3471.9 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x331 |
| calc-cached | 331 | 331 | 610.1 | done:native-calculation x331 |
| run-hu-dcfr | 331 | 331 | 2657 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x331 |
| calc-hand | 991 | 991 | 816.1 | done:native-calculation x377, done:none:no-strategy-row x557, done:none:strategy-not-trained x57 |
| run-3way | 331 | 331 | 2468.3 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x331 |
| calc-budget | 331 | 331 | 1218.5 | done:native-calculation x331 |
| run-linked | 331 | 331 | 5684.8 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x331 |
| calc-cancel | 331 | 331 | 1822.2 | cancelled:none:analysis-cancelled x331 |
| run-cache | 330 | 330 | 7358.6 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x328 |
| engine-restart | 330 | 330 | 20.7 | identity:200:ok,engines:200,status:200,select:not-tried x330 |
| engine-switch | 330 | 330 | 874 | select:eightmax-endurance-a:ok,analysis:native-calculation:7f6da16c6019e6a4,select:eightmax-endurance-b:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-endurance-a,current:eightmax-endurance-a x330 |
| train-interrupt | 330 | 330 | 1233.8 | paused>completed>stored x330 |
| run-checkpoint | 330 | 330 | 5094.4 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x330 |
| calc-memory | 330 | 330 | 1822.3 | done:none:solver-training-incomplete x330 |
| run-memory | 330 | 330 | 1448.3 | failed:error:solver-training-incomplete x330 |
| train-corrupt | 330 | 330 | 264.4 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x330 |
| run-cancel | 330 | 330 | 1853.8 | cancelled x330 |
| engine-broken | 330 | 330 | 239.2 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x330 |
| train-cancel | 330 | 330 | 406.2 | cancelled x330 |

## Per-kind verdicts (suite m66, profile 4h)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 331 | 331 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1418.9 (1419.6 -> 1418.3) |
| run-postflop-mccfr | PASS | 331 | 331 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 3471.9 (3478.1 -> 3281.1) |
| calc-cached | PASS | 331 | 331 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 610.1 (610.6 -> 609.6) |
| run-hu-dcfr | PASS | 331 | 331 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2657 (2658.8 -> 2653.9) |
| calc-hand | PASS | 991 | 991 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 816.1 (816.5 -> 815.3) |
| run-3way | PASS | 331 | 331 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 2468.3 (2473 -> 2463.4) |
| calc-budget | PASS | 331 | 331 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1218.5 (1218.6 -> 1218.5) |
| run-linked | PASS | 331 | 331 | 0 | 0 | 0 / 0 | 0..0 | 0.4 | 5684.8 (5693 -> 5496) |
| calc-cancel | PASS | 331 | 331 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1822.2 (1822.6 -> 1821.6) |
| run-cache | PASS | 330 | 330 | 0 | 0 | 0 / 0 | 0..0 | -0.2 | 7358.6 (7366.6 -> 7342.7) |
| engine-restart | PASS | 330 | 330 | 0 | 0 | 0 / 0 | 0..0 | 0 | 20.7 (20.5 -> 20.6) |
| engine-switch | PASS | 330 | 330 | 0 | 0 | 0 / 0 | 0..0 | 0 | 874 (881.7 -> 863.4) |
| train-interrupt | PASS | 330 | 330 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1233.8 (1238 -> 1211.8) |
| run-checkpoint | PASS | 330 | 330 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 5094.4 (5099.2 -> 5087) |
| calc-memory | PASS | 330 | 330 | 0 | 0 | 0 / 0 | 0..5 | 0 | 1822.3 (1823.4 -> 1821.2) |
| run-memory | PASS | 330 | 330 | 0 | 0 | 0 / 0 | -5..0 | 0 | 1448.3 (1450.1 -> 1251.2) |
| train-corrupt | PASS | 330 | 330 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 264.4 (265.1 -> 262.8) |
| run-cancel | PASS | 330 | 330 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1853.8 (1853.2 -> 1853.8) |
| engine-broken | PASS | 330 | 330 | 0 | 0 | 0 / 0 | 0..0 | 0 | 239.2 (236.8 -> 239) |
| train-cancel | PASS | 330 | 330 | 0 | 0 | 0 / 0 | 0..0 | 0 | 406.2 (408 -> 402.9) |
