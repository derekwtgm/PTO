# Memory benchmark - EightMax Test Workbench 0.37.0 Milestone 6.5 (OFFLINE analysis)

Tool `tools/memory-bench-0370m65.cjs`, 2026-12-13T05:06:29.088Z. Machine: development machine (4 logical CPUs, shared with other agents) - Intel(R) Xeon(R) Processor, 4 logical CPUs, 16087 MiB RAM, linux. Load at start 1.46, at end 1.78. One thread per run.

| engine | build | SHA-256 |
|---|---|---|
| 5.36 | 5a3e3ca9760c913f | `c5d561b3b46ddf21f3b92c912a80319c5be8256e2253263ba50c04b8b0f03227` |

Spots:

## RSS and table size against deals

| engine | spot | memory MiB | deals asked | result | deals reached | peak RSS MiB | table MiB | table peak bytes | committed bytes (5.36) | rows | state bytes | wall s | scoring share (GPU bound) | load before |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

## The limit (deals asked: 10,000,000)

| engine | spot | memory MiB | deals asked | result | deals reached | peak RSS MiB | table MiB | table peak bytes | committed bytes (5.36) | rows | state bytes | wall s | scoring share (GPU bound) | load before |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

## Heads-up DCFR: --hu-estimate against the measured peak

| spot | cfg SHA-256 | nodes | estimate memMB | process floor MiB | memoryMiB | result | iterations | peak RSS MiB | peak - estimate MiB | comparison | seconds |
|---|---|---|---|---|---|---|---|---|---|---|---|
| flop | `c39073d0b69804c6...` | 606,714 | 2,568 | 49.3 | 2048 | refused by the engine before allocating (estimate 2568 MiB > memoryMiB 2048) | - | - | - | NOT a comparison: refused before allocating (estimate above the budget): measured peak NOT RUN | - |
| flop-third | `e8d8f18d657f3610...` | 606,714 | 1,683.8 | 39.3 | 2048 | solved 2 iteration(s) | 2 | 1,681.8 | -2 | compared: peak / estimate 0.9988 | 5.426 |
| turn | `ba69091a9d8f1b81...` | 1,893 | 16 | 39.2 | 2048 | solved 2 iteration(s) | 2 | 21.6 | 5.6 | NOT a comparison: estimate 16 MiB below 4 x the process floor 39.2 MiB: the peak is the floor, not the solve (NOT a comparison) | 0.049 |
| river | `94078680bbde1c9e...` | 21 | 0.4 | 11 | 2048 | solved 2 iteration(s) | 2 | 11.4 | 11 | NOT a comparison: estimate 0.4 MiB below 4 x the process floor 11 MiB: the peak is the floor, not the solve (NOT a comparison) | 0 |

## Checks

- PASS: engine 5.36 found
- PASS: heads-up DCFR (functional): every spot solved within its budget or refused before allocating
- PASS: heads-up DCFR: --hu-estimate memMB against the measured peak RSS (spots well above the process floor): peak <= estimate + process floor (flop-third: estimate 1683.8 MiB, measured peak 1681.8 MiB (process floor 39.3 MiB), peak / estimate 0.9988)

## Not run

- hu flop: measured peak NOT RUN at memoryMiB 2048 (the estimate is above it)

Result: **PASS**.
