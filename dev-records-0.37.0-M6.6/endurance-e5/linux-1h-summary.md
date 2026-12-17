# Endurance run (tools/endurance-0370m65.cjs)

- verdict: **PASS**
- run: 60 min of samples, platform linux, engine dev-override 5.37 build 7f6da16c6019e6a4
- jobs: 1389, unexpected 0, skipped 0
- suite m66, profile 1h

| rule | judged | result | detail |
|---|---|---|---|
| memory: service working set / RSS (growthOf, unchanged) | yes | PASS | 24.1 MB growth (allowed 102.5), slope 0.026 MB/min |
| memory: service private bytes (growthOf, unchanged) | yes | PASS | 23.9 MB growth (allowed 90.6), slope 0.005 MB/min |
| fds of the service bounded | yes | PASS | 0 (allowed 8, first third 24, last third 24) |
| threads of the service bounded | yes | PASS | 0 (allowed 4, first third 11, last third 11) |
| no orphan process (after every job and at the end) | yes | PASS | 0 finding(s) |
| no temp file left (after every job and at the end) | yes | PASS | 0 finding(s) |
| caches and the store within their limits | yes | PASS | 0 finding(s) |
| every job with its expected outcome; the service answers after every job | yes | PASS | 1389 jobs, 0 unexpected, 0 without an answer |
| no skipped job (a skipped job is never counted as passed) | yes | PASS | 0 skipped |
| per-job time drift (calc-ref total) | yes | PASS | 2026.8 -> 2024.3 ms (limit 3290.2) |
| every job kind of the cycle ran (suite m66) | yes | PASS | 20 kinds ran |
| per-job time drift (calc-ref Workbench side) | yes | PASS | 11.9 -> 11.7 ms (limit 267.8) |

| job kind | jobs | ok | median ms | outcomes |
|---|---|---|---|---|
| calc-ref | 64 | 64 | 2024.6 | done:native-calculation x64 |
| run-postflop-mccfr | 64 | 64 | 4689.2 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x64 |
| calc-cached | 64 | 64 | 813.6 | done:native-calculation x64 |
| run-hu-dcfr | 63 | 63 | 3483.7 | done:insufficiently-trained:hu-dcfr:preflop>flop>turn x63 |
| calc-hand | 189 | 189 | 1020.7 | done:native-calculation x72, done:none:no-strategy-row x105, done:none:strategy-not-trained x12 |
| run-3way | 63 | 63 | 3294.5 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop x63 |
| calc-budget | 63 | 63 | 1622.6 | done:native-calculation x63 |
| run-linked | 63 | 63 | 7524.2 | done:insufficiently-trained:mw-mccfr-postflop:preflop>flop>turn>river x63 |
| calc-cancel | 63 | 63 | 1827.8 | cancelled:none:analysis-cancelled x63 |
| run-cache | 63 | 63 | 10003.8 | uncached:done[trained,trained],cached1:done[trained,trained],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[trained,store-hit],cached2:done[store-hit,store-hit],same:true x1, uncached:done[trained,trained],cached1:done[store-hit,store-hit],cached2:done[store-hit,store-hit],same:true x61 |
| engine-restart | 63 | 63 | 21.1 | identity:200:ok,engines:200,status:200,select:not-tried x63 |
| engine-switch | 63 | 63 | 1178.2 | select:eightmax-endurance-a:ok,analysis:native-calculation:7f6da16c6019e6a4,select:eightmax-endurance-b:ok,analysis:native-calculation:7f8469d8a33cab7f,rollback:eightmax-endurance-a,current:eightmax-endurance-a x63 |
| train-interrupt | 63 | 63 | 1635.6 | paused>completed>stored x63 |
| run-checkpoint | 63 | 63 | 6718.4 | paused>resumed>done[continued,trained],sessions:2,sameAsUninterrupted:true x63 |
| calc-memory | 63 | 63 | 2626.5 | done:none:solver-training-incomplete x63 |
| run-memory | 63 | 63 | 1870.6 | failed:error:solver-training-incomplete x63 |
| train-corrupt | 63 | 63 | 354.6 | checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt x63 |
| run-cancel | 63 | 63 | 1865.9 | cancelled x63 |
| engine-broken | 63 | 63 | 271.8 | verify:engine-not-runnable,analysis:none:engine-selected-rejected x63 |
| train-cancel | 63 | 63 | 489.8 | cancelled x63 |

## Per-kind verdicts (suite m66, profile 1h)

| job kind | kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4) | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |
|---|---|---|---|---|---|---|---|---|---|
| calc-ref | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | 2 | 2024.6 (2026.8 -> 2024.3) |
| run-postflop-mccfr | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | -2 | 4689.2 (4898.9 -> 4616.5) |
| calc-cached | PASS | 64 | 64 | 0 | 0 | 0 / 0 | 0..0 | 2 | 813.6 (815.4 -> 813.5) |
| run-hu-dcfr | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | -2.2 | 3483.7 (3681.9 -> 3481.8) |
| calc-hand | PASS | 189 | 189 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 1020.7 (1023.8 -> 1019.9) |
| run-3way | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 3294.5 (3493.5 -> 3289.3) |
| calc-budget | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1622.6 (1821.9 -> 1621.9) |
| run-linked | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0.5 | 7524.2 (7758.5 -> 7517) |
| calc-cancel | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1827.8 (1830.9 -> 1826.7) |
| run-cache | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | -0.3 | 10003.8 (10615.5 -> 9838.6) |
| engine-restart | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 21.1 (21.2 -> 21.1) |
| engine-switch | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 5.5 | 1178.2 (1221.6 -> 1176.5) |
| train-interrupt | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | -3.4 | 1635.6 (1691.4 -> 1612.2) |
| run-checkpoint | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0.1 | 6718.4 (6941.8 -> 6588.8) |
| calc-memory | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..5 | 0 | 2626.5 (2630.9 -> 2429.6) |
| run-memory | PASS | 63 | 63 | 0 | 0 | 0 / 0 | -5..0 | 0 | 1870.6 (1876.5 -> 1870.2) |
| train-corrupt | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 354.6 (368 -> 354.4) |
| run-cancel | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 0 | 1865.9 (1867 -> 1867.1) |
| engine-broken | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | 15.5 | 271.8 (275 -> 272.3) |
| train-cancel | PASS | 63 | 63 | 0 | 0 | 0 / 0 | 0..0 | -15.8 | 489.8 (501.7 -> 488.1) |
