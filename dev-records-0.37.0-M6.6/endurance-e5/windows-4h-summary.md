# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 240 min of samples, platform win32, engine trusted 5.37 build 7f6da16c6019e6a4
- jobs: 4959, unexpected 0, skipped 0
- suite m66, profile 4h

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | -2.1 MB growth (allowed 90.9), slope -0.072 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 8.8 MB growth (allowed 98.8), slope -0.031 MB/min |
| handles of the service bounded | yes | PASS | -0.1 (allowed 64, first third 249.1, last third 249) |
| threads of the service bounded | yes | PASS | -0.1 (allowed 4, first third 13.1, last third 13) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 4959 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1650.1 -> 1747.6 ms (limit 2725.1) |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 11.2 -> 11 ms (limit 266.8) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 226 | 226 | 1839.8 | done:native-calculation x226 |
| run-postflop-mccfr | 226 | 226 | 4184.9 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x226 |
| calc-cached | 226 | 226 | 623 | done:native-calculation x226 |
| run-hu-dcfr | 226 | 226 | 3560.1 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x226 |
| calc-hand | 676 | 676 | 1030.4 | done:native-calculation x258, done:none:no-strategy-row x379, done:none:strategy-not-trained x39 |
| run-3way | 226 | 226 | 3145.2 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x226 |
| calc-budget | 226 | 226 | 1444.5 | done:native-calculation x226 |
| run-linked | 226 | 226 | 7024.8 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x226 |
| calc-cancel | 226 | 226 | 2200 | cancelled:none:analysis-cancelled x226 |
| run-cache | 225 | 225 | 9728.5 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x223 |
| engine-restart | 225 | 225 | 355.4 | identity:200:ok,engines:200,status:200,select:200/200 x225 |
| engine-switch | 225 | 225 | 1300.4 | select:eightmax-5.35:ok,analysis:native-calculation:2e68f567199245a4,select:eightmax-5.36:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-5.35,current:eightmax-5.35 x225 |
| train-interrupt | 225 | 225 | 2219.9 | paused>completed>stored x225 |
| run-checkpoint | 225 | 225 | 6937.8 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x225 |
| calc-memory | 225 | 225 | 2453.5 | done:none:solver-training-incomplete x225 |
| run-memory | 225 | 225 | 1895.6 | failed:error:solver-training-incomplete x225 |
| train-corrupt | 225 | 225 | 435.9 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x225 |
| run-cancel | 225 | 225 | 2249.2 | cancelled x225 |
| engine-broken | 225 | 225 | 271.7 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x225 |
| train-cancel | 225 | 225 | 1041.1 | cancelled x225 |

## Per-kind verdicts (suite m66, profile 4h)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 226 | 226 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1839.8 (1650.1 -> 1747.6) |
| run-postflop-mccfr | PASS | 226 | 226 | 0 | 0 | 0 / 0 | 0..1 | 0.2 | 4184.9 (4182.7 -> 4161.8) |
| calc-cached | PASS | 226 | 226 | 0 | 0 | 0 / 0 | -1..0 | -0.1 | 623 (622.9 -> 623.1) |
| run-hu-dcfr | PASS | 226 | 226 | 0 | 0 | 0 / 0 | 0..1 | 4.1 | 3560.1 (3531.6 -> 3549.8) |
| calc-hand | PASS | 676 | 676 | 0 | 0 | 0 / 0 | -1..0 | 0.1 | 1030.4 (1029.2 -> 1029.8) |
| run-3way | PASS | 226 | 226 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 3145.2 (3145.4 -> 3131.3) |
| calc-budget | PASS | 226 | 226 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1444.5 (1445 -> 1438.3) |
| run-linked | PASS | 226 | 226 | 0 | 0 | 0 / 0 | 0..1 | 18 | 7024.8 (6826 -> 6864.3) |
| calc-cancel | PASS | 226 | 226 | 0 | 0 | 0 / 0 | 0..1 | 0 | 2200 (2192.9 -> 2187.9) |
| run-cache | PASS | 225 | 225 | 0 | 0 | 0 / 0 | -1..0 | -3.6 | 9728.5 (9740.1 -> 9316.6) |
| engine-restart | PASS | 225 | 225 | 0 | 0 | 0 / 0 | 0..0 | 8.8 | 355.4 (369.8 -> 351.7) |
| engine-switch | PASS | 225 | 225 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1300.4 (1280 -> 1300.8) |
| train-interrupt | PASS | 225 | 225 | 0 | 0 | 0 / 0 | -1..0 | 0.4 | 2219.9 (2182.3 -> 2224.5) |
| run-checkpoint | PASS | 225 | 225 | 0 | 0 | 0 / 0 | 0..1 | -2.9 | 6937.8 (6947.6 -> 6822.8) |
| calc-memory | PASS | 225 | 225 | 0 | 0 | 0 / 0 | -1..0 | 0 | 2453.5 (2448.6 -> 2456.6) |
| run-memory | PASS | 225 | 225 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1895.6 (1892.6 -> 1813.4) |
| train-corrupt | PASS | 225 | 225 | 0 | 0 | 0 / 0 | 0..0 | 0 | 435.9 (429.4 -> 427.4) |
| run-cancel | PASS | 225 | 225 | 0 | 0 | 0 / 0 | -2..0 | 0 | 2249.2 (2358.6 -> 2240.3) |
| engine-broken | PASS | 225 | 225 | 0 | 0 | 0 / 0 | 0..3 | 12.7 | 271.7 (282.2 -> 263.5) |
| train-cancel | PASS | 225 | 225 | 0 | 0 | 0 / 0 | -1..0 | 0 | 1041.1 (967 -> 1088.9) |
