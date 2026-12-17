# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 60 min of samples, platform win32, engine trusted 5.37 build 7f6da16c6019e6a4
- jobs: 1064, unexpected 0, skipped 0
- suite m66, profile 1h

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 28.5 MB growth (allowed 86.8), slope 1.072 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 36.4 MB growth (allowed 93.1), slope 1.213 MB/min |
| handles of the service bounded | yes | PASS | -0.2 (allowed 64, first third 249.2, last third 249) |
| threads of the service bounded | yes | PASS | -0.5 (allowed 4, first third 13.5, last third 13) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 1064 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 2064.6 -> 2057 ms (limit 3346.8) |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 16.7 -> 13.5 ms (limit 275) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 49 | 49 | 2062 | done:native-calculation x49 |
| run-postflop-mccfr | 49 | 49 | 5014.7 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x49 |
| calc-cached | 49 | 49 | 832.6 | done:native-calculation x49 |
| run-hu-dcfr | 49 | 49 | 4191.9 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x49 |
| calc-hand | 145 | 145 | 1237.5 | done:native-calculation x56, done:none:no-strategy-row x82, done:none:strategy-not-trained x7 |
| run-3way | 49 | 49 | 3627.5 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x49 |
| calc-budget | 49 | 49 | 1658.2 | done:native-calculation x49 |
| run-linked | 49 | 49 | 8362.3 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x49 |
| calc-cancel | 48 | 48 | 2403.6 | cancelled:none:analysis-cancelled x48 |
| run-cache | 48 | 48 | 11477.7 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x46 |
| engine-restart | 48 | 48 | 512.8 | identity:200:ok,engines:200,status:200,select:200/200 x48 |
| engine-switch | 48 | 48 | 1522.2 | select:eightmax-5.35:ok,analysis:native-calculation:2e68f567199245a4,select:eightmax-5.36:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-5.35,current:eightmax-5.35 x48 |
| train-interrupt | 48 | 48 | 2522.8 | paused>completed>stored x48 |
| run-checkpoint | 48 | 48 | 7917.2 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x48 |
| calc-memory | 48 | 48 | 2490 | done:none:solver-training-incomplete x48 |
| run-memory | 48 | 48 | 1939.9 | failed:error:solver-training-incomplete x48 |
| train-corrupt | 48 | 48 | 470 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x48 |
| run-cancel | 48 | 48 | 2461.1 | cancelled x48 |
| engine-broken | 48 | 48 | 402.5 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x48 |
| train-cancel | 48 | 48 | 1175.2 | cancelled x48 |

## Per-kind verdicts (suite m66, profile 1h)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 49 | 49 | 0 | 0 | 0 / 0 | 0..0 | 8.5 | 2062 (2064.6 -> 2057) |
| run-postflop-mccfr | PASS | 49 | 49 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 5014.7 (4846.1 -> 4825.8) |
| calc-cached | PASS | 49 | 49 | 0 | 0 | 0 / 0 | 0..0 | 0 | 832.6 (835.3 -> 827.7) |
| run-hu-dcfr | PASS | 49 | 49 | 0 | 0 | 0 / 0 | 0..0 | 6.6 | 4191.9 (4203.7 -> 4007.5) |
| calc-hand | PASS | 145 | 145 | 0 | 0 | 0 / 0 | 0..0 | 0.2 | 1237.5 (1237.5 -> 1245.1) |
| run-3way | PASS | 49 | 49 | 0 | 0 | 0 / 0 | 0..0 | -9.4 | 3627.5 (3623.4 -> 3607.7) |
| calc-budget | PASS | 49 | 49 | 0 | 0 | 0 / 0 | 0..0 | 2.6 | 1658.2 (1659.7 -> 1657.5) |
| run-linked | PASS | 49 | 49 | 0 | 0 | 0 / 0 | 0..0 | 11.8 | 8362.3 (8373.7 -> 8167.3) |
| calc-cancel | PASS | 48 | 48 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2403.6 (2395.6 -> 2403.6) |
| run-cache | PASS | 48 | 48 | 0 | 0 | 0 / 0 | 0..0 | 4.9 | 11477.7 (11534.8 -> 11141.7) |
| engine-restart | PASS | 48 | 48 | 0 | 0 | 0 / 0 | 0..0 | 6.9 | 512.8 (521.8 -> 484.8) |
| engine-switch | PASS | 48 | 48 | 0 | 0 | 0 / 0 | -2..0 | -5.8 | 1522.2 (1520.9 -> 1497.4) |
| train-interrupt | PASS | 48 | 48 | 0 | 0 | 0 / 0 | 0..0 | 6.4 | 2522.8 (2515.5 -> 2522.8) |
| run-checkpoint | PASS | 48 | 48 | 0 | 0 | 0 / 0 | 0..0 | -3.7 | 7917.2 (7931.9 -> 7701.1) |
| calc-memory | PASS | 48 | 48 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2490 (2484.6 -> 2576.7) |
| run-memory | PASS | 48 | 48 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1939.9 (1937.4 -> 1923) |
| train-corrupt | PASS | 48 | 48 | 0 | 0 | 0 / 0 | 0..0 | 0 | 470 (471.1 -> 467.4) |
| run-cancel | PASS | 48 | 48 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2461.1 (2517.2 -> 2422.6) |
| engine-broken | PASS | 48 | 48 | 0 | 0 | 0 / 0 | 0..3 | -0.1 | 402.5 (411.4 -> 373.1) |
| train-cancel | PASS | 48 | 48 | 0 | 0 | 0 / 0 | 0..0 | 3.6 | 1175.2 (1167.1 -> 1176.4) |
