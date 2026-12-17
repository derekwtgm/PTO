# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **FAIL**
- run: 240 min of samples, platform win32, engine trusted 5.37 build 7f6da16c6019e6a4
- jobs: 4703, unexpected 1, skipped 0
- suite m66, profile 4h

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 0.2 MB growth (allowed 90.1), slope -0.018 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 9.2 MB growth (allowed 98.9), slope 0 MB/min |
| handles of the service bounded | yes | PASS | 0 (allowed 64, first third 249, last third 249) |
| threads of the service bounded | yes | PASS | -0.1 (allowed 4, first third 13.1, last third 13) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | FAIL | 337 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | FAIL | 4703 jobs, 1 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 1855.3 -> 2056 ms (limit 3033) |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 13.3 -> 12.6 ms (limit 269.9) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 214 | 214 | 1862.4 | done:native-calculation x214 |
| run-postflop-mccfr | 214 | 214 | 4572 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x214 |
| calc-cached | 214 | 214 | 823.8 | done:native-calculation x214 |
| run-hu-dcfr | 214 | 214 | 3741 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x214 |
| calc-hand | 641 | 641 | 1049.7 | done:native-calculation x246, done:none:no-strategy-row x358, done:none:strategy-not-trained x37 |
| run-3way | 214 | 214 | 3344.5 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x214 |
| calc-budget | 214 | 214 | 1648.3 | done:native-calculation x214 |
| run-linked | 214 | 213 | 7294 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x213, failed:error:-:preflop>flop>turn x1 |
| calc-cancel | 214 | 214 | 2395.3 | cancelled:none:analysis-cancelled x214 |
| run-cache | 214 | 214 | 10568.5 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x212 |
| engine-restart | 214 | 214 | 427.5 | identity:200:ok,engines:200,status:200,select:200/200 x214 |
| engine-switch | 214 | 214 | 1436.5 | select:eightmax-5.35:ok,analysis:native-calculation:2e68f567199245a4,select:eightmax-5.36:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-5.35,current:eightmax-5.35 x214 |
| train-interrupt | 214 | 214 | 2312.3 | paused>completed>stored x214 |
| run-checkpoint | 214 | 214 | 7211.4 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x214 |
| calc-memory | 214 | 214 | 2457.3 | done:none:solver-training-incomplete x214 |
| run-memory | 214 | 214 | 1725.9 | failed:error:solver-training-incomplete x214 |
| train-corrupt | 213 | 213 | 454.2 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x213 |
| run-cancel | 213 | 213 | 2405.5 | cancelled x213 |
| engine-broken | 213 | 213 | 345.9 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x213 |
| train-cancel | 213 | 213 | 1036.6 | cancelled x213 |

## Per-kind verdicts (suite m66, profile 4h)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 1862.4 (1855.3 -> 2056) |
| run-postflop-mccfr | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..0 | 0.4 | 4572 (4480.2 -> 4587.8) |
| calc-cached | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 823.8 (822.5 -> 827.4) |
| run-hu-dcfr | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..0 | 7.3 | 3741 (3579.6 -> 3753.5) |
| calc-hand | PASS | 641 | 641 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 1049.7 (1044.7 -> 1229.2) |
| run-3way | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..1 | -0.3 | 3344.5 (3336 -> 3369) |
| calc-budget | PASS | 214 | 214 | 0 | 0 | 0 / 0 | -1..0 | 0 | 1648.3 (1647.1 -> 1653.6) |
| run-linked | FAIL | 214 | 213 | 1 | 0 | 0 / 0 | 0..0 | 8.7 | 7294 (7123 -> 7475.1) |
| calc-cancel | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2395.3 (2373.5 -> 2398.5) |
| run-cache | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..0 | -6.7 | 10568.5 (10399.8 -> 10613.1) |
| engine-restart | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..0 | 11.6 | 427.5 (431 -> 426.3) |
| engine-switch | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 1436.5 (1412.9 -> 1470) |
| train-interrupt | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..0 | 4.8 | 2312.3 (2274.8 -> 2357.2) |
| run-checkpoint | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..0 | -5.5 | 7211.4 (7187.7 -> 7368.1) |
| calc-memory | PASS | 214 | 214 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 2457.3 (2269.6 -> 2469.7) |
| run-memory | PASS | 214 | 214 | 0 | 0 | 0 / 0 | -2..0 | 0.1 | 1725.9 (1725.3 -> 1898.2) |
| train-corrupt | PASS | 213 | 213 | 0 | 0 | 0 / 0 | 0..0 | 0 | 454.2 (452.6 -> 472.1) |
| run-cancel | PASS | 213 | 213 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2405.5 (2405 -> 2405.6) |
| engine-broken | PASS | 213 | 213 | 0 | 0 | 0 / 0 | 0..3 | 9.6 | 345.9 (347.9 -> 347.5) |
| train-cancel | PASS | 213 | 213 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 1036.6 (1003.4 -> 1065) |
