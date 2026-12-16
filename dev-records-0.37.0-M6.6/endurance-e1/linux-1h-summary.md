# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 60 min of samples, platform linux, engine dev-override 5.37 build 7f6da16c6019e6a4
- jobs: 1397, unexpected 0, skipped 0
- suite m66, profile 1h

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 52.7 MB growth (allowed 104.6), slope 1.275 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 52.8 MB growth (allowed 92.5), slope 1.283 MB/min |
| fds of the service bounded | yes | PASS | 0 (allowed 8, first third 24, last third 24) |
| threads of the service bounded | yes | PASS | 0 (allowed 4, first third 11, last third 11) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 1397 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 2025.9 -> 1824.8 ms (limit 3288.9) |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 12.3 -> 12.1 ms (limit 268.4) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 64 | 64 | 1827 | done:native-calculation x64 |
| run-postflop-mccfr | 64 | 64 | 4699.6 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x64 |
| calc-cached | 64 | 64 | 813.4 | done:native-calculation x64 |
| run-hu-dcfr | 64 | 64 | 3481.4 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x64 |
| calc-hand | 191 | 191 | 1021.3 | done:native-calculation x73, done:none:no-strategy-row x106, done:none:strategy-not-trained x12 |
| run-3way | 64 | 64 | 3292.4 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x64 |
| calc-budget | 64 | 64 | 1628.6 | done:native-calculation x64 |
| run-linked | 64 | 64 | 7558.2 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x64 |
| calc-cancel | 64 | 64 | 1836.9 | cancelled:none:analysis-cancelled x64 |
| run-cache | 64 | 64 | 9779.9 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x62 |
| engine-restart | 63 | 63 | 24.7 | identity:200:ok,engines:200,status:200,select:not-tried x63 |
| engine-switch | 63 | 63 | 1146.8 | select:eightmax-endurance-a:ok,analysis:native-calculation:7f6da16c6019e6a4,select:eightmax-endurance-b:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-endurance-a,current:eightmax-endurance-a x63 |
| train-interrupt | 63 | 63 | 1516.5 | paused>completed>stored x63 |
| run-checkpoint | 63 | 63 | 6527.9 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x63 |
| calc-memory | 63 | 63 | 2430.3 | done:none:solver-training-incomplete x63 |
| run-memory | 63 | 63 | 1871.7 | failed:error:solver-training-incomplete x63 |
| train-corrupt | 63 | 63 | 331.2 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x63 |
| run-cancel | 63 | 63 | 1877 | cancelled x63 |
| engine-broken | 63 | 63 | 240.6 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x63 |
| train-cancel | 63 | 63 | 473.8 | cancelled x63 |

## Per-kind verdicts (suite m66, profile 1h)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1827 (2025.9 -> 1824.8) |
| run-postflop-mccfr | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 4699.6 (5103.5 -> 4406.3) |
| calc-cached | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | -0.1 | 813.4 (816.8 -> 812.8) |
| run-hu-dcfr | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | 0 | 3481.4 (3699.9 -> 3383.4) |
| calc-hand | PASS | 191 | 191 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 1021.3 (1021.5 -> 1022.7) |
| run-3way | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 3292.4 (3497.4 -> 3191.1) |
| calc-budget | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1628.6 (1828.7 -> 1630.9) |
| run-linked | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | 0.5 | 7558.2 (8135.5 -> 7347.6) |
| calc-cancel | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1836.9 (1837.1 -> 1838.2) |
| run-cache | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | 0 | 9779.9 (10619.5 -> 9495) |
| engine-restart | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 24.7 (24.2 -> 26.8) |
| engine-switch | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1146.8 (1191.2 -> 1130.5) |
| train-interrupt | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1516.5 (1605 -> 1481.7) |
| run-checkpoint | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 6527.9 (6754.7 -> 6324) |
| calc-memory | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 2430.3 (2631.1 -> 2228.4) |
| run-memory | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1871.7 (1974.9 -> 1672.4) |
| train-corrupt | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 331.2 (357 -> 323.5) |
| run-cancel | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1877 (1876.4 -> 1876.2) |
| engine-broken | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 240.6 (238.1 -> 240.3) |
| train-cancel | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 473.8 (492.6 -> 465.4) |
