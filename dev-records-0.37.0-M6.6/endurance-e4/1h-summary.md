# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **FAIL**
- run: 60.1 min of samples, platform win32, engine trusted 5.37 build 7f6da16c6019e6a4
- jobs: 1108, unexpected 0, skipped 0
- suite m66, profile 1h

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 5.6 MB growth (allowed 86.4), slope 0.222 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 13 MB growth (allowed 92.9), slope 0.085 MB/min |
| handles of the service bounded | yes | PASS | -0.2 (allowed 64, first third 249.2, last third 249) |
| threads of the service bounded | yes | PASS | -0.5 (allowed 4, first third 13.5, last third 13) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | FAIL | 238 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 1108 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1858.4 -> 1871.2 ms (limit 3037.6) |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 13.2 -> 12.9 ms (limit 269.9) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 51 | 51 | 1863 | done:native-calculation x51 |
| run-postflop-mccfr | 51 | 51 | 4808.4 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x51 |
| calc-cached | 51 | 51 | 626.6 | done:native-calculation x51 |
| run-hu-dcfr | 51 | 51 | 4013 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x51 |
| calc-hand | 151 | 151 | 1042.1 | done:native-calculation x58, done:none:no-strategy-row x84, done:none:strategy-not-trained x9 |
| run-3way | 51 | 51 | 3555.8 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x51 |
| calc-budget | 51 | 51 | 1637.3 | done:native-calculation x51 |
| run-linked | 51 | 51 | 8039.6 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x51 |
| calc-cancel | 50 | 50 | 2395.4 | cancelled:none:analysis-cancelled x50 |
| run-cache | 50 | 50 | 10750.5 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x48 |
| engine-restart | 50 | 50 | 400.6 | identity:200:ok,engines:200,status:200,select:200/200 x50 |
| engine-switch | 50 | 50 | 1425.7 | select:eightmax-5.35:ok,analysis:native-calculation:2e68f567199245a4,select:eightmax-5.36:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-5.35,current:eightmax-5.35 x50 |
| train-interrupt | 50 | 50 | 2467.1 | paused>completed>stored x50 |
| run-checkpoint | 50 | 50 | 7689.6 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x50 |
| calc-memory | 50 | 50 | 2676.5 | done:none:solver-training-incomplete x50 |
| run-memory | 50 | 50 | 1942.1 | failed:error:solver-training-incomplete x50 |
| train-corrupt | 50 | 50 | 527.8 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x50 |
| run-cancel | 50 | 50 | 2458.4 | cancelled x50 |
| engine-broken | 50 | 50 | 312.7 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x50 |
| train-cancel | 50 | 50 | 1133.8 | cancelled x50 |

## Per-kind verdicts (suite m66, profile 1h)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 51 | 51 | 0 | 0 | 0 / 0 | 0..0 | 8.5 | 1863 (1858.4 -> 1871.2) |
| run-postflop-mccfr | PASS | 51 | 51 | 0 | 0 | 0 / 0 | 0..0 | 0.3 | 4808.4 (4624.8 -> 4804.7) |
| calc-cached | PASS | 51 | 51 | 0 | 0 | 0 / 0 | 0..0 | 0.3 | 626.6 (630.7 -> 626.1) |
| run-hu-dcfr | PASS | 51 | 51 | 0 | 0 | 0 / 0 | 0..0 | 7 | 4013 (3993.6 -> 4184.3) |
| calc-hand | PASS | 151 | 151 | 0 | 0 | 0 / 0 | 0..0 | 2.3 | 1042.1 (1042.8 -> 1038) |
| run-3way | PASS | 51 | 51 | 0 | 0 | 0 / 0 | 0..0 | -6.9 | 3555.8 (3397.6 -> 3555.8) |
| calc-budget | PASS | 51 | 51 | 0 | 0 | 0 / 0 | 0..0 | 2.7 | 1637.3 (1656.1 -> 1452.2) |
| run-linked | PASS | 51 | 51 | 0 | 0 | 0 / 0 | 0..0 | 2.7 | 8039.6 (8042.4 -> 7950.4) |
| calc-cancel | PASS | 50 | 50 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2395.4 (2373.9 -> 2403.9) |
| run-cache | PASS | 50 | 50 | 0 | 0 | 0 / 0 | 0..0 | -6.2 | 10750.5 (10898.9 -> 10605.4) |
| engine-restart | PASS | 50 | 50 | 0 | 0 | 0 / 0 | 0..0 | 3.1 | 400.6 (400.6 -> 400.6) |
| engine-switch | PASS | 50 | 50 | 0 | 0 | 0 / 0 | 0..0 | -2.1 | 1425.7 (1409.8 -> 1437) |
| train-interrupt | PASS | 50 | 50 | 0 | 0 | 0 / 0 | 0..0 | 4.8 | 2467.1 (2510.4 -> 2431.8) |
| run-checkpoint | PASS | 50 | 50 | 0 | 0 | 0 / 0 | -2..0 | 0.1 | 7689.6 (7716.4 -> 7829.6) |
| calc-memory | PASS | 50 | 50 | 0 | 0 | 0 / 0 | 0..0 | -1.6 | 2676.5 (2474.7 -> 2680.1) |
| run-memory | PASS | 50 | 50 | 0 | 0 | 0 / 0 | 0..0 | 1 | 1942.1 (1923 -> 2124.6) |
| train-corrupt | PASS | 50 | 50 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 527.8 (491.2 -> 561.3) |
| run-cancel | PASS | 50 | 50 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2458.4 (2402.2 -> 2513) |
| engine-broken | PASS | 50 | 50 | 0 | 0 | 0 / 0 | 0..3 | -1 | 312.7 (314.2 -> 309.6) |
| train-cancel | PASS | 50 | 50 | 0 | 0 | 0 / 0 | 0..0 | 3.3 | 1133.8 (1126.6 -> 1154.3) |
