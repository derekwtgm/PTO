# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **FAIL**
- run: 60.1 min of samples, platform win32, engine trusted 5.37 build 7f6da16c6019e6a4
- jobs: 860, unexpected 0, skipped 0
- suite m66, profile 1h

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | -6.7 MB growth (allowed 87.7), slope -0.611 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | -0.9 MB growth (allowed 94.7), slope -0.649 MB/min |
| handles of the service bounded | yes | PASS | -0.2 (allowed 64, first third 249.2, last third 249) |
| threads of the service bounded | yes | PASS | -0.6 (allowed 4, first third 13.6, last third 13) |
| no orphan process (after every job and at the end) | yes | FAIL | 228 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 860 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1655 -> 1666.8 ms (limit 2732.5) |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 13.1 -> 14.5 ms (limit 269.6) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 40 | 40 | 1657.4 | done:native-calculation x40 |
| run-postflop-mccfr | 40 | 40 | 3990.6 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x40 |
| calc-cached | 39 | 39 | 627.1 | done:native-calculation x39 |
| run-hu-dcfr | 39 | 39 | 3366.9 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x39 |
| calc-hand | 117 | 117 | 1031.2 | done:native-calculation x47, done:none:no-strategy-row x63, done:none:strategy-not-trained x7 |
| run-3way | 39 | 39 | 2972.1 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x39 |
| calc-budget | 39 | 39 | 1454.9 | done:native-calculation x39 |
| run-linked | 39 | 39 | 6667.8 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x39 |
| calc-cancel | 39 | 39 | 2397.9 | cancelled:none:analysis-cancelled x39 |
| run-cache | 39 | 39 | 9584.2 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x37 |
| engine-restart | 39 | 39 | 412.8 | identity:200:ok,engines:200,status:200,select:200/200 x39 |
| engine-switch | 39 | 39 | 1287.4 | select:eightmax-5.35:ok,analysis:native-calculation:2e68f567199245a4,select:eightmax-5.36:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-5.35,current:eightmax-5.35 x39 |
| train-interrupt | 39 | 39 | 2107.5 | paused>completed>stored x39 |
| run-checkpoint | 39 | 39 | 6770.8 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x39 |
| calc-memory | 39 | 39 | 2067 | done:none:solver-training-incomplete x39 |
| run-memory | 39 | 39 | 1703.7 | failed:error:solver-training-incomplete x39 |
| train-corrupt | 39 | 39 | 421.5 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x39 |
| run-cancel | 39 | 39 | 2397.6 | cancelled x39 |
| engine-broken | 39 | 39 | 322.2 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x39 |
| train-cancel | 39 | 39 | 980.4 | cancelled x39 |

## Per-kind verdicts (suite m66, profile 1h)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | FAIL | 40 | 40 | 0 | 0 | 11 / 0 | 0..0 | 0.8 | 1657.4 (1655 -> 1666.8) |
| run-postflop-mccfr | FAIL | 40 | 40 | 0 | 0 | 11 / 0 | 0..0 | 2.1 | 3990.6 (3976.6 -> 4206.5) |
| calc-cached | FAIL | 39 | 39 | 0 | 0 | 11 / 0 | 0..0 | -1.4 | 627.1 (628.1 -> 625.8) |
| run-hu-dcfr | FAIL | 39 | 39 | 0 | 0 | 11 / 0 | 0..0 | 7.1 | 3366.9 (3361.5 -> 3588.5) |
| calc-hand | FAIL | 117 | 117 | 0 | 0 | 31 / 0 | 0..0 | 0.4 | 1031.2 (1034.4 -> 1131.6) |
| run-3way | FAIL | 39 | 39 | 0 | 0 | 11 / 0 | 0..0 | -7.9 | 2972.1 (2982.5 -> 3164.7) |
| calc-budget | FAIL | 39 | 39 | 0 | 0 | 11 / 0 | 0..0 | 3.6 | 1454.9 (1444.5 -> 1646.7) |
| run-linked | FAIL | 39 | 39 | 0 | 0 | 11 / 0 | 0..0 | 6.8 | 6667.8 (6495.8 -> 6883.3) |
| calc-cancel | FAIL | 39 | 39 | 0 | 0 | 12 / 0 | 0..0 | 0 | 2397.9 (2356.6 -> 2412.1) |
| run-cache | FAIL | 39 | 39 | 0 | 0 | 10 / 0 | 0..0 | -8 | 9584.2 (9544.9 -> 10000.4) |
| engine-restart | FAIL | 39 | 39 | 0 | 0 | 10 / 0 | 0..0 | 2.9 | 412.8 (407.9 -> 436.4) |
| engine-switch | FAIL | 39 | 39 | 0 | 0 | 10 / 0 | 0..0 | -4 | 1287.4 (1260.7 -> 1337.6) |
| train-interrupt | FAIL | 39 | 39 | 0 | 0 | 10 / 0 | -2..0 | 7.6 | 2107.5 (2089.9 -> 2224.1) |
| run-checkpoint | FAIL | 39 | 39 | 0 | 0 | 9 / 0 | 0..0 | -5.5 | 6770.8 (6673 -> 7006.3) |
| calc-memory | FAIL | 39 | 39 | 0 | 0 | 10 / 0 | 0..0 | 0 | 2067 (2060 -> 2267.9) |
| run-memory | FAIL | 39 | 39 | 0 | 0 | 10 / 0 | 0..0 | 0.1 | 1703.7 (1694.2 -> 1709.1) |
| train-corrupt | FAIL | 39 | 39 | 0 | 0 | 10 / 0 | 0..0 | 0 | 421.5 (411.2 -> 427.2) |
| run-cancel | FAIL | 39 | 39 | 0 | 0 | 9 / 0 | 0..0 | 0 | 2397.6 (2397.1 -> 2405) |
| engine-broken | FAIL | 39 | 39 | 0 | 0 | 10 / 0 | 0..3 | -1.6 | 322.2 (318.7 -> 348.5) |
| train-cancel | FAIL | 39 | 39 | 0 | 0 | 10 / 0 | 0..0 | 2.2 | 980.4 (967.6 -> 1017.1) |
