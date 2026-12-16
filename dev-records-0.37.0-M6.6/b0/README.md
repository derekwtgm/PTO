# B0 baseline: Workbench 6.5 tools with the final EightMax 5.36 build

- Run: GitHub Actions run 49688348770 (study workflow on branch ccr-ab3e3f30-rbo5vj, request commit 4ce70f0b, round `m66-b0`).
- Attempt 1: shard decisions62-13 failed because its runner was lost (job log not available: BlobNotFound; step "run the shard" never finished after 2 h 12 min). Its results are on `m65-study-results/49688348770`; they are incomplete and are not used.
- Attempt 2 (re-run of the failed jobs only): every shard succeeded. cov134: 10/10 shards, 134 lines, no timeouts. decisions62: 23/23 shards, 978 lines, no timeouts. Results branch `m65-study-results/49688348770-attempt-2`; the files here are copies (local paths hidden).
- Engine: EightMax 5.36 Linux release build 7f8469d8a33cab7f. Workbench tools: 6.5 RC2 tree 199bf55. Settings as in 6.5 (recorded in each report).
- Note: `decisions62.md` prints "Engine: not recorded"; that is a 6.5 tool limitation (the B1 tool records the engine build per cell).

## Result (reproduces the baseline stated in the 6.6 prompt exactly)

| street | produced | quality-approved |
|---|---:|---:|
| preflop | 68/71 | 6/71 |
| flop | 15/22 | 12/22 |
| turn | 16/20 | 12/20 |
| river | 16/21 | 16/21 |
| all | 115/134 | 46/134 |

Failed quality checks: ev-ci95 64, continuation-fallback 53, row-trained 3. Heads-up memory refusals: 16 (flop 7, turn 4, river 5).
Continuation fallback above 0.25 in 53 of 81 measured cells; maximum 1.0. 16 preflop stage-0 budgets stopped at the table limit
(2^24 rows, about 355k-379k of 500k deals) and were trained at 250k.
